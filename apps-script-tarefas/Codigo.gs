/**
 * Tarefas: a planilha que junta as minhas tarefas e o App da Web que a página do celular e o PC chamam.
 *
 * Quem chama e pra quê (sempre POST com {acao, token, ...} em text/plain, pra o navegador não pedir "preflight"):
 * - o PC, a cada 10 min (local/tarefas/sincronizar.cjs):
 *     "pendentes" → as marcações do celular que ainda não chegaram nos arquivos;
 *     "enviar"    → as tarefas abertas da lista mestra e das tabelas dos projetos, quais marcações entraram e os
 *                   nomes dos níveis de prioridade (guardados nas propriedades do script);
 *     "feitos"    → os grandes feitos (local/tarefas/feitos.cjs) viram eventos na agenda 🏆 Feitos (desde 03/12);
 * - a aba Tarefas da página do celular:
 *     "listar" → as tarefas da planilha + o Google Tasks e a Agenda ao vivo + as marcações dos últimos dias + os níveis;
 *     "marcar" → marquei ou desmarquei. Do Google Tasks, conclui lá na hora. Da lista e das tabelas, fica registrada
 *                aqui até o PC escrever no arquivo (a lista manda). Da Agenda, fica só aqui: evento não tem "feito".
 *
 * A chave (TOKEN) vem do Segredo.gs, que só existe no PC e aqui (gerado pelo sincronizar.cjs --configurar).
 * O endereço é aberto (o celular chama sem login do Google), então sem a chave nada é lido nem escrito; o doGet
 * só diz se está no ar.
 *
 * Abas da planilha (criadas por autorizar() ou na primeira chamada):
 * - Tarefas: a foto mais nova do PC, uma linha por tarefa aberta. É reescrita a cada envio;
 * - Marcações: o que eu marquei no celular, com quando e o que aconteceu com a marcação;
 * - Agendas: as agendas da conta, com a caixa "Mostrar" e o "Tipo" (tarefa, rotina, aviso ou lembrança);
 * - Listas: as listas do Google Tasks, com o "Tipo" (tarefa ou compra);
 * - Envios: quando o PC mandou e quantas tarefas (as últimas 500 voltas).
 *
 * O Tipo arruma a aba do site: "aviso" (calendário da faculdade, feriado, corrida) fica fechado num canto, "rotina"
 * vai pro bloco da agenda do dia, "compra" vai pro grupo 🛒 Compras e "lembrança" (uma data que eu guardo, como as
 * da agenda 💘) aparece no topo do dia sem caixa de marcar: não é tarefa. Na primeira vez o tipo é chutado pelo nome
 * (ver tipoDaAgenda e tipoDaLista); trocar na planilha vale na próxima vez que a página buscar.
 *
 * Datas (desde 16/11): a planilha fica no jeito do Brasil (fuso de São Paulo e localidade pt_BR) e o próprio script põe
 * o formato. As colunas "Quando" (Marcações e Envios) ficam em dd/MM/yyyy HH:mm:ss; o "comecou" e o "prazo" da aba
 * Tarefas, que não têm hora, em dd/MM/yyyy. Formatar a coluna à mão não pegava: a localidade era a dos EUA (11/8/2026
 * era 8 de novembro), o comecou e o prazo iam como texto ("2026-11-08", que formato de data não muda) e a aba Tarefas
 * é reescrita a cada envio. Agora eles vão como data de verdade, e o listar devolve "aaaa-mm-dd" pro site, como antes.
 */

// nivel (desde 12/11): a prioridade da tarefa, de "🎯1" a "🎯5" no arquivo. area (desde 16/11): a área do projeto (a
// linha "Área:" da lista), que dá a coluna do Quadro. As novas ficam no fim, então a aba antiga só ganha as colunas.
const COLUNAS = ['id', 'origem', 'projeto', 'emoji', 'grupo', 'quem', 'situacao', 'texto', 'falta', 'proximo', 'comecou', 'prazo', 'minutos', 'nivel', 'area'];
const CAB_MARCACOES = ['Quando', 'Marca', 'Id', 'Origem', 'Feita', 'Tarefa', 'O que aconteceu'];
const CAB_AGENDAS = ['Agenda', 'Mostrar', 'Id', 'Tipo'];
const CAB_LISTAS = ['Lista', 'Tipo', 'Id'];
const TIPOS_AGENDA = ['tarefa', 'rotina', 'aviso', 'lembrança'];
const TIPOS_LISTA = ['tarefa', 'compra'];
const CAB_ENVIOS = ['Quando', 'Tarefas abertas', 'Marcações que entraram', 'Que não acharam a linha'];
const DIAS_DE_AGENDA = 8;     // hoje + 7
const DIAS_DE_MARCACOES = 3;  // o que o site mostra como "marquei" além do que já saiu da lista
const DIAS_DE_MARCACOES_AGENDA = 60; // evento marcado continua marcado enquanto aparece (viagem de vários dias)
const MAX_EVENTOS = 500;
const FORMATO_DATA_HORA = 'dd/MM/yyyy HH:mm:ss';
const FORMATO_DATA = 'dd/MM/yyyy';
const COLUNAS_DE_DATA = ['comecou', 'prazo']; // na aba Tarefas: data sem hora
const NOME_FEITOS = '🏆 Feitos';
const MAX_FEITOS = 50; // eventos por chamada (o PC manda em lotes de 20)

/* ---------- entrada ---------- */

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font-family:sans-serif">Tarefas: o App da Web está no ar.</p>');
}

function doPost(e) {
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (_) { return resposta({ erro: 'pedido inválido' }); }
  if (!p || typeof TOKEN === 'undefined' || p.token !== TOKEN) return resposta({ erro: 'chave errada' });
  try {
    if (p.acao === 'listar') return resposta(listar());
    // o que escreve na planilha passa um de cada vez (o PC e o celular podem chamar juntos)
    const trava = LockService.getScriptLock();
    if (!trava.tryLock(20000)) return resposta({ erro: 'a planilha está ocupada, tente de novo' });
    try {
      if (p.acao === 'marcar') return resposta(marcar(p));
      if (p.acao === 'pendentes') return resposta(pendentes());
      if (p.acao === 'enviar') return resposta(enviar(p));
      if (p.acao === 'feitos') return resposta(feitos(p));
    } finally {
      trava.releaseLock();
    }
    return resposta({ erro: 'ação desconhecida' });
  } catch (err) {
    return resposta({ erro: String((err && err.message) || err) });
  }
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Rode esta uma vez no editor: pede as permissões (planilha, Agenda, Tasks) e monta as abas e a agenda 🏆 Feitos. */
function autorizar() {
  aba('Tarefas', COLUNAS);
  aba('Marcações', CAB_MARCACOES);
  aba('Envios', CAB_ENVIOS);
  agendaDosFeitos(); // pede a permissão de escrever na Agenda e cria a 🏆 Feitos antes de listar as agendas
  const novas = atualizarAgendas(true);
  const listas = (Tasks.Tasklists.list({ maxResults: 100 }).items || []).length;
  Logger.log(`Tudo certo: ${novas} agenda(s) na aba Agendas e ${listas} lista(s) no Google Tasks.`);
}

/* ---------- planilha ---------- */

function aba(nome, cabecalho) {
  const pl = SpreadsheetApp.getActiveSpreadsheet();
  const fuso = Session.getScriptTimeZone();
  if (pl.getSpreadsheetTimeZone() !== fuso) pl.setSpreadsheetTimeZone(fuso);
  // a planilha foi criada com a localidade dos EUA: no Brasil a data é dia/mês/ano
  if (pl.getSpreadsheetLocale() !== 'pt_BR') pl.setSpreadsheetLocale('pt_BR');
  let a = pl.getSheetByName(nome);
  if (!a) {
    a = pl.insertSheet(nome);
    a.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold');
    a.setFrozenRows(1);
  } else if (a.getLastColumn() < cabecalho.length) {
    // aba de uma versão anterior: ganha as colunas novas no fim
    a.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold');
  }
  return a;
}

/** O tipo chutado pelo nome da agenda, na primeira vez que ela aparece. */
function tipoDaAgenda(nome) {
  if (/💘|❤|♥|lembran|namoro/i.test(nome)) return 'lembrança';
  if (/rotina/i.test(nome)) return 'rotina';
  if (/pucpr|ufpr|faculdade|feriado|holiday|anivers|birthday|formula|f1|semana|calend/i.test(nome)) return 'aviso';
  return 'tarefa';
}

function tipoDaLista(nome) {
  return /compra|mercado|shopee/i.test(nome) ? 'compra' : 'tarefa';
}

function listaSuspensa(a, coluna, opcoes) {
  if (a.getLastRow() < 2) return;
  a.getRange(2, coluna, a.getLastRow() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(opcoes, true).build());
}

/** Texto que vem de fora nunca vira fórmula na planilha. */
function seguro(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** Põe o dd/MM/yyyy HH:mm:ss na coluna "Quando" (a primeira) da aba, do cabeçalho pra baixo, nas linhas que existem. */
function formatarQuando(a) {
  if (a.getMaxRows() > 1) a.getRange(2, 1, a.getMaxRows() - 1, 1).setNumberFormat(FORMATO_DATA_HORA);
}

/** "2026-11-08" → a data (meia-noite no fuso do script, que é o da planilha); vazio ou outro texto → ''. */
function paraData(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : '';
}

function linhas(a) {
  const n = a.getLastRow() - 1;
  return n > 0 ? a.getRange(2, 1, n, a.getLastColumn()).getValues() : [];
}

/* ---------- listar (a página do celular) ---------- */

function listar() {
  const avisos = [];
  const tz = Session.getScriptTimeZone();
  // comecou e prazo vêm como data (desde 16/11) ou como texto (envio de antes): o site recebe sempre "aaaa-mm-dd"
  const tarefas = linhas(aba('Tarefas', COLUNAS)).map(l => {
    const t = {};
    COLUNAS.forEach((c, i) => {
      const v = l[i];
      t[c] = c === 'minutos' ? Number(v) || 0 : v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v);
    });
    return t;
  }).filter(t => t.id);

  let google = [];
  try { google = lerGoogleTasks(); } catch (err) { avisos.push('Google Tasks: ' + err.message); }
  let agenda = [];
  try { agenda = lerAgenda(); } catch (err) { avisos.push('Agenda: ' + err.message); }

  return {
    tarefas, google, agenda,
    marcas: marcasRecentes(),
    niveis: lerNiveisGuardados(),
    enviadoEm: PropertiesService.getScriptProperties().getProperty('ultimoEnvio') || '',
    agora: new Date().toISOString(),
    avisos,
  };
}

/** Os nomes dos níveis de prioridade que o PC mandou no último envio (a seção "## 🎯 Prioridades" da lista). */
function lerNiveisGuardados() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('niveis') || '[]'); } catch (err) { return []; }
}

/** As tarefas abertas de todas as listas do Google Tasks da conta. */
function lerGoogleTasks() {
  const saida = [];
  const a = aba('Listas', CAB_LISTAS);
  const tipos = {};
  linhas(a).forEach(l => { tipos[String(l[2])] = String(l[1]) || 'tarefa'; });
  const novas = [];
  let pagina;
  do {
    const r = Tasks.Tasklists.list({ maxResults: 100, pageToken: pagina });
    for (const lista of r.items || []) {
      if (!(lista.id in tipos)) {
        tipos[lista.id] = tipoDaLista(lista.title);
        novas.push([seguro(lista.title), tipos[lista.id], lista.id]);
      }
      let pt;
      do {
        const rt = Tasks.Tasks.list(lista.id, { showCompleted: false, showHidden: false, maxResults: 100, pageToken: pt });
        for (const t of rt.items || []) {
          if (!t.title || !t.title.trim()) continue;
          saida.push({
            id: 'g-' + t.id, origem: 'google', projeto: lista.title, emoji: '📝', grupo: '', quem: '🙋',
            situacao: 'sem', texto: t.title.trim(), falta: (t.notes || '').trim(), proximo: '',
            comecou: '', prazo: t.due ? t.due.slice(0, 10) : '', minutos: 0,
            lista: lista.id, tarefa: t.id, tipo: tipos[lista.id],
          });
        }
        pt = rt.nextPageToken;
      } while (pt);
    }
    pagina = r.nextPageToken;
  } while (pagina);
  if (novas.length) {
    a.getRange(a.getLastRow() + 1, 1, novas.length, 3).setValues(novas);
    listaSuspensa(a, 2, TIPOS_LISTA);
  }
  return saida;
}

/** O dia de trabalho começa às 5h: à 1h de 09/11 ainda é 08/11. */
function inicioDoDia() {
  const d = new Date(Date.now() - 5 * 3600e3);
  const tz = Session.getScriptTimeZone();
  return new Date(Utilities.formatDate(d, tz, "yyyy-MM-dd'T'00:00:00XXX"));
}

/** Os eventos de hoje até daqui a 7 dias, das agendas marcadas em "Mostrar". */
function lerAgenda() {
  atualizarAgendas(false);
  migrarLembrancas();
  const tz = Session.getScriptTimeZone();
  const ini = inicioDoDia();
  const fim = new Date(ini.getTime() + DIAS_DE_AGENDA * 864e5);
  const saida = [];
  for (const l of linhas(aba('Agendas', CAB_AGENDAS))) {
    if (l[1] !== true || !l[2]) continue;
    // sem tipo na planilha (ou um que não existe), vale o chute pelo nome
    const tipo = TIPOS_AGENDA.indexOf(String(l[3])) >= 0 ? String(l[3]) : tipoDaAgenda(String(l[0]));
    const cal = CalendarApp.getCalendarById(String(l[2]));
    if (!cal) continue;
    for (const ev of cal.getEvents(ini, fim)) {
      if (saida.length >= MAX_EVENTOS) break;
      const inicio = ev.getStartTime() < ini ? ini : ev.getStartTime(); // evento de vários dias que começou antes
      const data = Utilities.formatDate(inicio, tz, 'yyyy-MM-dd');
      const diaTodo = ev.isAllDayEvent();
      saida.push({
        // o id do evento repete em todas as vezes de um evento que se repete: o começo de cada vez entra junto
        // (o começo de verdade, não o dia de hoje: uma viagem de 4 dias marcada uma vez fica marcada nos 4)
        id: 'a-' + resumoCurto(ev.getId() + '|' + ev.getStartTime().getTime()), origem: 'agenda', projeto: cal.getName(), emoji: '📅', tipo,
        grupo: '', quem: '', situacao: 'sem', texto: ev.getTitle() || '(sem título)', falta: '', proximo: '',
        comecou: '', prazo: data, minutos: 0,
        hora: diaTodo ? '' : Utilities.formatDate(ev.getStartTime(), tz, 'HH:mm'),
        ate: diaTodo ? '' : Utilities.formatDate(ev.getEndTime(), tz, 'HH:mm'),
      });
    }
  }
  return saida;
}

function resumoCurto(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)
    .slice(0, 6).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

/**
 * Põe na aba Agendas as agendas da conta que ainda não estão lá. Começam marcadas as que são minhas e estão
 * visíveis; feriados, aniversários e as assinadas começam desmarcadas. Fora do autorizar(), olha no máximo uma vez
 * por hora (a lista de agendas quase não muda e a chamada é lenta).
 */
function atualizarAgendas(sempre) {
  const cache = CacheService.getScriptCache();
  if (!sempre && cache.get('agendasVistas')) return 0;
  const a = aba('Agendas', CAB_AGENDAS);
  const existentes = linhas(a);
  // agendas da versão anterior, sem tipo: ganham o chute pelo nome
  existentes.forEach((l, i) => { if (!l[3]) a.getRange(i + 2, 4).setValue(tipoDaAgenda(String(l[0]))); });
  if (existentes.length && !existentes.every(l => l[3])) listaSuspensa(a, 4, TIPOS_AGENDA);
  const ja = new Set(existentes.map(l => String(l[2])));
  const novas = CalendarApp.getAllCalendars()
    .filter(c => !ja.has(c.getId()))
    // a 🏆 Feitos é o que eu já fiz: nunca volta pra aba Tarefas como coisa a fazer
    .map(c => c.getName() === NOME_FEITOS
      ? [seguro(c.getName()), false, c.getId(), 'aviso']
      : [seguro(c.getName()), c.isOwnedByMe() && !c.isHidden(), c.getId(), tipoDaAgenda(c.getName())]);
  if (novas.length) a.getRange(a.getLastRow() + 1, 1, novas.length, 4).setValues(novas);
  if (a.getLastRow() > 1) {
    a.getRange(2, 2, a.getLastRow() - 1, 1).insertCheckboxes();
    listaSuspensa(a, 4, TIPOS_AGENDA);
  }
  cache.put('agendasVistas', '1', 3600);
  return novas.length;
}

/**
 * Uma vez só: o chute de antes de 08/11 não conhecia "lembrança" e gravou "tarefa" nas agendas com 💘. Elas passam
 * pra lembrança; depois disso, o que estiver escrito na planilha manda.
 */
function migrarLembrancas() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('lembrancaMigrada')) return;
  const a = aba('Agendas', CAB_AGENDAS);
  linhas(a).forEach((l, i) => {
    if (String(l[3]) === 'tarefa' && tipoDaAgenda(String(l[0])) === 'lembrança') a.getRange(i + 2, 4).setValue('lembrança');
  });
  listaSuspensa(a, 4, TIPOS_AGENDA);
  props.setProperty('lembrancaMigrada', '1');
}

/** id → a última marcação dos últimos dias: { feita, quando, estado }. */
function marcasRecentes() {
  const saida = {};
  for (const l of linhas(aba('Marcações', CAB_MARCACOES))) {
    const quando = l[0] instanceof Date ? l[0] : new Date(l[0]);
    const dias = l[3] === 'agenda' ? DIAS_DE_MARCACOES_AGENDA : DIAS_DE_MARCACOES;
    if (quando.getTime() < Date.now() - dias * 864e5) continue;
    saida[String(l[2])] = { feita: l[4] === true, quando: quando.toISOString(), estado: String(l[6]) };
  }
  return saida;
}

/* ---------- marcar (a página do celular) ---------- */

function marcar(p) {
  if (typeof p.id !== 'string' || !/^[\w-]{3,120}$/.test(p.id) || typeof p.feita !== 'boolean') {
    return { erro: 'marcação inválida' };
  }
  const origem = p.id.startsWith('g-') ? 'google' : p.id.startsWith('a-') ? 'agenda' : 'arquivo';
  let estado = '';
  if (origem === 'google') {
    if (!p.lista || !p.tarefa) return { erro: 'falta a lista da tarefa do Google Tasks' };
    Tasks.Tasks.patch(p.feita ? { status: 'completed' } : { status: 'needsAction', completed: null }, p.lista, p.tarefa);
    estado = p.feita ? 'concluída no Google Tasks' : 'reaberta no Google Tasks';
  } else if (origem === 'agenda') {
    estado = 'só aqui (evento da Agenda)';
  }
  const marca = Utilities.getUuid();
  const quando = new Date();
  const m = aba('Marcações', CAB_MARCACOES);
  m.appendRow([quando, marca, p.id, origem, p.feita, seguro(String(p.texto || '').slice(0, 200)), estado]);
  m.getRange(m.getLastRow(), 1).setNumberFormat(FORMATO_DATA_HORA);
  return { ok: true, marca, estado, quando: quando.toISOString() };
}

/* ---------- o PC ---------- */

/**
 * As marcações de arquivo que ainda não entraram. Se a mesma tarefa foi marcada mais de uma vez (marquei e
 * desmarquei), só a última vale; as de antes ficam anotadas como trocadas.
 */
function pendentes() {
  const a = aba('Marcações', CAB_MARCACOES);
  const ls = linhas(a);
  const ultima = {};
  ls.forEach((l, i) => {
    if (l[3] === 'arquivo' && l[6] === '') {
      if (ultima[l[2]] !== undefined) a.getRange(ultima[l[2]] + 2, 7).setValue('trocada por uma mais nova');
      ultima[l[2]] = i;
    }
  });
  return {
    marcas: Object.keys(ultima).map(id => {
      const l = ls[ultima[id]];
      return { marca: String(l[1]), id: String(l[2]), feita: l[4] === true, quando: new Date(l[0]).toISOString() };
    }),
  };
}

function enviar(p) {
  if (!Array.isArray(p.tarefas) || p.tarefas.length > 3000) return { erro: 'lista de tarefas inválida' };
  const a = aba('Tarefas', COLUNAS);
  const tz = Session.getScriptTimeZone();
  const valores = p.tarefas.map(t => COLUNAS.map(c =>
    c === 'minutos' ? Number(t[c]) || 0 : COLUNAS_DE_DATA.indexOf(c) >= 0 ? paraData(t[c]) : seguro(t[c])));
  if (a.getLastRow() > 1) a.getRange(2, 1, a.getLastRow() - 1, a.getMaxColumns()).clearContent();
  if (valores.length) {
    const r = a.getRange(2, 1, valores.length, COLUNAS.length);
    r.setNumberFormat('@'); // códigos e textos ficam como vieram (um "1-2" não vira data nem conta)
    COLUNAS_DE_DATA.forEach(c => a.getRange(2, COLUNAS.indexOf(c) + 1, valores.length, 1).setNumberFormat(FORMATO_DATA));
    r.setValues(valores);
  }

  // o que o PC fez com as marcações
  const feitoEm = 'no arquivo em ' + Utilities.formatDate(new Date(), tz, 'dd/MM HH:mm');
  const resultado = {};
  (p.aplicadas || []).forEach(m => { resultado[m] = feitoEm; });
  (p.perdidas || []).forEach(x => { resultado[x.marca] = 'não entrou: ' + x.motivo; });
  const m = aba('Marcações', CAB_MARCACOES);
  linhas(m).forEach((l, i) => {
    if (resultado[l[1]] !== undefined) m.getRange(i + 2, 7).setValue(resultado[l[1]]);
  });

  const e = aba('Envios', CAB_ENVIOS);
  e.appendRow([new Date(), valores.length, (p.aplicadas || []).length, (p.perdidas || []).length]);
  if (e.getLastRow() > 501) e.deleteRows(2, e.getLastRow() - 501);
  // a cada envio (10 min), as duas colunas "Quando" inteiras: pega as linhas antigas e as que a Envios ganhou ou perdeu
  formatarQuando(e);
  formatarQuando(m);
  PropertiesService.getScriptProperties().setProperty('ultimoEnvio', String(p.geradoEm || new Date().toISOString()));
  // os níveis são poucos (5) e pequenos: cabem numa propriedade do script, sem aba nova
  if (Array.isArray(p.niveis) && p.niveis.length <= 20) {
    const niveis = p.niveis.map(x => ({ n: seguro(x.n), emoji: seguro(x.emoji), titulo: seguro(x.titulo), sub: seguro(x.sub) }));
    PropertiesService.getScriptProperties().setProperty('niveis', JSON.stringify(niveis));
  }
  return { ok: true, tarefas: valores.length };
}

/* ---------- grandes feitos (o PC, desde 03/12) ---------- */

/** A agenda 🏆 Feitos: guardada nas propriedades do script; se não existe (ou foi apagada), é criada. */
function agendaDosFeitos() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('agendaFeitos');
  let cal = id ? CalendarApp.getCalendarById(id) : null;
  if (!cal) cal = CalendarApp.getCalendarsByName(NOME_FEITOS)[0] || null;
  if (!cal) cal = CalendarApp.createCalendar(NOME_FEITOS, { color: CalendarApp.Color.YELLOW, summary: 'O que eu terminei, no horário em que trabalhei, com a nota no nome (task-tracker, feitos.cjs).' });
  props.setProperty('agendaFeitos', cal.getId());
  return cal;
}

/**
 * Põe os feitos na Agenda. Cada evento vem com { chave, titulo, inicio, fim, diaTodo, descricao }: inicio e fim em ISO
 * (ou 'aaaa-mm-dd' quando é de dia inteiro). A chave fica numa etiqueta do evento ("feito"): se já existe um evento
 * com ela perto daquela data, ele é atualizado em vez de criar outro (o PC pode mandar de novo sem duplicar).
 */
function feitos(p) {
  if (!Array.isArray(p.eventos) || p.eventos.length > MAX_FEITOS) return { erro: 'lista de feitos inválida' };
  const cal = agendaDosFeitos();
  const tz = Session.getScriptTimeZone();
  let criados = 0, atualizados = 0;
  for (const e of p.eventos) {
    const chave = String(e.chave || '').slice(0, 64);
    if (!chave) continue;
    const titulo = String(e.titulo || 'Feito').slice(0, 250);
    const descricao = String(e.descricao || '').slice(0, 8000);
    const inicio = e.diaTodo ? new Date(String(e.inicio).slice(0, 10) + 'T12:00:00') : new Date(e.inicio);
    const fim = e.diaTodo ? inicio : new Date(e.fim);
    if (isNaN(inicio) || isNaN(fim)) continue;
    const perto = cal.getEvents(new Date(inicio.getTime() - 3 * 864e5), new Date(fim.getTime() + 3 * 864e5));
    const ev = perto.filter(x => x.getTag('feito') === chave)[0];
    if (ev) {
      ev.setTitle(titulo);
      ev.setDescription(descricao);
      if (e.diaTodo) ev.setAllDayDate(inicio); else ev.setTime(inicio, fim);
      atualizados++;
    } else {
      const novo = e.diaTodo
        ? cal.createAllDayEvent(titulo, inicio, { description: descricao })
        : cal.createEvent(titulo, inicio, fim, { description: descricao });
      novo.setTag('feito', chave);
      criados++;
    }
  }
  Logger.log(`Feitos: ${criados} novo(s), ${atualizados} atualizado(s) em ${Utilities.formatDate(new Date(), tz, 'dd/MM HH:mm')}.`);
  return { ok: true, criados: criados, atualizados: atualizados };
}
