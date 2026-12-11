#!/usr/bin/env node
'use strict';
/**
 * Avisos das tarefas por e-mail: quando uma tarefa fecha, o resumo do dia e as tarefas que fecham sozinhas.
 *
 *   node local/tarefas/avisos.cjs                    # a volta (é o que o timer roda a cada 10 min)
 *   node local/tarefas/avisos.cjs --ver              # mostra o resumo do dia e as conferências, sem mandar nada
 *   node local/tarefas/avisos.cjs --diario           # manda o resumo do dia agora
 *   node local/tarefas/avisos.cjs --configurar-email # guarda o Gmail e a senha de app e manda um e-mail de teste
 *   node local/tarefas/avisos.cjs --comecei          # 🌅 o e-mail do começo do dia (uma vez por dia; --forcar manda de novo)
 *   node local/tarefas/avisos.cjs --terminei         # 🌙 o e-mail do fim do dia, no fechamento (ver dia.cjs)
 *   (--ver-comecei e --ver-terminei mostram o texto sem mandar nem guardar)
 *
 * A volta:
 * 1. Conferências: o arquivo de conferências (padrão: rascunhos-e-anotacoes/conferencias.json, fora deste repositório
 *    porque cita as minhas tarefas) diz, pra cada tarefa, um comando que só dá certo quando ela está feita (o PR foi
 *    mesclado, o site responde, o Actions rodou). Se o comando sai com 0, a tarefa é fechada na lista (ou na tabela do
 *    projeto) com "🔎 conferido sozinho: ..." e o ✅ do dia, sem eu marcar nada.
 * 2. Fechadas: compara as tarefas com a última volta (~/.config/task-tracker/avisos.json). Toda tarefa que virou feita
 *    (marcada no celular, numa conversa ou pela conferência) vira um e-mail. Até 3 numa volta, um e-mail pra cada;
 *    mais que isso, um e-mail só com todas.
 * 3. Resumo do dia: a partir das 7h, uma vez por dia (se o PC estava desligado às 7h, sai na primeira volta depois
 *    que ele liga): prazos, o que fechou, o que estou cuidando (mexi em até 5 dias), o que está largado (6 a 14) e o
 *    que está esquecido (15 ou mais). Em cima das listas, o 📈 Evolução (desde 11/12): 7 dias × os 7 antes, o dia a
 *    dia e os projetos que andaram. Ver evolucao.cjs.
 * 4. Grandes feitos (desde 03/12): o que fechou e é grande (sprint, 30 min ou mais, projeto terminado) vira evento na
 *    agenda 🏆 Feitos, com a nota no nome. Ver feitos.cjs.
 *
 * 5. O dia (desde 09/12): se o dia virou sem o 🌙 Terminei e teve 🌅 Comecei, a volta manda o do dia anterior sozinha.
 *
 * Sem o Gmail configurado, as voltas continuam guardando o que fechou e os e-mails ficam na fila (até 2 dias).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { lerConfig, lerTudo, casa, gravarArquivo } = require('./sincronizar.cjs');
const { diaDeTrabalho, dataSemAno, iso, ddmm } = require('./ler.cjs');
const { marcarLinhaDaLista, marcarLinhaDaTabela } = require('./aplicar.cjs');
const correio = require('./correio.cjs');
const dia = require('./dia.cjs');
const evolucao = require('./evolucao.cjs');
const { lerRegras, etiquetaDe, etiquetaHtml } = require('./pastas.cjs');

const PASTA = path.join(os.homedir(), '.config', 'task-tracker');
const ESTADO = path.join(PASTA, 'avisos.json');
const CONFERENCIAS = '~/dev/projetos/rascunhos-e-anotacoes/conferencias.json';
const HORA_DO_RESUMO = 7;
const DIA = 864e5;

const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dias = (de, ate) => Math.round((new Date(ate + 'T12:00') - new Date(de + 'T12:00')) / DIA);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texto pra ler no e-mail: sem Markdown (negrito, crases, links viram só o nome). */
function limpo(s, max = 150) {
  const t = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').replace(/~~/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

/** Todas as tarefas, cada uma com a linha crua do arquivo (o ⏱️ com os dias de trabalho só está nela). */
function lerComLinhas(cfg) {
  const { tarefas } = lerTudo(cfg);
  const regras = lerRegras();
  const textos = new Map();
  const texto = arq => {
    if (!textos.has(arq)) textos.set(arq, fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').split('\n') : []);
    return textos.get(arq);
  };
  for (const t of tarefas) {
    const tb = t.origem === 'lista' ? null : cfg.tabelas.find(x => t.id.startsWith(`${x.prefixo}-`));
    t._arquivo = tb ? casa(tb.arquivo) : casa(cfg.lista);
    t._tabela = tb;
    t._bruta = texto(t._arquivo)[t._linha] || '';
    t._etiqueta = etiquetaDe(t, regras);
  }
  return tarefas;
}

/** O último dia em que mexi na tarefa: o maior entre o ▶️, o ✅ e os dias do ⏱️ ("[abcd1234@20/11, ...]"). */
function ultimaMexida(bruta, hoje) {
  const datas = [...bruta.matchAll(/(?:@|▶️?\s*|✅\s*)(\d{1,2})\/(\d{1,2})(?!\/\d)/gu)].map(m => dataSemAno(+m[1], +m[2], hoje));
  return datas.sort().pop() || '';
}

/** O prazo: o que o ler.cjs achou ("**Até 09/11, ...**") ou o primeiro "até dd/mm" no meio do texto. */
function prazoDe(t, hoje) {
  if (t.prazo) return t.prazo;
  const m = `${t.texto} ${t.falta}`.match(/(?:\bat[ée]|\bprazo:?|\bantes de)\s+(?:(?:seg|ter|qua|qui|sex|s[áa]b|dom)\S*\s+)?(\d{1,2})\/(\d{1,2})(?!\/)/i);
  return m ? dataSemAno(+m[1], +m[2], hoje) : '';
}

/** Em que pé está cada tarefa começada: 'cuidando' (até 5 dias), 'largada' (6 a 14) ou 'esquecida' (15 ou mais). */
function ritmo(diasParada) {
  if (diasParada <= 5) return 'cuidando';
  if (diasParada <= 14) return 'largada';
  return 'esquecida';
}

// ---------- 1. conferências ----------

function lerConferencias(cfg) {
  const arq = casa(cfg.conferencias || CONFERENCIAS);
  if (!fs.existsSync(arq)) return [];
  const json = JSON.parse(fs.readFileSync(arq, 'utf8'));
  return (Array.isArray(json) ? json : json.conferencias || []).filter(c => c.comando && (c.id || c.trecho));
}

/** A tarefa aberta de uma conferência (pelo id ou por um trecho do texto). Mais de uma ou nenhuma: null. */
function acharTarefa(c, tarefas) {
  const abertas = tarefas.filter(t => t.situacao !== 'feita');
  const achadas = c.id ? abertas.filter(t => t.id === c.id)
    : abertas.filter(t => norm(`${t.texto} ${t.falta}`).includes(norm(c.trecho)));
  return achadas.length === 1 ? achadas[0] : null;
}

function rodarComando(comando) {
  const r = spawnSync('bash', ['-lc', comando], { timeout: 60000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return r.status === 0;
}

/** Fecha a linha com o "🔎 conferido sozinho: ..." antes do ✅. Não atropela o arquivo se ele mudou no meio. */
function fecharSozinha(t, como, dia) {
  const linhas = fs.readFileSync(t._arquivo, 'utf8').split('\n');
  if (linhas[t._linha] !== t._bruta) return false; // alguém mexeu: fica pra próxima volta
  let nova;
  if (t._tabela) {
    nova = marcarLinhaDaTabela(t._bruta, true, dia);
    if (nova) nova = nova.replace(`✅ ${dia} `, `✅ ${dia} 🔎 ${como} `);
  } else {
    nova = marcarLinhaDaLista(t._bruta, true, dia);
    const i = nova.lastIndexOf(`✅ ${dia}`);
    nova = `${nova.slice(0, i).trimEnd()} 🔎 conferido sozinho: ${como} ${nova.slice(i)}`;
  }
  if (!nova) return false;
  linhas[t._linha] = nova;
  gravarArquivo(t._arquivo, linhas.join('\n'));
  return true;
}

function conferir(cfg, tarefas, agora) {
  const fechadas = new Map();
  const dia = ddmm(diaDeTrabalho(agora));
  for (const c of lerConferencias(cfg)) {
    const t = acharTarefa(c, tarefas);
    if (!t || !rodarComando(c.comando)) continue;
    if (fecharSozinha(t, c.como || 'conferência automática', dia)) {
      fechadas.set(t.id, c.como || 'conferência automática');
      console.log(`🔎 Fechei sozinho: ${limpo(t.texto, 80)}`);
    }
  }
  return fechadas;
}

// ---------- 2. o que fechou ----------

function lerEstado() {
  try { return JSON.parse(fs.readFileSync(ESTADO, 'utf8')); } catch { return null; }
}

function gravarEstado(estado) {
  fs.mkdirSync(PASTA, { recursive: true, mode: 0o700 });
  const tmp = `${ESTADO}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(estado, null, 1) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, ESTADO);
}

/**
 * As tarefas que viraram feitas desde a última volta. Vale também a que nasceu já feita, se o ✅ dela é de hoje
 * (a conversa que registra e fecha na mesma hora). Na primeira volta de todas (sem estado), nada é aviso.
 */
function detectar(situacoes, tarefas, hoje, sozinhas = new Map()) {
  if (!situacoes) return [];
  const hojeIso = iso(hoje);
  const novas = [];
  for (const t of tarefas) {
    if (t.situacao !== 'feita') continue;
    const antes = situacoes[t.id];
    const nasceuFeita = antes === undefined && /✅\s*(\d{1,2})\/(\d{1,2})/u.test(t._bruta || '')
      && ultimaMexida((t._bruta.match(/✅\s*\d{1,2}\/\d{1,2}/gu) || []).pop(), hoje) === hojeIso;
    if ((antes && antes !== 'feita') || nasceuFeita) {
      novas.push({ id: t.id, projeto: `${t.emoji} ${t.projeto}`.trim(), texto: limpo(t.texto, 300), quem: t.quem,
        sozinha: sozinhas.get(t.id) || '', quando: new Date().toISOString() });
    }
  }
  return novas;
}

/** Quanto já está feito: de cada projeto que aparece no e-mail e de tudo. Ex.: "🌦️ Quem acerta... 27 de 30 (90%)". */
function porcentagens(lista, tarefas, antes = null) {
  if (!tarefas.length) return [];
  const conta = filtro => {
    const ts = tarefas.filter(filtro);
    const feitas = ts.filter(t => t.situacao === 'feita').length;
    return { feitas, total: ts.length, pct: ts.length ? Math.round(100 * feitas / ts.length) : 0 };
  };
  // +N desde o 🌅 Comecei do dia (a foto do dia.cjs)
  const mais = (nome, feitas) => {
    if (!antes) return 0;
    if (nome === '📋 Tudo') return feitas - antes.feitas.length;
    return antes.projetos[nome] ? feitas - antes.projetos[nome].feitas : 0;
  };
  const barra = pct => '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
  const projetos = [...new Set(lista.map(f => f.projeto))];
  return [
    ...projetos.map(p => ({ nome: p, ...conta(t => `${t.emoji} ${t.projeto}`.trim() === p) })),
    { nome: '📋 Tudo', ...conta(() => true) },
  ].filter(x => x.total).map(x => ({ ...x, barra: barra(x.pct), mais: mais(x.nome, x.feitas) }));
}

function emailDeFechadas(lista, tarefas = [], antes = null) {
  const linha = f => `${f.sozinha ? '🔎' : '✅'} ${f.projeto} · ${f.texto}${f.sozinha ? ` (conferido sozinho: ${f.sozinha})` : ''}`;
  const assunto = lista.length === 1
    ? `${lista[0].sozinha ? '🔎' : '✅'} Fechou: ${limpo(lista[0].texto, 70)}`
    : `✅ ${lista.length} tarefas fecharam`;
  const pcts = porcentagens(lista, tarefas, antes);
  const maisTexto = x => (x.mais > 0 ? ` +${x.mais} hoje` : '');
  const pctTexto = x => `${x.barra} ${x.pct}% · ${x.nome} (${x.feitas} de ${x.total})${maisTexto(x)}`;
  const texto = lista.map(linha).join('\n')
    + (pcts.length ? `\n\n📊 Como ficou\n${pcts.map(pctTexto).join('\n')}` : '');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${lista.map(f =>
    `<p>${f.sozinha ? '🔎' : '✅'} <b>${esc(f.projeto)}</b><br>${esc(f.texto)}${f.sozinha ? `<br><i style="color:#555">Conferido sozinho: ${esc(f.sozinha)}</i>` : ''}</p>`).join('')}`
    + (pcts.length ? `<h3 style="margin:18px 0 6px">📊 Como ficou</h3>${pcts.map(x =>
      `<div><span style="font-family:monospace;color:#1b7f3b">${x.barra}</span> <b>${x.pct}%</b> · ${esc(x.nome)} <span style="color:#888">(${x.feitas} de ${x.total})</span>${x.mais > 0 ? ` <b style="color:#1b7f3b">+${x.mais} hoje</b>` : ''}</div>`).join('')}` : '')
    + `</div>`;
  return { assunto, texto, html };
}

// ---------- 3. o resumo do dia ----------

/** O bloco 📈 Evolução do resumo. Se der erro (o git, o diário), o resumo sai sem ele. */
function montarEvolucao(cfg, tarefas, agora) {
  const hoje = diaDeTrabalho(agora);
  const contarParadas = (ts, d) => {
    const abertas = ts.filter(t => t.situacao !== 'feita'), dIso = iso(d);
    return {
      paradas: abertas.filter(t => {
        if (t.situacao !== 'comecada') return false;
        const ult = ultimaMexida(t._bruta, d) || t.comecou;
        return ritmo(ult ? dias(ult, dIso) : 99) !== 'cuidando';
      }).length,
      // até 30 dias, como na lista de prazos
      vencidas: abertas.filter(t => { const p = prazoDe(t, d); return p && p < dIso && dias(p, dIso) <= 30; }).length,
    };
  };
  try {
    const fontes = { lista: casa(cfg.lista), tabelas: cfg.tabelas.map(tb => ({ ...tb, arquivo: casa(tb.arquivo) })) };
    return evolucao.montarEvolucao(evolucao.medir(fontes, tarefas, hoje, { contarParadas }), evolucao.projetosDaSemana(tarefas, hoje));
  } catch (e) {
    console.log(`… evolução: ${e.message}`);
    return null;
  }
}

function montarResumo(tarefas, estado, agora, conferencias = [], evo = null) {
  const hoje = diaDeTrabalho(agora);
  const hojeIso = iso(hoje);
  const abertas = tarefas.filter(t => t.situacao !== 'feita');
  const nome = t => `${etiquetaHtml(t)}${t.quem ? t.quem + ' ' : ''}${limpo(t.texto, 110)}`;
  const comFalta = t => t.falta ? ` → Falta: ${limpo(t.falta, 110)}` : '';

  const prazos = abertas.map(t => ({ t, p: prazoDe(t, hoje) }))
    .filter(x => x.p && dias(hojeIso, x.p) <= 7 && dias(hojeIso, x.p) >= -30)
    .sort((a, b) => a.p.localeCompare(b.p));

  const comecadas = abertas.filter(t => t.situacao === 'comecada').map(t => {
    const ult = ultimaMexida(t._bruta, hoje) || t.comecou;
    return { t, ult, parada: ult ? dias(ult, hojeIso) : 99 };
  }).sort((a, b) => a.parada - b.parada);
  const grupos = { cuidando: [], largada: [], esquecida: [] };
  for (const c of comecadas) grupos[ritmo(c.parada)].push(c);

  const desde = estado.ultimoResumo || new Date(agora - DIA).toISOString();
  const fechadas = (estado.historico || []).filter(f => f.quando > desde);
  const vigiadas = conferencias.map(c => ({ c, t: acharTarefa(c, tarefas) })).filter(x => x.t);

  const secoes = [
    { titulo: '⏰ Com prazo (até 7 dias)', cor: '#b00020', itens: prazos.map(({ t, p }) => {
      const d = dias(hojeIso, p);
      const quando = d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`;
      return `<b>${ddmm(new Date(p + 'T12:00'))} (${quando})</b> · ${t.emoji} ${nome(t)}${comFalta(t)}`;
    }) },
    { titulo: `✅ Fechou desde o último resumo (${fechadas.length})`, cor: '#1b7f3b',
      itens: fechadas.map(f => `${f.sozinha ? '🔎 ' : ''}${f.projeto} · ${limpo(f.texto, 120)}`) },
    { titulo: `🟢 Estou cuidando: mexi em até 5 dias (${grupos.cuidando.length})`, cor: '#1b7f3b',
      itens: grupos.cuidando.map(({ t, parada }) => `${t.emoji} ${nome(t)}${comFalta(t)} <span style="color:#888">(há ${parada}d)</span>`) },
    { titulo: `🟠 Largado: parado há 6 a 14 dias (${grupos.largada.length})`, cor: '#c25e00',
      itens: grupos.largada.map(({ t, parada }) => `${t.emoji} ${nome(t)}${comFalta(t)} <span style="color:#888">(há ${parada}d)</span>`) },
    { titulo: `⚪ Esquecido: parado há 15 dias ou mais (${grupos.esquecida.length})`, cor: '#777',
      itens: grupos.esquecida.map(({ t, parada }) => `${t.emoji} ${nome(t)} <span style="color:#888">(há ${parada}d)</span>`) },
    { titulo: `🔎 O robô confere sozinho (${vigiadas.length})`, cor: '#245',
      itens: vigiadas.map(({ c, t }) => `${t.emoji} ${etiquetaHtml(t)}${limpo(t.texto, 90)} <span style="color:#888">fecha quando: ${esc(c.como || c.comando)}</span>`) },
  ];

  const minhas = comecadas.filter(c => c.t.quem.includes('🙋')).length;
  const topo = `${abertas.length} tarefas abertas · ${comecadas.length} começadas (${minhas} esperando por mim 🙋) · `
    + `${grupos.cuidando.length} cuidando, ${grupos.largada.length} largadas, ${grupos.esquecida.length} esquecidas`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#222;max-width:700px">`
    + `<p><b>${esc(topo)}</b></p>`
    + (evo ? evo.html : '')
    + secoes.filter(s => s.itens.length).map(s =>
      `<h3 style="color:${s.cor};margin:18px 0 6px">${esc(s.titulo)}</h3><ul style="margin:0;padding-left:20px">${s.itens.map(i => `<li>${i}</li>`).join('')}</ul>`).join('')
    + `<p style="color:#888;font-size:12px">Da lista mestra e da tabela do financeiro. Uma tarefa sai do 🟠/⚪ quando ganha um ⏱️ ou um ▶️ novo. Entre colchetes: o projeto e a 📂 pasta pra abrir no VS Code.</p></div>`;
  const texto = [topo, ...(evo ? ['\n' + evo.texto] : []), ...secoes.filter(s => s.itens.length).map(s =>
    `\n${s.titulo}\n` + s.itens.map(i => '- ' + i.replace(/<[^>]+>/g, '')).join('\n'))].join('\n');
  const assunto = `📋 Tarefas ${ddmm(hoje)}: ${prazos.length} com prazo, ${grupos.cuidando.length} cuidando, ${grupos.largada.length + grupos.esquecida.length} paradas${evo ? `, ${evo.fechou} fechadas em 7 dias` : ''}`;
  return { assunto, texto, html };
}

// ---------- a volta ----------

async function mandar(segredo, email) {
  if (!segredo) return false;
  try {
    await correio.enviar(segredo, email);
    console.log(`✉️  ${email.assunto}`);
    return true;
  } catch (e) {
    console.error(`✘ E-mail não foi: ${e.message}`);
    return false;
  }
}

async function volta({ forcarResumo = false } = {}) {
  const cfg = lerConfig();
  const agora = new Date();
  const hoje = diaDeTrabalho(agora);
  let tarefas = lerComLinhas(cfg);
  const sozinhas = conferir(cfg, tarefas, agora);
  if (sozinhas.size) tarefas = lerComLinhas(cfg);

  const estado = lerEstado() || { historico: [], fila: [] };
  const novas = detectar(estado.situacoes, tarefas, hoje, sozinhas);
  estado.situacoes = Object.fromEntries(tarefas.map(t => [t.id, t.situacao]));
  const limite = new Date(agora - 30 * DIA).toISOString();
  estado.historico = [...(estado.historico || []), ...novas].filter(f => f.quando > limite);
  // e-mail que não saiu fica na fila, mas só por 2 dias
  estado.fila = [...(estado.fila || []), ...novas].filter(f => f.quando > new Date(agora - 2 * DIA).toISOString());

  const segredo = correio.lerSegredo();
  if (!segredo && estado.fila.length) console.log(`… ${estado.fila.length} aviso(s) na fila: falta o Gmail (--configurar-email).`);
  if (segredo && estado.fila.length) {
    const envios = estado.fila.length <= 3 ? estado.fila.map(f => [f]) : [estado.fila];
    const ficaram = [];
    const comecei = (dia.lerEstado().fotos || []).filter(f => f.tipo === 'comecei' && f.dia === iso(hoje)).pop() || null;
    for (const lote of envios) if (!(await mandar(segredo, emailDeFechadas(lote, tarefas, comecei)))) ficaram.push(...lote);
    estado.fila = ficaram;
  }

  const hojeIso = iso(hoje);
  if (forcarResumo || (agora.getHours() >= HORA_DO_RESUMO && estado.resumoDoDia !== hojeIso)) {
    if (await mandar(segredo, montarResumo(tarefas, estado, agora, lerConferencias(cfg), montarEvolucao(cfg, tarefas, agora)))) {
      estado.resumoDoDia = hojeIso;
      estado.ultimoResumo = agora.toISOString();
    }
  }
  gravarEstado(estado);
  // 5. o 🌙 Terminei que ficou faltando (o dia virou sem o fechamento)
  try { await terminarOntemSeFaltou(cfg, tarefas, agora, segredo); } catch (e) { console.log(`… terminei de ontem: ${e.message}`); }
  // 4. grandes feitos na Agenda (feitos.cjs): o que fechou agora e é grande vira evento na 🏆 Feitos
  try { await require('./feitos.cjs').depoisDaVolta(cfg, tarefas, novas, { agora }); } catch (e) { console.log(`… feitos na Agenda: ${e.message}`); }
  if (!novas.length && !sozinhas.size) console.log(`✔ ${tarefas.filter(t => t.situacao !== 'feita').length} abertas, nada fechou desde a última volta.`);
}

// ---------- 5. o começo e o fim do dia (dia.cjs) ----------

function prazosAteAmanha(tarefas, hoje) {
  const hojeIso = iso(hoje);
  return tarefas.filter(t => t.situacao !== 'feita').map(t => ({ t, p: prazoDe(t, hoje) }))
    .filter(x => x.p && dias(hojeIso, x.p) <= 1 && dias(hojeIso, x.p) >= -7).sort((a, b) => a.p.localeCompare(b.p));
}

/** 🌅 Comecei: uma vez por dia de trabalho (o pendencias.py chama em toda conversa nova). */
async function comecei({ forcar = false, soVer = false } = {}) {
  const cfg = lerConfig();
  const agora = new Date();
  const hoje = diaDeTrabalho(agora);
  const estado = dia.lerEstado();
  // uma vez por dia, e nunca depois do 🌙 do mesmo dia (uma conversa à 00h30 ainda é o dia anterior)
  if (!forcar && !soVer && (dia.jaMandou(estado, 'comecei', hoje) || dia.jaMandou(estado, 'terminei', hoje))) return console.log(`✔ O 🌅 de ${ddmm(hoje)} já foi (ou o dia já fechou).`);
  const tarefas = lerComLinhas(cfg);
  const ontemDia = new Date(hoje.getTime() - DIA);
  const ontemFotos = (estado.fotos || []).filter(f => f.dia === iso(ontemDia));
  const ontem = { diario: dia.lerDiario(ontemDia), saldo: null };
  if (ontemFotos.length) {
    const base = ontemFotos.find(f => f.tipo === 'comecei') || ontemFotos[0];
    ontem.saldo = dia.diferenca(base, tarefas, ontemDia);
  }
  const email = dia.emailComecei(tarefas, dia.base(estado, 'comecei', hoje), agora, hoje, { prazos: prazosAteAmanha(tarefas, hoje), ontem });
  if (soVer) return console.log(`${email.assunto}\n\n${email.texto}`);
  if (await mandar(correio.lerSegredo(), email)) {
    estado.fotos = [...(estado.fotos || []), dia.foto(tarefas, agora, 'comecei', hoje)];
    dia.gravarEstado(estado);
  }
}

/** 🌙 Terminei: no fechamento (depois do diario.py, que grava o tempo, as perguntas e os commits do dia). */
async function terminei({ soVer = false, sozinho = false, quando = new Date(), tarefas = null, cfg = lerConfig() } = {}) {
  const agora = new Date();
  const hoje = diaDeTrabalho(quando);
  const estado = dia.lerEstado();
  tarefas = tarefas || lerComLinhas(cfg);
  const email = dia.emailTerminei(tarefas, dia.base(estado, 'terminei', hoje), agora, hoje, { diario: dia.lerDiario(hoje), sozinho });
  if (soVer) return console.log(`${email.assunto}\n\n${email.texto}`);
  if (await mandar(correio.lerSegredo(), email)) {
    estado.fotos = [...(estado.fotos || []), dia.foto(tarefas, agora, 'terminei', hoje)];
    dia.gravarEstado(estado);
  }
}

/** O dia anterior teve 🌅 e não teve 🌙: manda o 🌙 dele agora (o fechamento ficou esquecido). */
async function terminarOntemSeFaltou(cfg, tarefas, agora, segredo) {
  if (!segredo) return;
  const ontem = new Date(diaDeTrabalho(agora).getTime() - DIA);
  const estado = dia.lerEstado();
  if (dia.jaMandou(estado, 'comecei', ontem) && !dia.jaMandou(estado, 'terminei', ontem)) {
    await terminei({ sozinho: true, quando: new Date(ontem.getTime() + 12 * 3600e3), tarefas, cfg });
  }
}

function ver() {
  const cfg = lerConfig();
  const tarefas = lerComLinhas(cfg);
  const estado = lerEstado() || {};
  console.log(montarResumo(tarefas, estado, new Date(), lerConferencias(cfg), montarEvolucao(cfg, tarefas, new Date())).texto);
  console.log('\nConferências:');
  for (const c of lerConferencias(cfg)) {
    const t = acharTarefa(c, tarefas);
    console.log(t ? `  ${rodarComando(c.comando) ? '✔ passaria agora' : '· ainda não'}  ${limpo(t.texto, 70)}`
      : `  ⚠️ não achei uma tarefa aberta só (${c.id || c.trecho})`);
  }
  const s = correio.lerSegredo();
  console.log(s ? `\nGmail: configurado (${s.arquivo}).` : '\nGmail: falta configurar (--configurar-email).');
}

async function perguntar(pergunta, { escondido = false, padrao = '' } = {}) {
  const readline = require('node:readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (escondido) rl._writeToOutput = s => { if (s.includes(pergunta)) process.stdout.write(s); };
  const r = await new Promise(res => rl.question(pergunta, res));
  rl.close();
  if (escondido) process.stdout.write('\n');
  return r.trim() || padrao;
}

async function configurarEmail() {
  const existente = correio.lerSegredo();
  const git = spawnSync('git', ['config', 'user.email'], { encoding: 'utf8' }).stdout.trim();
  const usuario = await perguntar(`Gmail${existente || git ? ` [${(existente && existente.usuario) || git}]` : ''}: `, { padrao: (existente && existente.usuario) || git });
  const senha = await perguntar('Senha de app (16 letras, com ou sem espaços): ', { escondido: true });
  if (senha.replace(/\s/g, '').length !== 16) throw new Error('a senha de app tem 16 letras (myaccount.google.com/apppasswords)');
  const cfg = { usuario, senha, para: usuario };
  correio.gravarSegredo(correio.SEGREDOS[0], cfg);
  console.log(`✔ Guardado em ${correio.SEGREDOS[0]}.`);
  // o financeiro (PR do SIS-14) lê o mesmo formato: se ele ainda não tem, ganha a mesma senha
  if (fs.existsSync(path.dirname(path.dirname(correio.SEGREDOS[1]))) && !fs.existsSync(correio.SEGREDOS[1])) {
    correio.gravarSegredo(correio.SEGREDOS[1], cfg);
    console.log(`✔ E também em ${correio.SEGREDOS[1]} (o aviso de login do financeiro usa o mesmo).`);
  }
  await correio.enviar({ ...cfg, senha: senha.replace(/\s/g, '') }, {
    assunto: '✔ Avisos das tarefas ligados', texto: 'Se este e-mail chegou, os avisos das tarefas vão chegar aqui.' });
  console.log('✔ E-mail de teste enviado. Confira a caixa de entrada.');
}

async function main() {
  const args = process.argv.slice(2);
  try {
    if (args.includes('--ver')) return ver();
    if (args.includes('--configurar-email')) return await configurarEmail();
    if (args.includes('--comecei') || args.includes('--ver-comecei')) return await comecei({ forcar: args.includes('--forcar'), soVer: args.includes('--ver-comecei') });
    if (args.includes('--terminei') || args.includes('--ver-terminei')) return await terminei({ soVer: args.includes('--ver-terminei') });
    await volta({ forcarResumo: args.includes('--diario') });
  } catch (e) {
    console.error(`✘ ${e.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { lerComLinhas, ultimaMexida, prazoDe, ritmo, detectar, acharTarefa, montarEvolucao, montarResumo, emailDeFechadas, limpo };
