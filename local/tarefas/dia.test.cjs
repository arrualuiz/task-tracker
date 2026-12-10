'use strict';
// Testes dos e-mails do começo e do fim do dia, com tarefas inventadas (nada é lido do PC nem mandado).
const test = require('node:test');
const assert = require('node:assert/strict');
const dia = require('./dia.cjs');

const HOJE = new Date(2026, 11, 9); // 09/12/2026
const AGORA = new Date(2026, 11, 9, 23, 30);
const t = (id, situacao, extra = {}) => ({ id, situacao, projeto: 'Teste', emoji: '🧪', texto: `tarefa ${id}`, quem: '🤖',
  falta: '', nivel: '', rapida: false, comecou: '', _status: 'andando', _bruta: '', ...extra });

test('a foto guarda as feitas, as abertas e as contas de cada projeto', () => {
  const f = dia.foto([t('a', 'feita'), t('b', 'comecada'), t('c', 'sem', { projeto: 'Outro', emoji: '🅾️' })], AGORA, 'comecei', HOJE);
  assert.deepEqual(f.feitas, ['a']);
  assert.deepEqual(f.abertas, ['b', 'c']);
  assert.deepEqual(f.projetos['🧪 Teste'], { feitas: 1, total: 2, status: 'andando' });
  assert.equal(f.dia, '2026-12-09');
});

test('diferença: o que fechou desde a foto e o que entrou na lista', () => {
  const antes = dia.foto([t('a', 'feita'), t('b', 'comecada'), t('c', 'sem')], AGORA, 'comecei', HOJE);
  const agora = [t('a', 'feita'), t('b', 'feita'), t('c', 'sem'), t('d', 'sem'), t('e', 'feita', { _bruta: '- [x] e ✅ 09/12' })];
  const { fechou, abriu } = dia.diferenca(antes, agora, HOJE);
  assert.deepEqual(fechou.map(x => x.id), ['b', 'e']);
  assert.deepEqual(abriu.map(x => x.id), ['d']);
});

test('sem foto, vale o ✅ e o ▶️ do dia', () => {
  const agora = [t('a', 'feita', { _bruta: '✅ 09/12' }), t('b', 'feita', { _bruta: '✅ 01/12' }),
    t('c', 'comecada', { comecou: '2026-12-09' }), t('d', 'comecada', { comecou: '2026-12-01' })];
  const { fechou, abriu } = dia.diferenca(null, agora, HOJE);
  assert.deepEqual(fechou.map(x => x.id), ['a']);
  assert.deepEqual(abriu.map(x => x.id), ['c']);
});

test('ritmo: quantas fecharam em cada um dos 7 dias antes, a média e o melhor dia', () => {
  const ts = [t('a', 'feita', { _bruta: '✅ 08/12' }), t('b', 'feita', { _bruta: '✅ 08/12' }), t('c', 'feita', { _bruta: '✅ 05/12' }),
    t('d', 'feita', { _bruta: '✅ 09/12' }), t('e', 'feita', { _bruta: '✅ 20/11' })];
  const r = dia.ritmoDosDias(ts, HOJE);
  assert.equal(r.porDia['2026-12-08'], 2);
  assert.equal(r.melhor.dia, '2026-12-08');
  assert.equal(r.media, Math.round(10 * 3 / 7) / 10);
});

test('⏩ rápida: a marca ⚡, ou só minha com um Falta de um passo curto', () => {
  assert.equal(dia.rapida(t('a', 'sem', { rapida: true })), true);
  assert.equal(dia.rapida(t('b', 'comecada', { quem: '🙋', falta: 'mesclar o PR #12' })), true);
  assert.equal(dia.rapida(t('c', 'comecada', { quem: '🙋', falta: 'eu responder a Bia' })), true);
  assert.equal(dia.rapida(t('d', 'comecada', { quem: '🙋🤖', falta: 'mesclar o PR #12' })), false); // não é só minha
  assert.equal(dia.rapida(t('e', 'comecada', { quem: '🙋', falta: 'escrever o capítulo 3 inteiro' })), false);
  assert.equal(dia.rapida(t('f', 'comecada', { quem: '🙋', falta: 'pagar (1) a luz; (2) a água' })), false); // mais de um passo
});

test('principais: as começadas, as só minhas e as rápidas primeiro', () => {
  const ts = [t('a', 'sem'), t('b', 'sem', { quem: '🙋' }), t('c', 'comecada'), t('d', 'comecada', { quem: '🙋', falta: 'mesclar o PR' })];
  assert.deepEqual(dia.principais(ts, 3).map(x => x.id), ['d', 'c', 'b']);
});

test('o diário: o bloco do dia, sem pegar o do dia seguinte', () => {
  const texto = ['## Dia a dia', '', '### 🟢 qui 10/12/2026 · 08:00 às 09:00 · 1h00 ativas', '', '- **Commits:** 1 (x 1)',
    '', '### 🟢 qua 09/12/2026 · 06:31 às 00:44 · 1h30 ativas', '', '- **Perguntas:** 38 em 7 conversas',
    '- **Commits:** 28 (rascunhos 15)', ''].join('\n');
  const d = dia.lerDiario(HOJE, texto);
  assert.equal(d.horario, '06:31 às 00:44 · 1h30 ativas');
  assert.equal(d.perguntas, '38 em 7 conversas');
  assert.equal(d.commits, '28 (rascunhos 15)');
  assert.equal(d.pastas, '');
  assert.equal(dia.lerDiario(new Date(2026, 11, 1), texto), null);
});

test('🌙 Terminei: as métricas, o que andou, negrito no que é só meu e ⏩ no que é de segundos', () => {
  const antes = dia.foto([t('a', 'comecada'), t('b', 'comecada', { quem: '🙋', falta: 'mesclar o PR #3' }), t('c', 'sem')], new Date(2026, 11, 9, 8), 'comecei', HOJE);
  const agora = [t('a', 'feita', { _bruta: '✅ 09/12' }), t('b', 'comecada', { quem: '🙋', falta: 'mesclar o PR #3' }), t('c', 'sem')];
  const e = dia.emailTerminei(agora, antes, AGORA, HOJE, { diario: { horario: '06:31 às 23:00 · 2h00 ativas', perguntas: '10 em 2 conversas', pastas: '', commits: '3 (x 3)' } });
  assert.match(e.assunto, /^🌙 Terminei 09\/12 · \+1 feitas · 1 de 3 \(33%\)$/);
  assert.match(e.texto, /Tarefas: 1 de 3 tarefas feitas \(33%\), 1 terminada\(s\) em 09\/12/);
  assert.match(e.texto, /Andou: 0 → 1 feitas \(\+1\) desde o começo do dia \(09\/12 às 08h00\)/);
  assert.match(e.texto, /Tempo ativo: 2h00 ativas/);
  assert.match(e.texto, /Saldo: terminou 1 e abriu 0: fechou mais do que abriu/);
  assert.match(e.texto, /█{3}░{7} 33% · 🧪 Teste \(1 de 3\) \+1/);
  assert.match(e.html, /⏩ ▶️ <b>🙋 tarefa b<\/b>/);
});

test('🌅 Comecei: o que mudou desde o fechamento e o que é de segundos', () => {
  const antes = dia.foto([t('a', 'comecada'), t('b', 'sem', { quem: '🙋', falta: 'responder a Bia' })], new Date(2026, 11, 8, 23), 'terminei', new Date(2026, 11, 8));
  const agora = [t('a', 'feita', { _bruta: '✅ 09/12' }), t('b', 'sem', { quem: '🙋', falta: 'responder a Bia' })];
  const e = dia.emailComecei(agora, antes, AGORA, HOJE);
  assert.match(e.assunto, /^🌅 Comecei 09\/12 · 1 de 2 feitas \(50%\)$/);
  assert.match(e.texto, /Desde o fechamento \(08\/12 às 23h00\): 0 → 1 feitas \(\+1\)/);
  assert.match(e.texto, /⏩ Dá pra matar em segundos \(1\)/);
});

test('a base: o Terminei compara com o Comecei do dia; sem ele, com a última foto de antes', () => {
  const f = (tipo, d) => ({ tipo, dia: d, quando: `${d}T10:00:00Z`, feitas: [], abertas: [], projetos: {} });
  const estado = { fotos: [f('terminei', '2026-12-08'), f('comecei', '2026-12-09')] };
  assert.equal(dia.base(estado, 'terminei', HOJE).tipo, 'comecei');
  assert.equal(dia.base({ fotos: [f('terminei', '2026-12-08')] }, 'terminei', HOJE).dia, '2026-12-08');
  assert.equal(dia.base(estado, 'comecei', HOJE).tipo, 'comecei');
  assert.equal(dia.jaMandou(estado, 'comecei', HOJE), true);
  assert.equal(dia.jaMandou(estado, 'terminei', HOJE), false);
});
