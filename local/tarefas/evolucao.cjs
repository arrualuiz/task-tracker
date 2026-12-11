'use strict';
/**
 * O bloco "📈 Evolução" do resumo das 7h (pedido de 11/12): os últimos 7 dias × os 7 antes, o dia a dia de 14 dias e
 * os projetos que andaram.
 *
 * De onde vêm os números:
 * - abertas, paradas e vencidas de cada dia: do git. A lista e as tabelas são lidas como estavam no último commit
 *   antes das 5h do dia seguinte (o fim do dia de trabalho), então não precisa guardar nada.
 * - fechadas: o dia do ✅ da linha de hoje (a mesma conta do 🌅 e do 🌙).
 * - entraram: a conta que fecha o saldo (abertas do dia − abertas da véspera + fechadas). É o que entrou menos o que
 *   saiu da lista sem ser feito, por isso pode dar negativo.
 * - tempo, perguntas e commits: do diario.json do caderno. Dia depois do último fechamento ainda não tem: fica "–".
 *
 * Tudo vai até ontem: hoje às 7h ainda está no zero.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { lerLista, lerTabela, iso, ddmm } = require('./ler.cjs');
const { diaDoFeito } = require('./dia.cjs');

const DIARIO_JSON = path.join(os.homedir(), 'dev', 'projetos', 'rascunhos-e-anotacoes', 'diario.json');
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const menos = (dia, n) => new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() - n);
const doIso = s => new Date(s + 'T00:00');

// ---------- ler ----------

/** O texto de um arquivo como estava no último commit antes de `limite` ('' se ainda não existia). */
function textoNoGit(arquivo, limite) {
  const git = (...a) => execFileSync('git', ['-C', path.dirname(arquivo), ...a],
    { encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const nome = path.basename(arquivo);
  const rev = git('rev-list', '-1', `--before=${limite.toISOString()}`, 'HEAD', '--', nome).trim();
  return rev ? git('show', `${rev}:./${nome}`) : '';
}

/** As tarefas como estavam no fim do dia `dia`. fontes: { lista, tabelas: [{ arquivo, naLista, ... }] } com caminhos prontos. */
function tarefasDoDia(fontes, dia, ler = textoNoGit) {
  const limite = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1, 5);
  const comBruta = (ts, texto) => {
    const linhas = texto.split('\n');
    for (const t of ts) t._bruta = linhas[t._linha] || '';
    return ts;
  };
  const pular = [], tarefas = [];
  for (const tb of fontes.tabelas) {
    const texto = ler(tb.arquivo, limite);
    const ts = comBruta(lerTabela(texto, tb, { hoje: dia }), texto);
    if (ts.length && tb.naLista) pular.push(tb.naLista);
    tarefas.push(...ts);
  }
  const texto = ler(fontes.lista, limite);
  return [...comBruta(lerLista(texto, { hoje: dia, pular }), texto), ...tarefas];
}

function lerDiarioJson(arq = DIARIO_JSON) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return {}; }
}

/**
 * As medidas dos `n` dias até ontem, do mais velho pro mais novo. contarParadas(tarefas, dia) → { paradas, vencidas }
 * vem de quem chama (as regras do ▶️/⏱️ e do prazo moram no avisos.cjs).
 */
function medir(fontes, tarefas, hoje, { contarParadas, n = 14, ler = textoNoGit, diario = lerDiarioJson() } = {}) {
  const fechadas = {};
  for (const t of tarefas) {
    if (t.situacao !== 'feita') continue;
    const d = diaDoFeito(t, hoje);
    if (d) fechadas[d] = (fechadas[d] || 0) + 1;
  }
  const ultimoDoDiario = Object.keys(diario).sort().pop() || '';
  const dias = [];
  let vespera = null;
  for (let i = n + 1; i >= 1; i--) { // um dia a mais, só pra ter a véspera do primeiro
    const d = menos(hoje, i), chave = iso(d);
    const ts = tarefasDoDia(fontes, d, ler);
    if (!ts.length) { vespera = null; continue; }
    const abertas = ts.filter(t => t.situacao !== 'feita').length;
    const fechou = fechadas[chave] || 0;
    if (vespera !== null) {
      const reg = chave <= ultimoDoDiario ? diario[chave] || {} : null; // sem registro até ali = dia sem trabalho
      dias.push({ dia: chave, abertas, fechou, entrou: abertas - vespera + fechou, antes: vespera, ...contarParadas(ts, d),
        minutos: reg ? reg.ativo_min || 0 : null, perguntas: reg ? reg.perguntas || 0 : null,
        commits: reg ? Object.values(reg.commits || {}).reduce((a, b) => a + b, 0) : null });
    }
    vespera = abertas;
  }
  return dias;
}

/** Os projetos da semana: quantas fechou cada um, e os que estão "andando" e não fecharam nenhuma. */
function projetosDaSemana(tarefas, hoje) {
  const de = iso(menos(hoje, 7)), ate = iso(menos(hoje, 1));
  const mapa = new Map();
  for (const t of tarefas) {
    const nome = `${t.emoji} ${t.projeto}`.trim();
    if (!mapa.has(nome)) mapa.set(nome, { nome, status: t._status || '', n: 0, ultima: '' });
    if (t.situacao !== 'feita') continue;
    const p = mapa.get(nome), d = diaDoFeito(t, hoje);
    if (d >= de && d <= ate) p.n++;
    if (d > p.ultima) p.ultima = d;
  }
  const todos = [...mapa.values()];
  return { andaram: todos.filter(p => p.n).sort((a, b) => b.n - a.n),
    parados: todos.filter(p => !p.n && p.status === 'andando' && p.ultima <= ate) };
}

// ---------- mostrar ----------

const horas = m => (m === null ? '–' : m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}min`);
const numero = v => (v === null ? '–' : String(v));
const comSinal = (n, f = String) => (n > 0 ? `+${f(n)}` : n < 0 ? `−${f(-n)}` : '=');
const soma = (dias, campo) => (dias.some(d => d[campo] !== null) ? dias.reduce((a, d) => a + (d[campo] || 0), 0) : null);

/** As linhas da comparação. bom: 1 se subir é bom, -1 se descer é bom, 0 se tanto faz. */
function comparar(dias) {
  const agora = dias.slice(-7), antes = dias.slice(-14, -7);
  const fim = campo => [agora[agora.length - 1][campo], antes[antes.length - 1][campo]];
  const total = campo => [soma(agora, campo), soma(antes, campo)];
  return [
    ['Fechei', total('fechou'), 1],
    ['Entraram na lista', total('entrou'), -1],
    ['Abertas no fim', fim('abertas'), -1],
    ['Paradas há 6 dias ou mais', fim('paradas'), -1],
    ['Com prazo vencido', fim('vencidas'), -1],
    ['Tempo ativo', total('minutos'), 0, horas],
    ['Perguntas', total('perguntas'), 0],
    ['Commits', total('commits'), 0],
  ].map(([nome, [v, a], bom, f = numero]) => {
    const dif = v === null || a === null ? null : v - a;
    return { nome, agora: f(v), antes: f(a), dif: dif === null ? '–' : comSinal(dif, f), cor: !dif || !bom ? '#555' : dif * bom > 0 ? '#1b7f3b' : '#b00020' };
  });
}

/** A frase do topo: o saldo da semana. */
function frase(dias) {
  const s = dias.slice(-7), fechou = soma(s, 'fechou'), de = s[0].antes, ate = s[s.length - 1].abertas;
  const saldo = ate < de ? `a lista diminuiu ${de - ate}` : ate > de ? `a lista cresceu ${ate - de}` : 'a lista ficou do mesmo tamanho';
  return `Em 7 dias fechei ${fechou} e entraram ${soma(s, 'entrou')}: ${saldo} (${de} → ${ate} abertas).`;
}

/** O bloco pronto { frase, fechou, html, texto }, ou null se ainda não há 14 dias de história. */
function montarEvolucao(dias, projetos) {
  if (dias.length < 14) return null;
  const linhas = comparar(dias), maior = Math.max(1, ...dias.map(d => d.fechou));
  const nomeDia = d => `${SEMANA[doIso(d.dia).getDay()]} ${ddmm(doIso(d.dia))}`;
  const curto = p => p.nome.replace(/\s*[(:].*$/, '');
  const andaram = projetos.andaram.map(p => `${curto(p)}: ${p.n}`).join(' · ');
  const parado = p => `${curto(p)} (${p.ultima ? `última em ${ddmm(doIso(p.ultima))}` : 'nenhuma ainda'})`;
  const parados = projetos.parados.map(parado).join(' · ');
  const legenda = `7 dias: ${ddmm(doIso(dias[dias.length - 7].dia))} a ${ddmm(doIso(dias[dias.length - 1].dia))}, × os 7 antes.`;

  const tabela = 'border-collapse:collapse;font-size:13px';
  const td = (v, extra = '') => `<td style="padding:3px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap;${extra}">${v}</td>`;
  const th = (v, extra = '') => `<th style="padding:3px 8px;border-bottom:1px solid #bbb;text-align:right;color:#666;font-weight:normal;${extra}">${v}</th>`;
  const esq = 'text-align:left;';
  const barra = n => (n ? `<span style="display:inline-block;background:#1b7f3b;height:10px;width:${Math.max(3, Math.round(60 * n / maior))}px"></span> ` : '');
  const html = `<h3 style="color:#245;margin:18px 0 6px">📈 Evolução</h3><p style="margin:4px 0 10px"><b>${esc(frase(dias))}</b></p>`
    + `<table style="${tabela}"><tr>${th('', esq)}${th('7 dias')}${th('7 antes')}${th('mudou')}</tr>`
    + linhas.map(l => `<tr>${td(esc(l.nome), esq + 'white-space:normal;')}${td(`<b>${l.agora}</b>`)}${td(l.antes, 'color:#888;')}${td(l.dif, `color:${l.cor};`)}</tr>`).join('')
    + `</table><p style="color:#888;font-size:12px;margin:4px 0 14px">${legenda}</p>`
    + `<p style="margin:0 0 4px"><b>Dia a dia</b></p>`
    + `<table style="${tabela}"><tr>${th('dia', esq)}${th('fechei', esq)}${th('entrou')}${th('abertas')}${th('tempo')}${th('commits')}</tr>`
    + [...dias].reverse().map(d => `<tr>${td(nomeDia(d), esq)}${td(`${barra(d.fechou)}${d.fechou}`, esq)}${td(d.entrou)}${td(d.abertas)}${td(horas(d.minutos))}${td(numero(d.commits))}</tr>`).join('')
    + `</table>`
    + (andaram ? `<p style="margin:12px 0 2px"><b>O que andou em 7 dias:</b> ${esc(andaram)}</p>` : '')
    + (parados ? `<p style="margin:2px 0;color:#c25e00"><b>Andando, mas sem fechar nada em 7 dias:</b> ${esc(parados)}</p>` : '');

  const texto = ['📈 Evolução', frase(dias), '',
    ...linhas.map(l => `- ${l.nome}: ${l.agora} (antes ${l.antes}, ${l.dif})`), legenda, '', 'Dia a dia (fechei / entrou / abertas / tempo / commits)',
    ...[...dias].reverse().map(d => `${nomeDia(d)}: ${d.fechou} / ${d.entrou} / ${d.abertas} / ${horas(d.minutos)} / ${numero(d.commits)}`),
    ...(andaram ? ['', `O que andou em 7 dias: ${andaram}`] : []), ...(parados ? [`Andando, mas sem fechar nada em 7 dias: ${parados}`] : [])].join('\n');
  return { frase: frase(dias), fechou: soma(dias.slice(-7), 'fechou'), html, texto };
}

module.exports = { textoNoGit, tarefasDoDia, medir, projetosDaSemana, comparar, montarEvolucao };
