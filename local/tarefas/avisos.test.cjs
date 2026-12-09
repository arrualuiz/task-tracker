'use strict';
// Testes dos avisos por e-mail, com tarefas inventadas (nada é lido do PC nem mandado).
const test = require('node:test');
const assert = require('node:assert/strict');
const { ultimaMexida, prazoDe, ritmo, detectar, acharTarefa, montarResumo, emailDeFechadas } = require('./avisos.cjs');
const { lerToml, montar } = require('./correio.cjs');

const HOJE = new Date(2026, 10, 21); // 21/11/2026

test('a última mexida é o maior dia entre ▶️, ✅ e o ⏱️', () => {
  assert.equal(ultimaMexida('- [ ] 🙋 Coisa ⏱️ 4min [abcd1234@12/11, ef567890@19/11] ▶️ 10/11', HOJE), '2026-11-19');
  assert.equal(ultimaMexida('- [ ] 🙋 Coisa ▶️ 02/11', HOJE), '2026-11-02');
  assert.equal(ultimaMexida('- [ ] 🙋 Coisa sem data', HOJE), '');
});

test('prazo: o do começo, o "até" e o "prazo" no meio do texto', () => {
  assert.equal(prazoDe({ prazo: '2026-11-23', texto: '', falta: '' }, HOJE), '2026-11-23');
  assert.equal(prazoDe({ prazo: '', texto: 'Barbara (ela paga até 05/12)', falta: '' }, HOJE), '2026-12-05');
  assert.equal(prazoDe({ prazo: '', texto: 'AS2: prazo seg 23/11 23h59', falta: '' }, HOJE), '2026-11-23');
  assert.equal(prazoDe({ prazo: '', texto: 'sem prazo, desde 20/10', falta: '' }, HOJE), '');
});

test('ritmo: até 5 dias cuidando, até 14 largada, depois esquecida', () => {
  assert.deepEqual([0, 5, 6, 14, 15].map(ritmo), ['cuidando', 'cuidando', 'largada', 'largada', 'esquecida']);
});

test('detectar: só o que virou feita (ou nasceu feita hoje); a primeira volta não avisa', () => {
  const t = (id, situacao, bruta = '') => ({ id, situacao, projeto: 'P', emoji: '🧪', texto: id, quem: '🙋', _bruta: bruta });
  const tarefas = [t('a', 'feita', '- [x] a ✅ 21/11'), t('b', 'feita', '- [x] b ✅ 10/11'), t('c', 'comecada'), t('d', 'feita', '- [x] d ✅ 21/11')];
  assert.deepEqual(detectar(null, tarefas, HOJE), []);
  const novas = detectar({ a: 'comecada', b: 'feita', c: 'comecada' }, tarefas, HOJE, new Map([['a', 'o PR foi mesclado']]));
  assert.deepEqual(novas.map(n => [n.id, n.sozinha]), [['a', 'o PR foi mesclado'], ['d', '']]);
});

test('a conferência acha uma tarefa aberta só, pelo id ou pelo trecho', () => {
  const tarefas = [
    { id: 'x1', situacao: 'comecada', texto: 'Pôr o site no ar na Vercel', falta: '' },
    { id: 'x2', situacao: 'feita', texto: 'Pôr o site no ar na Vercel (velha)', falta: '' },
    { id: 'x3', situacao: 'sem', texto: 'Outra coisa', falta: 'site no ar' },
  ];
  assert.equal(acharTarefa({ trecho: 'por o SITE no ar na vercel' }, tarefas).id, 'x1');
  assert.equal(acharTarefa({ trecho: 'site no ar' }, tarefas), null); // duas abertas: não fecha no chute
  assert.equal(acharTarefa({ id: 'x2' }, tarefas), null); // já feita
});

test('o resumo separa prazo, cuidando, largada e esquecida', () => {
  const agora = new Date(2026, 10, 21, 8);
  const tarefas = [
    { id: '1', situacao: 'comecada', quem: '🙋', emoji: '⚡', projeto: 'R', texto: '**Até 23/11, prova.**', falta: '', prazo: '2026-11-23', _bruta: '▶️ 20/11' },
    { id: '2', situacao: 'comecada', quem: '🙋', emoji: '🐧', projeto: 'L', texto: 'Limpar o PC', falta: 'desligar', prazo: '', _bruta: '▶️ 10/11' },
    { id: '3', situacao: 'comecada', quem: '🤖', emoji: '🐧', projeto: 'L', texto: 'Velha', falta: '', prazo: '', _bruta: '▶️ 01/11' },
  ];
  const r = montarResumo(tarefas, { historico: [] }, agora);
  assert.match(r.assunto, /21\/11: 1 com prazo, 1 cuidando, 2 paradas/);
  assert.match(r.texto, /23\/11 \(em 2 dias\)/);
  assert.match(r.texto, /Largado[^\n]*\(1\)\n- 🐧 🙋 Limpar o PC → Falta: desligar/);
});

test('e-mail de fechadas: um só com assunto da tarefa, vários com a conta', () => {
  const f = { projeto: '🧪 P', texto: 'Fazer a coisa', sozinha: '' };
  assert.equal(emailDeFechadas([f]).assunto, '✅ Fechou: Fazer a coisa');
  assert.equal(emailDeFechadas([f, f, f, f]).assunto, '✅ 4 tarefas fecharam');
  assert.match(emailDeFechadas([{ ...f, sozinha: 'o site responde' }]).assunto, /^🔎/);
});

test('o e-mail de fechadas traz a % do projeto e de tudo', () => {
  const f = { projeto: '🌦️ Tempo', texto: 'Fazer a coisa', sozinha: '' };
  const tarefas = [
    { emoji: '🌦️', projeto: 'Tempo', situacao: 'feita' },
    { emoji: '🌦️', projeto: 'Tempo', situacao: 'feita' },
    { emoji: '🌦️', projeto: 'Tempo', situacao: 'feita' },
    { emoji: '🌦️', projeto: 'Tempo', situacao: 'aberta' },
    { emoji: '💰', projeto: 'Financeiro', situacao: 'aberta' },
  ];
  const { texto, html } = emailDeFechadas([f], tarefas);
  assert.match(texto, /📊 Como ficou/);
  assert.match(texto, /75% · 🌦️ Tempo \(3 de 4\)/);
  assert.match(texto, /60% · 📋 Tudo \(3 de 5\)/);
  assert.match(html, /<b>75%<\/b>/);
  assert.doesNotMatch(emailDeFechadas([f]).texto, /Como ficou/);
});

test('o segredo em .toml e a mensagem com assunto em UTF-8', () => {
  assert.deepEqual(lerToml('usuario = "a@b.c"\nsenha = "abcd efgh"\n# nada\n'), { usuario: 'a@b.c', senha: 'abcd efgh' });
  const msg = montar({ de: 'a@b.c', para: 'a@b.c', assunto: '✅ Fechou', texto: 'oi', html: '<p>oi</p>' });
  assert.match(msg, /Subject: =\?UTF-8\?B\?/);
  assert.match(msg, /multipart\/alternative/);
});
