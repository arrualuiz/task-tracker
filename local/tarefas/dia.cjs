'use strict';
/**
 * Os e-mails do começo e do fim do dia, com as métricas: 🌅 Comecei e 🌙 Terminei (pedido de 09/12).
 *
 * Cada e-mail tira uma "foto" das tarefas (quais estão feitas, quantas de quantas em cada projeto) e guarda em
 * ~/.config/task-tracker/dia.json. A diferença entre duas fotos é o que andou: 315 → 342 feitas é +27.
 *
 * - 🌅 Comecei: na primeira conversa do dia (o pendencias.py, no começo de cada conversa, roda o `--comecei`; ele só
 *   manda uma vez por dia de trabalho, que vai até as 5h). As tarefas feitas e o que andou desde o último e-mail, o
 *   ritmo, os prazos até amanhã, o que dá pra matar em segundos e como foi ontem (do DIARIO.md).
 * - 🌙 Terminei: no fechamento (`--terminei`, depois do diario.py). As tarefas feitas, o tempo ativo, as perguntas,
 *   o tempo por pasta, os commits e o saldo (terminou × abriu), o que andou desde o 🌅, o ritmo × os 7 dias antes, o
 *   que terminou e o que começou e ficou aberto. Se eu esquecer de fechar, a volta do timer manda o do dia anterior
 *   sozinha depois das 5h.
 * - Nos dois, "📊 Projetos": todos os projetos (sem os terminados) com a barrinha, o +N e as tarefas principais
 *   (as começadas, as só minhas e as rápidas primeiro). Negrito: só depende de mim (🙋). ⏩: dá pra matar em segundos
 *   (a marca ⚡ na linha, ou só minha com um "Falta:" de um passo curto: mesclar, responder, pagar, confirmar...).
 *
 * Aqui ficam só as contas e o texto; ler as tarefas e mandar é com o avisos.cjs.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resumirProjetos, dataSemAno, iso, ddmm } = require('./ler.cjs');
const { etiquetaHtml } = require('./pastas.cjs');

const ESTADO = path.join(os.homedir(), '.config', 'task-tracker', 'dia.json');
const DIARIO = path.join(os.homedir(), 'dev', 'projetos', 'rascunhos-e-anotacoes', 'DIARIO.md');
const DIA = 864e5;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const barra = pct => '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
const pct = (f, t) => (t ? Math.round(100 * f / t) : 0);
const sinal = n => (n > 0 ? `+${n}` : `${n}`);
const hora = d => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
const curto = (s, max) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);

/** A foto: as ids feitas e as abertas, e quantas de quantas por projeto (sem os terminados). */
function foto(tarefas, agora, tipo, dia) {
  const projetos = {};
  for (const p of resumirProjetos(tarefas)) projetos[`${p.emoji} ${p.projeto}`.trim()] = { feitas: p.feitas, total: p.total, status: p.status };
  return {
    tipo, dia: iso(dia), quando: agora.toISOString(),
    feitas: tarefas.filter(t => t.situacao === 'feita').map(t => t.id),
    abertas: tarefas.filter(t => t.situacao !== 'feita').map(t => t.id),
    projetos,
  };
}

const contar = f => ({ feitas: f.feitas.length, total: f.feitas.length + f.abertas.length });

/** O dia do ✅ da tarefa (a última marca da linha), ou ''. */
function diaDoFeito(t, hoje) {
  const m = [...(t._bruta || '').matchAll(/✅\s*(\d{1,2})\/(\d{1,2})/gu)].pop();
  return m ? dataSemAno(+m[1], +m[2], hoje) : '';
}

/** O que mudou da foto `antes` pra agora: o que fechou, o que entrou na lista e o que saiu dela. */
function diferenca(antes, tarefas, hoje) {
  const feitasAntes = new Set(antes ? antes.feitas : []);
  const abertasAntes = new Set(antes ? antes.abertas : []);
  const desde = antes ? antes.dia : iso(hoje);
  const fechou = [], abriu = [];
  if (!antes) { // sem foto: vale o ✅ e o ▶️ do dia
    for (const t of tarefas) {
      if (t.situacao === 'feita' && diaDoFeito(t, hoje) === desde) fechou.push(t);
      else if (t.situacao !== 'feita' && t.comecou === desde) abriu.push(t);
    }
    return { fechou, abriu };
  }
  for (const t of tarefas) {
    const conhecida = feitasAntes.has(t.id) || abertasAntes.has(t.id);
    if (t.situacao === 'feita' && !feitasAntes.has(t.id) && (abertasAntes.has(t.id) || diaDoFeito(t, hoje) >= desde)) fechou.push(t);
    else if (!conhecida && t.situacao !== 'feita') abriu.push(t);
  }
  return { fechou, abriu };
}

/** Quantas fecharam em cada um dos `n` dias antes de `hoje` (pelo ✅ da linha): a média e o melhor dia. */
function ritmoDosDias(tarefas, hoje, n = 7) {
  const porDia = {};
  for (let i = 1; i <= n; i++) porDia[iso(new Date(hoje.getTime() - i * DIA))] = 0;
  for (const t of tarefas) {
    if (t.situacao !== 'feita') continue;
    const d = diaDoFeito(t, hoje);
    if (d in porDia) porDia[d]++;
  }
  const valores = Object.values(porDia);
  const melhor = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0];
  return { media: Math.round(10 * valores.reduce((a, b) => a + b, 0) / n) / 10, melhor: { dia: melhor[0], n: melhor[1] }, porDia };
}

/** O bloco do dia no DIARIO.md ("### 🟢 qua 09/12/2026 · 06:31 às 00:44 · 1h30 ativas" e as linhas que vêm depois). */
function lerDiario(dia, texto = fs.existsSync(DIARIO) ? fs.readFileSync(DIARIO, 'utf8') : '') {
  const alvo = `${String(dia.getDate()).padStart(2, '0')}/${String(dia.getMonth() + 1).padStart(2, '0')}/${dia.getFullYear()}`;
  const linhas = texto.split('\n');
  const i = linhas.findIndex(l => l.startsWith('### ') && l.includes(alvo));
  if (i < 0) return null;
  const cab = linhas[i].split(' · ').slice(1).join(' · ');
  const campo = nome => {
    const l = linhas.slice(i + 1).find((x, k, arr) => x.startsWith(`- **${nome}:**`) && !arr.slice(0, k).some(y => y.startsWith('### ')));
    return l ? l.replace(`- **${nome}:**`, '').trim() : '';
  };
  return { horario: cab, perguntas: campo('Perguntas'), pastas: campo('Tempo por pasta'), commits: campo('Commits') };
}

// ⏩ dá pra matar em segundos: a marca ⚡ na linha (a das Rápidas), ou só minha (🙋) com um "Falta:" de um passo só e curto
const RE_SEGUNDOS = /^(?:eu\s+)?(?:mesclar|responder|mandar|pagar|marcar|confirmar|aprovar|dizer|perguntar|clicar|apagar|aceitar|assinar|rodar|olhar|conferir no app|abrir|escolher|decidir|instalar|testar no celular)\b/iu;
function rapida(t) {
  if (t.rapida) return true;
  const falta = (t.falta || '').replace(/[*`]/g, '').trim();
  return t.quem === '🙋' && falta.length > 0 && falta.length <= 140 && !/\(2\)|;|\be depois\b/u.test(falta) && RE_SEGUNDOS.test(falta);
}

/** Cada projeto (as Rápidas primeiro, depois na ordem da lista, sem os terminados) com as contas e as abertas. */
function projetos(tarefas, antes) {
  const mapa = new Map();
  for (const t of tarefas) {
    const nome = `${t.emoji} ${t.projeto}`.trim();
    if (!mapa.has(nome)) mapa.set(nome, { nome, status: t._status || '', feitas: 0, total: 0, abertas: [] });
    const p = mapa.get(nome);
    p.total++;
    if (t.situacao === 'feita') p.feitas++; else p.abertas.push(t);
  }
  const lista = [...mapa.values()].filter(p => p.status !== 'terminado' && p.total)
    .sort((a, b) => (b.nome.includes('Rápidas') ? 1 : 0) - (a.nome.includes('Rápidas') ? 1 : 0));
  for (const p of lista) {
    const a = antes && antes.projetos[p.nome];
    p.mais = a ? p.feitas - a.feitas : 0;
    p.pct = pct(p.feitas, p.total);
    p.barra = barra(p.pct);
  }
  return lista;
}

/** As tarefas principais de um projeto: as começadas, as só minhas e as ⏩ primeiro, depois pelo 🎯 (1 é o mais urgente). */
function principais(abertas, n = 4) {
  const peso = t => (t.situacao === 'comecada' ? 0 : 4) + (t.quem === '🙋' ? 0 : 2) + (rapida(t) ? 0 : 1);
  return [...abertas].sort((a, b) => peso(a) - peso(b) || (a.nivel || '9').localeCompare(b.nivel || '9')).slice(0, n);
}

function linhaTexto(x) {
  return `${x.barra} ${x.pct}% · ${x.nome} (${x.feitas} de ${x.total})${x.mais ? ` ${sinal(x.mais)}` : ''}`;
}

function linhaHtml(x, negrito = false) {
  const nome = negrito ? `<b>${esc(x.nome)}</b>` : esc(x.nome);
  return `<div><span style="font-family:monospace;color:#1b7f3b">${x.barra}</span> <b>${x.pct}%</b> · ${nome} `
    + `<span style="color:#888">(${x.feitas} de ${x.total})</span>${x.mais ? ` <b style="color:#1b7f3b">${sinal(x.mais)}</b>` : ''}`
    + `${x.status && x.status !== 'andando' ? ` <span style="color:#888">· ${esc(x.status)}</span>` : ''}</div>`;
}

const semMarkdown = s => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').replace(/~~/g, '').replace(/\s+/g, ' ').trim();

/** Uma tarefa no e-mail: negrito se só depende de mim, ⚡ se é coisa de segundos, e o Falta. */
function tarefaHtml(t) {
  const so = t.quem === '🙋';
  const corpo = `${t.quem ? t.quem + ' ' : ''}${esc(curto(semMarkdown(t.texto), 110))}`;
  const falta = t.falta ? ` <span style="color:#555">→ Falta: ${esc(curto(semMarkdown(t.falta), 120))}</span>` : '';
  const inicio = t.situacao === 'comecada' ? '▶️ ' : '';
  return `${rapida(t) ? '⏩ ' : ''}${inicio}${so ? `<b>${corpo}</b>` : corpo}${falta}`;
}

/** O bloco "📊 Projetos": a barrinha de cada um e, embaixo, as tarefas principais. */
function blocoProjetos(lista, tarefas, antes, n) {
  const feitas = tarefas.filter(t => t.situacao === 'feita').length;
  const tudo = { nome: '📋 Tudo', feitas, total: tarefas.length, mais: antes ? feitas - antes.feitas.length : 0 };
  tudo.pct = pct(tudo.feitas, tudo.total); tudo.barra = barra(tudo.pct);
  const html = lista.map(p => {
    const andando = !p.status || p.status === 'andando' || p.status === 'rotina';
    const ts = andando ? principais(p.abertas, n) : [];
    const resto = p.abertas.length - ts.length;
    return `<div style="margin:12px 0 2px">${linhaHtml(p, true)}</div>`
      + (ts.length ? `<ul style="margin:2px 0;padding-left:22px">${ts.map(t => `<li>${tarefaHtml(t)}</li>`).join('')}</ul>` : '')
      + (resto > 0 ? `<div style="color:#888;font-size:12px;padding-left:22px">e mais ${resto} aberta(s)</div>` : '');
  }).join('') + `<div style="margin:14px 0 0">${linhaHtml(tudo, true)}</div>`
    + `<p style="color:#888;font-size:12px">Negrito: só depende de mim (🙋). ⏩: dá pra matar em segundos. ▶️: já comecei.</p>`;
  return { html, tudo };
}

/** Monta texto e HTML a partir de seções { titulo, itens (HTML) } ou { titulo, html } (já pronto). */
function montar(assunto, topo, secoes) {
  const visiveis = secoes.filter(s => (s.itens && s.itens.length) || s.html);
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222;max-width:720px">`
    + topo.map(l => `<p style="margin:4px 0">${l}</p>`).join('')
    + visiveis.map(s => `<h3 style="margin:18px 0 6px">${esc(s.titulo)}</h3>`
      + (s.html || `<ul style="margin:0;padding-left:20px">${s.itens.map(i => `<li>${i}</li>`).join('')}</ul>`)).join('')
    + `</div>`;
  const tirar = s => s.replace(/<li>/g, '\n  - ').replace(/<br>|<\/div>|<\/p>|<\/ul>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\n{2,}/g, '\n').trim();
  const texto = [...topo.map(tirar), ...visiveis.map(s => `\n${s.titulo}\n` + (s.html ? tirar(s.html) : s.itens.map(i => '- ' + tirar(i)).join('\n')))].join('\n');
  return { assunto, texto, html };
}

const nomeTarefa = t => `${t.emoji} ${etiquetaHtml(t)}${esc(curto(semMarkdown(t.texto), 110))}`;

/** As métricas no formato do placar: o placar e o resumo do dia (do DIARIO.md). */
function metricas(tarefas, hoje, diario, { fechou, abriu }) {
  const feitas = tarefas.filter(t => t.situacao === 'feita').length;
  const hojeIso = iso(hoje);
  const semana = new Set(Array.from({ length: 7 }, (_, i) => iso(new Date(hoje.getTime() - i * DIA))));
  const noDia = tarefas.filter(t => t.situacao === 'feita' && diaDoFeito(t, hoje) === hojeIso).length;
  const na7 = tarefas.filter(t => t.situacao === 'feita' && semana.has(diaDoFeito(t, hoje))).length;
  const itens = [`<b>Tarefas:</b> ${feitas} de ${tarefas.length} tarefas feitas (${pct(feitas, tarefas.length)}%), `
    + `${noDia} terminada(s) em ${ddmm(hoje)} e ${na7} nos últimos 7 dias.`];
  if (diario) {
    const [horas, ativas] = (diario.horario || '').split(' · ');
    if (ativas) itens.push(`<b>Tempo ativo:</b> ${esc(ativas)}, ${esc((horas || '').replace(':', 'h').replace(/ (\d\d):/, ' $1h'))}.`);
    if (diario.perguntas) itens.push(`<b>Perguntas:</b> ${esc(diario.perguntas)}.`);
    if (diario.pastas) itens.push(`<b>Tempo por pasta:</b> ${esc(diario.pastas)}.`);
    if (diario.commits) itens.push(`<b>Commits:</b> ${esc(diario.commits)}.`);
  }
  if (fechou) itens.push(`<b>Saldo:</b> terminou ${fechou.length} e abriu ${abriu.length}`
    + `${fechou.length > abriu.length ? ': fechou mais do que abriu' : fechou.length < abriu.length ? ': abriu mais do que fechou' : ': empate'}.`);
  return itens;
}

/** 🌅 Comecei: o placar, como foi ontem, os prazos até amanhã e todos os projetos com as tarefas principais. */
function emailComecei(tarefas, antes, agora, hoje, { prazos = [], ontem = null, n = 3 } = {}) {
  const feitas = tarefas.filter(t => t.situacao === 'feita').length, total = tarefas.length;
  const { fechou } = diferenca(antes, tarefas, hoje);
  const ritmo = ritmoDosDias(tarefas, hoje);
  const lista = projetos(tarefas, antes);
  const topo = [
    ...metricas(tarefas, hoje, null, {}),
    antes ? `<b>Desde o ${antes.tipo === 'terminei' ? 'fechamento' : 'último e-mail'}</b> (${ddmm(new Date(antes.quando))} às ${hora(new Date(antes.quando))}): `
      + `${contar(antes).feitas} → ${feitas} feitas (${sinal(feitas - contar(antes).feitas)}).` : '',
    `<b>Ritmo:</b> ${String(ritmo.media).replace('.', ',')} fechadas por dia nos últimos 7 dias; o melhor foi ${ddmm(new Date(ritmo.melhor.dia + 'T12:00'))}, com ${ritmo.melhor.n}.`,
  ].filter(Boolean);
  const ontemItens = ontem ? metricas(tarefas, new Date(hoje.getTime() - DIA), ontem.diario, ontem.saldo || {}).slice(1) : [];
  const secoes = [
    { titulo: '⏰ Prazo vencido ou até amanhã', itens: prazos.map(({ t, p }) => `<b>${ddmm(new Date(p + 'T12:00'))}</b> · ${t.emoji} ${etiquetaHtml(t)}${tarefaHtml(t)}`) },
    { titulo: `⏩ Dá pra matar em segundos (${tarefas.filter(t => t.situacao !== 'feita' && rapida(t)).length})`,
      itens: tarefas.filter(t => t.situacao !== 'feita' && rapida(t)).map(t => `${t.emoji} ${etiquetaHtml(t)}${tarefaHtml(t)}`) },
    { titulo: '✅ Fechou desde o último e-mail', itens: fechou.map(nomeTarefa) },
    { titulo: `📆 Ontem (${ddmm(new Date(hoje.getTime() - DIA))})`, itens: ontemItens },
    { titulo: '📊 Projetos', html: blocoProjetos(lista, tarefas, antes, n).html },
  ];
  return montar(`🌅 Comecei ${ddmm(hoje)} · ${feitas} de ${total} feitas (${pct(feitas, total)}%)`, topo, secoes);
}

/** 🌙 Terminei: as métricas do dia, o que fechou e o que entrou, e todos os projetos com o +N e as tarefas principais. */
function emailTerminei(tarefas, antes, agora, hoje, { diario = null, sozinho = false, n = 3 } = {}) {
  const feitas = tarefas.filter(t => t.situacao === 'feita').length, total = tarefas.length;
  const base = antes ? contar(antes) : { feitas, total };
  const dif = diferenca(antes, tarefas, hoje);
  const ritmo = ritmoDosDias(tarefas, hoje);
  const comparacao = dif.fechou.length > ritmo.media ? 'acima da média' : dif.fechou.length < ritmo.media ? 'abaixo da média' : 'na média';
  const desde = antes ? ` desde o ${antes.tipo === 'comecei' ? 'começo do dia' : 'último e-mail'} (${ddmm(new Date(antes.quando))} às ${hora(new Date(antes.quando))})` : '';
  const topo = [
    ...metricas(tarefas, hoje, diario, dif),
    antes && `<b>Andou:</b> ${base.feitas} → ${feitas} feitas (${sinal(feitas - base.feitas)})${desde} · ${pct(base.feitas, base.total)}% → ${pct(feitas, total)}%.`,
    `<b>Ritmo:</b> ${dif.fechou.length} hoje × ${String(ritmo.media).replace('.', ',')} por dia nos 7 dias antes (${comparacao}). `
      + Object.entries(ritmo.porDia).reverse().map(([d, k]) => `${ddmm(new Date(d + 'T12:00'))}: ${k}`).join(' · '),
    sozinho ? '<i style="color:#888">Mandado sozinho: o dia virou sem o fechamento.</i>' : '',
  ].filter(Boolean);
  const secoes = [
    { titulo: `✅ Terminou (${dif.fechou.length})`, itens: dif.fechou.map(nomeTarefa) },
    { titulo: `🆕 Começou e deixou aberto (${dif.abriu.length})`, itens: dif.abriu.slice(0, 20).map(t => `${t.emoji} ${etiquetaHtml(t)}${tarefaHtml(t)}`)
      .concat(dif.abriu.length > 20 ? [`e mais ${dif.abriu.length - 20}`] : []) },
    { titulo: '📊 Projetos', html: blocoProjetos(projetos(tarefas, antes), tarefas, antes, n).html },
  ];
  return montar(`🌙 Terminei ${ddmm(hoje)} · ${sinal(dif.fechou.length)} feitas · ${feitas} de ${total} (${pct(feitas, total)}%)`, topo, secoes);
}

function lerEstado(arq = ESTADO) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return { fotos: [] }; }
}

function gravarEstado(estado, arq = ESTADO) {
  fs.mkdirSync(path.dirname(arq), { recursive: true, mode: 0o700 });
  estado.fotos = estado.fotos.slice(-60);
  const tmp = `${arq}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(estado) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, arq);
}

/** A foto de base de cada e-mail: pro Comecei, a última de todas; pro Terminei, o Comecei do mesmo dia (ou a última). */
function base(estado, tipo, dia) {
  const fotos = estado.fotos || [];
  if (tipo === 'terminei') {
    const comecei = fotos.filter(f => f.tipo === 'comecei' && f.dia === iso(dia)).pop();
    if (comecei) return comecei;
    return fotos.filter(f => f.dia < iso(dia)).pop() || null;
  }
  return fotos[fotos.length - 1] || null;
}

const jaMandou = (estado, tipo, dia) => (estado.fotos || []).some(f => f.tipo === tipo && f.dia === iso(dia));

module.exports = { foto, diferenca, ritmoDosDias, lerDiario, projetos, principais, rapida, linhaTexto, emailComecei,
  emailTerminei, lerEstado, gravarEstado, base, jaMandou, diaDoFeito, ESTADO };
