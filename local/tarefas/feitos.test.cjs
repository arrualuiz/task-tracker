'use strict';
// Testes dos grandes feitos na Agenda, com conversas e tarefas inventadas (nada real é lido nem mandado).
const test = require('node:test');
const assert = require('node:assert/strict');
const { refsDe, fimDe, blocos, nota, eventosDoFeito, feitosGrandes, porNaFila, revisar } = require('./feitos.cjs');

const HOJE = new Date(2026, 11, 3); // 03/12/2026
const h = (dia, hora, min) => new Date(2026, 11, dia, hora, min);
const semCommits = () => [];

test('refs do ⏱️: a conversa e o dia de trabalho', () => {
  assert.deepEqual(refsDe('- [x] Coisa ⏱️ 35min [e9b18e7a@15/11, 0c8b0d5f] ✅ 16/11', HOJE),
    [{ conversa: 'e9b18e7a', dia: '2026-11-15' }, { conversa: '0c8b0d5f', dia: '' }]);
  assert.deepEqual(refsDe('- [ ] sem tempo', HOJE), []);
  assert.equal(fimDe('x ▶️ 01/12 ✅ 02/12', HOJE), '2026-12-02');
});

test('blocos: pausa de mais de 30 min corta; mensagem sozinha cai', () => {
  const bs = blocos([h(3, 20, 0), h(3, 20, 10), h(3, 20, 35), h(3, 22, 0), h(3, 23, 0), h(3, 23, 20)]);
  assert.deepEqual(bs.map(b => [b.inicio.getHours(), b.inicio.getMinutes(), b.fim.getHours(), b.fim.getMinutes()]),
    [[20, 0, 20, 35], [23, 0, 23, 20]]);
  // nada chega a 3 min: fica um evento de 5 min pra dar pra ver
  const um = blocos([h(3, 10, 0)]);
  assert.equal((um[0].fim - um[0].inicio) / 60e3, 5);
});

test('nota: 6 por terminar + prazo + constância', () => {
  assert.equal(nota({ comecou: '2026-12-03', terminou: '2026-12-03', prazo: '', diasComTrabalho: 1 }).nota, 10);
  assert.equal(nota({ comecou: '2026-11-20', terminou: '2026-12-03', prazo: '2026-12-01', diasComTrabalho: 2 }).nota, 6.5);
  const n = nota({ comecou: '2026-11-28', terminou: '2026-12-03', prazo: '', diasComTrabalho: 3 });
  assert.equal(n.nota, 9);
  assert.match(n.conta, /trabalhei em 3 de 6 dias/);
});

test('eventos: um por bloco, a nota só no último, o dia antes do ✅ só com bloco de 15 min ou mais', () => {
  const conversas = {
    aaaaaaaa: [h(2, 20, 0), h(2, 20, 5), h(2, 21, 0), h(2, 21, 20)], // 02/12: 5 min (cai) e 20 min (fica)
    bbbbbbbb: [h(3, 14, 0), h(3, 14, 20), h(3, 14, 40), h(3, 15, 0)],
  };
  const evs = eventosDoFeito({
    chave: 't:x', tipo: 'tarefa', titulo: '**Escrever o leitor**', projeto: '🧪 Teste', texto: 'Escrever o leitor',
    comecou: '2026-12-02', terminou: '2026-12-03', prazo: '', refs: [{ conversa: 'aaaaaaaa', dia: '' }, { conversa: 'bbbbbbbb', dia: '2026-12-03' }],
  }, { lerMomentos: c => conversas[c] || [], lerCommits: semCommits });
  assert.equal(evs.length, 2);
  assert.match(evs[0].titulo, /^🔨 Escrever o leitor \(parte 1\/2\)$/);
  assert.equal(new Date(evs[0].inicio).getHours(), 21);
  assert.equal(evs[1].titulo, '✅ 10 · Escrever o leitor');
  assert.equal(new Date(evs[1].inicio).getHours(), 14);
  assert.match(evs[1].descricao, /Nota 10 = /);
  assert.equal(new Set(evs.map(e => e.chave)).size, 2);
});

test('eventos: na volta ao vivo, o bloco para no momento em que vi o ✅', () => {
  const evs = eventosDoFeito({
    chave: 't:y', tipo: 'tarefa', titulo: 'Y', projeto: 'P', texto: 'Y', comecou: '', terminou: '2026-12-03', prazo: '',
    refs: [{ conversa: 'cccccccc', dia: '' }], ate: h(3, 10, 30),
  }, { lerMomentos: () => [h(3, 10, 0), h(3, 10, 20), h(3, 10, 45), h(3, 13, 0), h(3, 13, 30)], lerCommits: semCommits });
  assert.equal(evs.length, 1);
  assert.equal(new Date(evs[0].fim).getMinutes(), 30);
});

test('sem conversa ligada vira evento de dia inteiro', () => {
  const [e] = eventosDoFeito({ chave: 'p:Z', tipo: 'projeto', titulo: 'Z terminou', projeto: 'Z', texto: '3 de 3', comecou: '2026-11-01', terminou: '2026-12-03', prazo: '', refs: [] },
    { lerMomentos: () => [], lerCommits: semCommits });
  assert.equal(e.diaTodo, true);
  assert.equal(e.inicio, '2026-12-03');
  assert.match(e.titulo, /^🏆 /);
});

test('o que é grande: sprint no texto, 25 min ou mais e a sprint inteira que fechou', () => {
  const t = (id, texto, extra = {}) => ({ id, projeto: 'Casamento', emoji: '💍', texto, situacao: 'feita', comecou: '', prazo: '', minutos: 0, grupo: '', falta: '', _bruta: `x ✅ 03/12`, ...extra });
  const tarefas = [
    t('a', 'Fechar a sprint: merge'),
    t('b', 'Tarefa de 25 min', { minutos: 25 }),
    t('c', 'Tarefa de 24 min', { minutos: 24 }),
    t('d', 'Parte 1', { grupo: 'Sprint 4, publicar' }),
    t('e', 'Parte 2', { grupo: 'Sprint 4, publicar' }),
    t('f', 'Parte 1 aberta', { grupo: 'Sprint 5, ajustes', situacao: 'comecada' }),
    t('g', 'Parte 2', { grupo: 'Sprint 5, ajustes' }),
  ];
  const ids = new Set(['a', 'b', 'c', 'e', 'g']);
  const feitos = feitosGrandes(tarefas, ids, HOJE, { lerMomentos: () => [] });
  assert.deepEqual(feitos.map(f => [f.chave, f.tipo]), [['t:a', 'sprint'], ['t:b', 'tarefa'], ['g:Casamento|Sprint 4, publicar', 'sprint']]);
});

test('fila: a mesma chave não repete e o velho sai', () => {
  const agora = new Date(2026, 11, 3, 12);
  const fila = porNaFila([{ chave: 'k1', titulo: 'velho', quando: new Date(2026, 10, 1).toISOString() }, { chave: 'k2', titulo: 'v1', quando: agora.toISOString() }],
    [{ chave: 'k2', titulo: 'v2' }], agora);
  assert.deepEqual(fila.map(e => [e.chave, e.titulo]), [['k2', 'v2']]);
});

test('revisão: a tarefa que passa do tempo depois do ✅ entra uma vez só, e a de mais de 7 dias sai', () => {
  const t = minutos => [{ id: 'a', projeto: 'P', emoji: '', texto: 'A', situacao: 'feita', comecou: '', prazo: '', minutos, grupo: '', falta: '', _bruta: 'x ✅ 03/12' }];
  const op = { lerMomentos: () => [] };
  const fechou = h(3, 10, 0);
  const r1 = revisar({}, t(11), [{ id: 'a' }], [], HOJE, fechou, op);
  assert.equal(r1.feitos.length, 0);
  const r2 = revisar(r1.fechadas, t(36), [], [], HOJE, h(3, 23, 0), op);
  assert.deepEqual(r2.feitos.map(f => [f.chave, +f.ate]), [['t:a', +fechou]]);
  const r3 = revisar(r2.fechadas, t(36), [], [], HOJE, h(3, 23, 10), op);
  assert.equal(r3.feitos.length, 0);
  assert.deepEqual(revisar(r1.fechadas, t(36), [], [], HOJE, h(11, 10, 0), op), { fechadas: {}, feitos: [] });
});
