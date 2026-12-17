#!/usr/bin/env node
'use strict';
/**
 * Grandes feitos na Agenda (desde 03/12): quando eu termino uma coisa grande, ela vira evento na agenda 🏆 Feitos,
 * no horário em que eu trabalhei nela de verdade, com a nota no nome e o resumo na descrição.
 *
 *   node local/tarefas/feitos.cjs --ver [dias]      # mostra os eventos dos feitos dos últimos dias (padrão 7), sem mandar
 *   node local/tarefas/feitos.cjs --passado [dias]  # manda os dos últimos dias (padrão 60): preenche a Agenda pra trás
 *   (a volta do avisos.cjs, a cada 10 min, chama depoisDaVolta com o que acabou de fechar)
 *
 * O que é grande (decidido em 03/12):
 * - a tarefa com "sprint" no texto (✅);
 * - a tarefa que levou 25 min ou mais de conversa (✅). O ⏱️ certo só sai quando o diario.py roda, às vezes depois do
 *   ✅: por isso a tarefa fechada é olhada de novo a cada volta, por 7 dias, até virar evento;
 * - a sprint inteira: quando fecha a última tarefa de um grupo "**Sprint ...:**" da lista (🏁);
 * - o projeto que passou a "Status: terminado" (🏆, evento de dia inteiro no dia em que terminou).
 *
 * De onde vem o horário: o ⏱️ da tarefa diz quais conversas foram dela ("[fc852ab5@03/12, ...]"), e as conversas do
 * Claude Code guardam a hora de cada mensagem (~/.claude/projects). As mensagens daquele dia de trabalho viram blocos:
 * uma pausa de mais de 30 min (a mesma do diario.py) corta o bloco. Cada bloco é um evento, com a duração certa;
 * o último bloco leva a nota, os de antes levam "🔨 parte i/n" (nos dias antes do ✅, só os de 15 min ou mais). Conversa dividida entre várias tarefas aparece em
 * todas (não dá pra saber que pedaço foi de qual).
 *
 * A nota (0 a 10), sempre com a conta na descrição:
 *   6 por ter terminado
 * + 2 pelo prazo: com prazo, 2 se fechou até ele (0 se passou); sem prazo, 2 se levou até 3 dias do ▶️ ao ✅, 1 até 7
 * + 2 pela constância: em quantos dos dias do ▶️ ao ✅ eu trabalhei nela (metade ou mais dos dias = 2).
 *
 * Sem repetir: cada evento tem uma chave (tarefa + dia + bloco). O Apps Script procura a chave antes de criar e, se
 * achar, só atualiza. O que não saiu (o script ainda sem a permissão da Agenda, sem internet) fica na fila em
 * ~/.config/task-tracker/feitos.json por até 14 dias.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { diaDeTrabalho, dataSemAno, iso, ddmm } = require('./ler.cjs');
const prazoDe = (t, hoje) => require('./avisos.cjs').prazoDe(t, hoje); // na hora: o avisos.cjs também chama este arquivo

const PASTA = path.join(os.homedir(), '.config', 'task-tracker');
const ESTADO = path.join(PASTA, 'feitos.json');
const CONVERSAS = [path.join(os.homedir(), '.claude', 'projects'), path.join(os.homedir(), '.claude', 'outras-maquinas')];
const REPOS = path.join(os.homedir(), 'dev');
const PAUSA = 30 * 60e3;        // mais que isso parado corta o bloco (igual ao diario.py)
const BLOCO_MINIMO = 3 * 60e3;  // bloco de uma mensagem só não vira evento
const PARTE_MINIMA = 15 * 60e3;  // nos dias antes do ✅, só entra o bloco de 15 min ou mais (senão a Agenda vira confete)
const GRANDE_MIN = 25;         // era 30 até 17/12
const DIAS_DE_REVISAO = 7;     // por quantos dias a tarefa fechada é olhada de novo (o ⏱️ certo só sai com o diario.py)
const DIA = 864e5;
const DIAS_NA_FILA = 14;

const RE_TEMPO = /⏱️?\s*(?:\d+h\d{1,2}|\d+\s*min)?\s*\[([^\]]*)\]/u;
const RE_FIM = /✅\s*(\d{1,2})\/(\d{1,2})/gu;
const RE_SPRINT = /\bsprint\b/i;

function limpo(s, max = 150) {
  const t = String(s).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').replace(/~~/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}
const chaveCurta = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
const duracao = min => (min >= 60 ? `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.round(min)}min`);
const virgula = n => String(n).replace('.', ',');
const diasEntre = (de, ate) => Math.round((new Date(ate + 'T12:00') - new Date(de + 'T12:00')) / DIA);

/** "[fc852ab5@03/12, 0c3a71ce]" da linha crua → [{ conversa: 'fc852ab5', dia: '2026-12-03' | '' }]. */
function refsDe(bruta, hoje) {
  const m = String(bruta).match(RE_TEMPO);
  if (!m) return [];
  return m[1].split(',').map(r => r.trim()).filter(Boolean).map(r => {
    const [conversa, dia] = r.split('@');
    const dm = (dia || '').match(/^(\d{1,2})\/(\d{1,2})$/);
    return { conversa: conversa.slice(0, 8), dia: dm ? dataSemAno(+dm[1], +dm[2], hoje) : '' };
  }).filter(r => /^[0-9a-f]{8}$/.test(r.conversa));
}

/** O dia do último ✅ da linha ('aaaa-mm-dd' ou ''). */
function fimDe(bruta, hoje) {
  const todos = [...String(bruta).matchAll(RE_FIM)];
  const m = todos.pop();
  return m ? dataSemAno(+m[1], +m[2], hoje) : '';
}

// ---------- horários das conversas ----------

const cacheMomentos = new Map();

/** Os arquivos .jsonl da conversa (o mesmo lugar que o diario.py lê: o .jsonl de cada pasta, sem as pastas de subagentes). */
function arquivosDaConversa(conversa) {
  const achados = [];
  for (const raiz of CONVERSAS) {
    if (!fs.existsSync(raiz)) continue;
    const pastas = raiz.endsWith('projects')
      ? fs.readdirSync(raiz).map(p => path.join(raiz, p))
      : fs.readdirSync(raiz).flatMap(m => { const p = path.join(raiz, m, 'projects'); return fs.existsSync(p) ? fs.readdirSync(p).map(x => path.join(p, x)) : []; });
    for (const p of pastas) {
      let nomes = [];
      try { nomes = fs.readdirSync(p); } catch { continue; }
      for (const n of nomes) if (n.startsWith(conversa) && n.endsWith('.jsonl')) achados.push(path.join(p, n));
    }
  }
  return achados;
}

/** A hora de cada mensagem minha e da resposta, em ordem. */
function momentosDaConversa(conversa) {
  if (cacheMomentos.has(conversa)) return cacheMomentos.get(conversa);
  const momentos = [];
  for (const arq of arquivosDaConversa(conversa)) {
    for (const linha of fs.readFileSync(arq, 'utf8').split('\n')) {
      if (!linha.includes('"timestamp"')) continue;
      let d;
      try { d = JSON.parse(linha); } catch { continue; }
      if ((d.type === 'user' || d.type === 'assistant') && d.timestamp) {
        const t = new Date(d.timestamp);
        t.pasta = d.cwd || ''; // a pasta onde a conversa estava: diz de quais repositórios são os commits
        momentos.push(t);
      }
    }
  }
  momentos.sort((a, b) => a - b);
  cacheMomentos.set(conversa, momentos);
  return momentos;
}

/** Os momentos de várias refs, separados por dia de trabalho: { 'aaaa-mm-dd': [Date, ...] }. */
function momentosPorDia(refs, lerMomentos = momentosDaConversa) {
  const dias = {};
  const vistos = new Set();
  for (const r of refs) {
    for (const t of lerMomentos(r.conversa)) {
      const dia = iso(diaDeTrabalho(t));
      if (r.dia && dia !== r.dia) continue;
      const k = `${r.conversa}|${t.getTime()}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      (dias[dia] = dias[dia] || []).push(t);
    }
  }
  for (const d of Object.values(dias)) d.sort((a, b) => a - b);
  return dias;
}

/** Momentos em ordem → blocos { inicio, fim } cortados nas pausas de mais de 30 min. Bloco de 1 mensagem só cai. */
function blocos(momentos) {
  const saida = [];
  for (const t of momentos) {
    const ult = saida[saida.length - 1];
    if (ult && t - ult.fim <= PAUSA) ult.fim = t;
    else saida.push({ inicio: t, fim: t });
  }
  const bons = saida.filter(b => b.fim - b.inicio >= BLOCO_MINIMO);
  if (bons.length || !saida.length) return bons;
  // nenhum chegou a 3 min: fica o maior, com pelo menos 5 min na Agenda pra dar pra ver
  const b = saida.reduce((a, x) => (x.fim - x.inicio > a.fim - a.inicio ? x : a));
  return [{ inicio: b.inicio, fim: new Date(Math.max(+b.fim, +b.inicio + 5 * 60e3)) }];
}

const minutosDe = bs => bs.reduce((s, b) => s + (b.fim - b.inicio) / 60e3, 0);

// ---------- nota ----------

/**
 * A nota de 0 a 10 e a conta dela.
 * comecou/terminou/prazo em 'aaaa-mm-dd' (comecou vazio = o primeiro dia com trabalho); diasComTrabalho: quantos dias
 * de trabalho tiveram mensagem dela.
 */
function nota({ comecou, terminou, prazo, diasComTrabalho }) {
  const inicio = comecou && comecou <= terminou ? comecou : terminou;
  const corridos = diasEntre(inicio, terminou) + 1;
  let pPrazo, porQue;
  if (prazo) {
    pPrazo = terminou <= prazo ? 2 : 0;
    porQue = terminou <= prazo ? `fechou até o prazo, ${ddmm(new Date(prazo + "T12:00"))}` : `passou do prazo, ${ddmm(new Date(prazo + "T12:00"))}`;
  } else {
    pPrazo = corridos <= 3 ? 2 : corridos <= 7 ? 1 : 0;
    porQue = `sem prazo, ${corridos === 1 ? 'no mesmo dia' : `${corridos} dias do começo ao fim`}`;
  }
  const trabalhados = Math.max(1, Math.min(diasComTrabalho || 1, corridos));
  const pConst = Math.round(Math.min(2, (trabalhados / corridos) * 4) * 2) / 2;
  const total = 6 + pPrazo + pConst;
  return {
    nota: total, corridos,
    conta: `${virgula(total)} = 6 por terminar + ${pPrazo} pelo prazo (${porQue}) + ${virgula(pConst)} pela constância (trabalhei em ${trabalhados} de ${corridos} dia${corridos > 1 ? 's' : ''})`,
  };
}

// ---------- commits ----------

let cacheRepos = null;
function repos() {
  if (cacheRepos) return cacheRepos;
  cacheRepos = [];
  const andar = (dir, prof) => {
    let itens = [];
    try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (itens.some(i => i.name === '.git')) { cacheRepos.push(dir); return; }
    if (prof >= 3) return;
    for (const i of itens) if (i.isDirectory() && !i.name.startsWith('.') && i.name !== 'node_modules' && !i.name.startsWith('backup')) andar(path.join(dir, i.name), prof + 1);
  };
  andar(REPOS, 0);
  return cacheRepos;
}

/**
 * Os commits feitos dentro dos blocos, só nos repositórios onde as conversas da tarefa estavam (pastas): outra conversa
 * rodando ao mesmo tempo em outro projeto não entra. ['task-tracker: mensagem', ...].
 */
function commitsNosBlocos(bs, pastas = []) {
  if (!bs.length || !pastas.length) return [];
  const de = new Date(Math.min(...bs.map(b => +b.inicio)) - 5 * 60e3);
  const ate = new Date(Math.max(...bs.map(b => +b.fim)) + 15 * 60e3);
  const saida = [];
  const dela = repos().filter(r => pastas.some(p => p === r || p.startsWith(r + path.sep)));
  for (const r of dela) {
    const g = spawnSync('git', ['-C', r, 'log', '--all', `--since=${de.toISOString()}`, `--until=${ate.toISOString()}`, '--format=%at %s'], { encoding: 'utf8' });
    for (const l of (g.stdout || '').split('\n').filter(Boolean)) {
      const [t, ...msg] = l.split(' ');
      const quando = +t * 1000;
      if (bs.some(b => quando >= +b.inicio - 5 * 60e3 && quando <= +b.fim + 15 * 60e3)) saida.push(`${path.basename(r)}: ${limpo(msg.join(' '), 90)}`);
    }
  }
  return [...new Set(saida)];
}

// ---------- os eventos ----------

/**
 * Um feito (tarefa, sprint ou projeto) → eventos { chave, titulo, inicio, fim, diaTodo, descricao }.
 * feito: { chave, tipo: 'tarefa'|'sprint'|'projeto', titulo, projeto, texto, comecou, terminou, prazo, refs, ate? }
 * ate: o momento em que vi o ✅ (na volta ao vivo): bloco que começou depois não é dele e o último para ali.
 */
function eventosDoFeito(feito, { lerMomentos = momentosDaConversa, lerCommits = commitsNosBlocos } = {}) {
  const porDia = momentosPorDia(feito.refs, lerMomentos);
  const dias = Object.keys(porDia).filter(d => d <= feito.terminou).sort();
  const todos = [];
  for (const d of dias) {
    let bs = blocos(porDia[d]);
    if (d !== feito.terminou) bs = bs.filter(b => b.fim - b.inicio >= PARTE_MINIMA);
    if (feito.ate && d === feito.terminou) {
      bs = bs.filter(b => b.inicio < feito.ate).map(b => ({ inicio: b.inicio, fim: b.fim > feito.ate ? feito.ate : b.fim }));
    }
    bs.forEach(b => todos.push({ dia: d, ...b }));
  }
  const n = nota({ comecou: feito.comecou || dias[0] || feito.terminou, terminou: feito.terminou, prazo: feito.prazo, diasComTrabalho: dias.length });
  const icone = { tarefa: '✅', sprint: '🏁', projeto: '🏆' }[feito.tipo];
  const ativo = minutosDe(todos);
  const pastas = [...new Set(dias.flatMap(d => porDia[d].filter(t => todos.some(b => t >= b.inicio && t <= b.fim)).map(t => t.pasta).filter(Boolean)))];
  const commits = lerCommits(todos, pastas);
  const descricao = [
    `${icone} ${feito.projeto}`,
    limpo(feito.texto, 600),
    '',
    `Nota ${n.conta}.`,
    ativo ? `Trabalhei ${duracao(ativo)} em ${todos.length} bloco${todos.length > 1 ? 's' : ''}, em ${dias.length} dia${dias.length > 1 ? 's' : ''} (${dias.map(d => ddmm(new Date(d + 'T12:00'))).join(', ')}).` : 'Sem conversa ligada (sem ⏱️), então sem horário: evento de dia inteiro.',
    feito.extra || '',
    commits.length ? `Commits:\n${commits.slice(0, 10).map(c => `• ${c}`).join('\n')}${commits.length > 10 ? `\n• e mais ${commits.length - 10}` : ''}` : '',
    feito.refs.length ? `Conversas: ${[...new Set(feito.refs.map(r => r.conversa))].join(', ')}` : '',
  ].filter((l, i) => l !== '' || i === 2).join('\n');
  const titulo = `${icone} ${virgula(n.nota)} · ${limpo(feito.titulo, 90)}`;

  if (feito.tipo === 'projeto' || !todos.length) {
    return [{ chave: chaveCurta(`${feito.chave}|dia`), titulo, diaTodo: true, inicio: feito.terminou, fim: feito.terminou, descricao, nota: n.nota }];
  }
  return todos.map((b, i) => {
    const ultimo = i === todos.length - 1;
    return {
      chave: chaveCurta(`${feito.chave}|${b.dia}|${i}`),
      titulo: ultimo ? titulo : `🔨 ${limpo(feito.titulo, 80)} (parte ${i + 1}/${todos.length})`,
      diaTodo: false,
      inicio: b.inicio.toISOString(),
      fim: b.fim.toISOString(),
      descricao: ultimo ? descricao : `${icone} ${feito.projeto}\nParte ${i + 1} de ${todos.length}, das ${hhmm(b.inicio)} às ${hhmm(b.fim)}. O resumo e a nota ficam no último bloco.`,
      nota: n.nota,
    };
  });
}

/** Minutos de cada ref já divididos entre as tarefas que citam a mesma conversa-dia (a regra do diario.py). */
function citacoes(tarefas, hoje) {
  const c = new Map();
  for (const t of tarefas) for (const r of refsDe(t._bruta, hoje)) c.set(`${r.conversa}@${r.dia}`, (c.get(`${r.conversa}@${r.dia}`) || 0) + 1);
  return c;
}

/** Tempo da tarefa: o ⏱️ que o diario.py escreveu, ou (se ainda não escreveu) a conta pelas conversas. */
function minutosDaTarefa(t, hoje, cit, lerMomentos = momentosDaConversa) {
  if (t.minutos) return t.minutos;
  let total = 0;
  for (const r of refsDe(t._bruta, hoje)) {
    const porDia = momentosPorDia([r], lerMomentos);
    const min = Object.values(porDia).reduce((s, ms) => s + minutosDe(blocos(ms)), 0);
    total += min / (cit.get(`${r.conversa}@${r.dia}`) || 1);
  }
  return total;
}

/**
 * Os feitos grandes entre as tarefas que fecharam (ids). Também as sprints que fecharam por causa delas.
 * tarefas: todas, com _bruta (lerComLinhas do avisos.cjs). ate: o momento da volta, ou nada (passado).
 */
function feitosGrandes(tarefas, ids, hoje, { ate, lerMomentos = momentosDaConversa } = {}) {
  const cit = citacoes(tarefas, hoje);
  const feitos = [];
  const grupos = new Set();
  for (const t of tarefas) {
    if (!ids.has(t.id) || t.situacao !== 'feita') continue;
    const terminou = fimDe(t._bruta, hoje) || iso(hoje);
    const base = { projeto: `${t.emoji} ${t.projeto}`.trim(), texto: t.texto, comecou: t.comecou, terminou, prazo: prazoDe(t, hoje), refs: refsDe(t._bruta, hoje), ate };
    if (RE_SPRINT.test(t.texto) || minutosDaTarefa(t, hoje, cit, lerMomentos) >= GRANDE_MIN) {
      feitos.push({ ...base, chave: `t:${t.id}`, tipo: RE_SPRINT.test(t.texto) ? 'sprint' : 'tarefa', titulo: t.texto });
    }
    if (t.grupo && RE_SPRINT.test(t.grupo)) grupos.add(`${t.projeto}\u0000${t.grupo}`);
  }
  for (const g of grupos) {
    const [projeto, grupo] = g.split('\u0000');
    const doGrupo = tarefas.filter(t => t.projeto === projeto && t.grupo === grupo);
    if (!doGrupo.length || doGrupo.some(t => t.situacao !== 'feita')) continue;
    const fins = doGrupo.map(t => fimDe(t._bruta, hoje)).filter(Boolean).sort();
    const comecos = doGrupo.map(t => t.comecou).filter(Boolean).sort();
    const prazos = doGrupo.map(t => prazoDe(t, hoje)).filter(Boolean).sort();
    feitos.push({
      chave: `g:${projeto}|${grupo}`, tipo: 'sprint', titulo: `${grupo} (${projeto})`, projeto: `${doGrupo[0].emoji} ${projeto}`.trim(),
      texto: `${grupo}: ${doGrupo.length} tarefa${doGrupo.length > 1 ? 's' : ''}.\n${doGrupo.map(t => `• ${limpo(t.texto, 120)}`).join('\n')}`,
      comecou: comecos[0] || '', terminou: fins.pop() || iso(hoje), prazo: prazos.pop() || '',
      refs: doGrupo.flatMap(t => refsDe(t._bruta, hoje)), ate,
    });
  }
  return feitos;
}

/** O projeto que acabou de virar "terminado" → um feito de dia inteiro. */
function feitoDoProjeto(tarefas, projeto, hoje) {
  const dele = tarefas.filter(t => t.projeto === projeto);
  const feitas = dele.filter(t => t.situacao === 'feita');
  const comecos = dele.map(t => t.comecou).filter(Boolean).sort();
  const minutos = dele.reduce((s, t) => s + (t.minutos || 0), 0);
  return {
    chave: `p:${projeto}`, tipo: 'projeto', titulo: `${projeto} terminou`, projeto: `${dele[0]?.emoji || ''} ${projeto}`.trim(),
    texto: `${feitas.length} de ${dele.length} tarefas feitas${minutos ? `, ${duracao(minutos)} de conversa somando os ⏱️` : ''}.`,
    comecou: comecos[0] || '', terminou: iso(hoje), prazo: '', refs: dele.flatMap(t => refsDe(t._bruta, hoje)),
  };
}

// ---------- estado e envio ----------

function lerEstado() {
  try { return JSON.parse(fs.readFileSync(ESTADO, 'utf8')); } catch { return { fila: [], projetos: null }; }
}

function gravarEstado(estado) {
  fs.mkdirSync(PASTA, { recursive: true, mode: 0o700 });
  const tmp = `${ESTADO}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(estado, null, 1) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, ESTADO);
}

/** Manda a fila em lotes de 20. Devolve o que ficou (deu erro). */
async function mandarFila(cfg, fila, chamar) {
  const ficaram = [];
  for (let i = 0; i < fila.length; i += 20) {
    const lote = fila.slice(i, i + 20);
    try {
      const r = await chamar(cfg, 'feitos', { eventos: lote.map(({ quando, nota: _n, ...e }) => e) });
      console.log(`🏆 Agenda: ${r.criados || 0} evento(s) novo(s), ${r.atualizados || 0} atualizado(s).`);
    } catch (e) {
      console.log(`… ${lote.length} evento(s) dos feitos na fila: ${e.message}`);
      ficaram.push(...lote);
    }
  }
  return ficaram;
}

/** Junta na fila sem repetir a chave (a mais nova ganha) e tira o que passou de 14 dias. */
function porNaFila(fila, eventos, agora = new Date()) {
  const mapa = new Map((fila || []).map(e => [e.chave, e]));
  for (const e of eventos) mapa.set(e.chave, { ...e, quando: agora.toISOString() });
  const limite = new Date(agora - DIAS_NA_FILA * DIA).toISOString();
  return [...mapa.values()].filter(e => e.quando > limite);
}

/**
 * As tarefas fechadas nos últimos 7 dias que ainda não viraram evento, olhadas de novo: a que passou do tempo mínimo
 * depois do ✅ (o diario.py recalculou o ⏱️) entra agora, com o bloco parando na hora em que ela fechou de verdade.
 * fechadas: { id: { quando: ISO do fechamento, mandada: bool } }, guardado no feitos.json. jaVao: os feitos desta volta.
 */
function revisar(fechadas, tarefas, novas, jaVao, hoje, agora, opcoes = {}) {
  const limite = new Date(agora - DIAS_DE_REVISAO * DIA).toISOString();
  const saida = Object.fromEntries(Object.entries(fechadas || {}).filter(([, f]) => f.quando > limite).map(([id, f]) => [id, { ...f }]));
  for (const n of novas) saida[n.id] = { quando: agora.toISOString(), mandada: false };
  const vao = new Set(jaVao.map(f => f.chave));
  const feitos = [];
  for (const [id, f] of Object.entries(saida)) {
    if (f.mandada) continue;
    if (!vao.has(`t:${id}`)) {
      // só a tarefa: o grupo da sprint já foi visto quando a última dela fechou
      const achados = feitosGrandes(tarefas, new Set([id]), hoje, { ...opcoes, ate: new Date(f.quando) }).filter(x => x.chave === `t:${id}`);
      if (!achados.length) continue;
      feitos.push(...achados);
    }
    f.mandada = true;
  }
  return { fechadas: saida, feitos };
}

/**
 * Chamado pela volta do avisos.cjs: as tarefas que acabaram de fechar (novas, do detectar) e os projetos que viraram
 * "terminado" desde a última volta viram eventos. Erro aqui nunca derruba os e-mails.
 */
async function depoisDaVolta(cfg, tarefas, novas, { agora = new Date(), chamar } = {}) {
  const hoje = diaDeTrabalho(agora);
  const estado = lerEstado();
  const feitos = feitosGrandes(tarefas, new Set(novas.map(n => n.id)), hoje, { ate: agora });
  const rev = revisar(estado.fechadas, tarefas, novas, feitos, hoje, agora);
  estado.fechadas = rev.fechadas;
  feitos.push(...rev.feitos);

  const status = {};
  for (const t of tarefas) if (t.projeto !== 'Rápidas' && t._status) status[t.projeto] = t._status;
  if (estado.projetos) {
    for (const [p, s] of Object.entries(status)) {
      if (/^terminad/i.test(s) && !/^terminad/i.test(estado.projetos[p] || '')) feitos.push(feitoDoProjeto(tarefas, p, hoje));
    }
  }
  estado.projetos = status;

  const eventos = feitos.flatMap(f => eventosDoFeito(f));
  for (const e of eventos.filter(e => /^\S+ \d/u.test(e.titulo))) console.log(`🏆 feito: ${e.titulo}`);
  estado.fila = porNaFila(estado.fila, eventos, agora);
  if (estado.fila.length) estado.fila = await mandarFila(cfg, estado.fila, chamar || require('./sincronizar.cjs').chamar);
  gravarEstado(estado);
  return eventos;
}

/** Os feitos grandes cujo ✅ caiu nos últimos `dias` dias (pra ver ou pra preencher a Agenda pra trás). */
function feitosDoPassado(tarefas, dias, agora = new Date()) {
  const hoje = diaDeTrabalho(agora);
  const desde = iso(new Date(hoje - (dias - 1) * DIA));
  const ids = new Set(tarefas.filter(t => t.situacao === 'feita' && (fimDe(t._bruta, hoje) || '') >= desde).map(t => t.id));
  return feitosGrandes(tarefas, ids, hoje).filter(f => f.terminou >= desde);
}

function mostrar(eventos) {
  const fmt = e => e.diaTodo ? `${ddmm(new Date(e.inicio + 'T12:00'))} (dia todo)` : `${ddmm(new Date(e.inicio))} ${hhmm(new Date(e.inicio))}–${hhmm(new Date(e.fim))}`;
  for (const e of eventos) console.log(`${fmt(e).padEnd(20)} ${e.titulo}`);
}

async function main() {
  const args = process.argv.slice(2);
  const numero = (padrao) => { const n = parseInt(args.find(a => /^\d+$/.test(a)), 10); return Number.isFinite(n) ? n : padrao; };
  try {
    const { lerComLinhas } = require('./avisos.cjs');
    const { lerConfig, chamar } = require('./sincronizar.cjs');
    const cfg = lerConfig();
    const tarefas = lerComLinhas(cfg);
    if (args.includes('--passado')) {
      const eventos = feitosDoPassado(tarefas, numero(60)).flatMap(f => eventosDoFeito(f));
      mostrar(eventos);
      const estado = lerEstado();
      estado.fila = await mandarFila(cfg, porNaFila(estado.fila, eventos), chamar);
      if (!estado.projetos) estado.projetos = Object.fromEntries(tarefas.filter(t => t._status).map(t => [t.projeto, t._status]));
      gravarEstado(estado);
      return;
    }
    const feitos = feitosDoPassado(tarefas, numero(7));
    for (const f of feitos) {
      console.log(`\n${limpo(f.titulo, 100)}`);
      const evs = eventosDoFeito(f);
      mostrar(evs);
      console.log('   ' + evs[evs.length - 1].descricao.split('\n').slice(2, 4).join('\n   '));
    }
    const estado = lerEstado();
    if (estado.fila?.length) console.log(`\n${estado.fila.length} evento(s) na fila esperando o Apps Script.`);
    if (!feitos.length) console.log('Nenhum feito grande nesses dias.');
  } catch (e) {
    console.error(`✘ ${e.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { refsDe, fimDe, blocos, momentosPorDia, nota, eventosDoFeito, feitosGrandes, feitoDoProjeto, porNaFila, revisar, depoisDaVolta, feitosDoPassado, minutosDaTarefa };
