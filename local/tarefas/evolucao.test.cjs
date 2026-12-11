'use strict';
// Testes do bloco de evolução do resumo das 7h, com tarefas inventadas (nada é lido do PC nem do git).
const test = require('node:test');
const assert = require('node:assert/strict');
const ev = require('./evolucao.cjs');
const { montarResumo } = require('./avisos.cjs');

const HOJE = new Date(2026, 11, 11); // 11/12/2026
const fontes = { lista: 'lista.md', tabelas: [] };
const contarParadas = () => ({ paradas: 1, vencidas: 2 });
// uma lista que tem 3 abertas até 09/12 e, em 10/12, uma fecha e entram duas
const ler = (arq, limite) => (limite < new Date(2026, 11, 10, 6)
  ? '## 🧪 1. Teste\n- [ ] 🙋 a\n- [ ] 🙋 b\n- [ ] 🙋 c\n'
  : '## 🧪 1. Teste\n- [x] 🙋 a ✅ 10/12\n- [ ] 🙋 b\n- [ ] 🙋 c\n- [ ] 🙋 d\n- [ ] 🙋 e\n');
const feita = { situacao: 'feita', emoji: '🧪', projeto: 'Teste', _status: 'andando', _bruta: '- [x] a ✅ 10/12' };
const diario = { '2026-12-08': { ativo_min: 90, perguntas: 4, commits: { x: 2, y: 1 } }, '2026-12-09': { ativo_min: 30, perguntas: 1, commits: {} } };
const medir = () => ev.medir(fontes, [feita], HOJE, { contarParadas, ler, diario });

test('medir: 14 dias até ontem, com o saldo que fecha a conta', () => {
  const dias = medir();
  assert.equal(dias.length, 14);
  assert.equal(dias[0].dia, '2026-11-27');
  const { dia, abertas, fechou, entrou, antes } = dias[13];
  assert.deepEqual({ dia, abertas, fechou, entrou, antes }, { dia: '2026-12-10', abertas: 4, fechou: 1, entrou: 2, antes: 3 });
  assert.equal(dias[12].entrou, 0);
});

test('o diário: dia sem registro é zero, dia depois do último fechamento é "–"', () => {
  const dias = medir();
  assert.equal(dias.find(d => d.dia === '2026-12-08').commits, 3);
  assert.equal(dias.find(d => d.dia === '2026-12-05').minutos, 0);
  assert.equal(dias[13].minutos, null);
});

test('o dia lido do git vai até as 5h do dia seguinte', () => {
  let visto;
  ev.tarefasDoDia(fontes, new Date(2026, 11, 10), (arq, limite) => { visto = limite; return ''; });
  assert.deepEqual(visto, new Date(2026, 11, 11, 5));
});

test('a semana × a anterior: verde quando melhora, vermelho quando piora', () => {
  const l = Object.fromEntries(ev.comparar(medir()).map(x => [x.nome, x]));
  assert.deepEqual([l.Fechei.agora, l.Fechei.antes, l.Fechei.dif, l.Fechei.cor], ['1', '0', '+1', '#1b7f3b']);
  assert.deepEqual([l['Abertas no fim'].dif, l['Abertas no fim'].cor], ['+1', '#b00020']);
  assert.equal(l['Tempo ativo'].agora, '2h00');
});

test('projetos: o que andou e o que está andando sem fechar nada', () => {
  const velha = { ...feita, projeto: 'Velho', _bruta: '- [x] z ✅ 01/11' };
  const p = ev.projetosDaSemana([feita, velha, { ...velha, projeto: 'Pausado', _status: 'pausado' }], HOJE);
  assert.deepEqual(p.andaram.map(x => [x.nome, x.n]), [['🧪 Teste', 1]]);
  assert.deepEqual(p.parados.map(x => [x.nome, x.ultima]), [['🧪 Velho', '2026-11-01']]);
});

test('o bloco entra no resumo, antes das listas; sem história, o resumo sai como antes', () => {
  const bloco = ev.montarEvolucao(medir(), ev.projetosDaSemana([feita], HOJE));
  assert.match(bloco.frase, /fechei 1 e entraram 2: a lista cresceu 1 \(3 → 4 abertas\)/);
  const tarefas = [{ id: '1', situacao: 'comecada', quem: '🙋', emoji: '🧪', projeto: 'Teste', texto: 'b', falta: '', prazo: '', _bruta: '▶️ 10/12' }];
  const agora = new Date(2026, 11, 11, 8);
  const r = montarResumo(tarefas, { historico: [] }, agora, [], bloco);
  assert.ok(r.texto.indexOf('📈 Evolução') < r.texto.indexOf('🟢 Estou cuidando'));
  assert.ok(r.html.indexOf('📈 Evolução') < r.html.indexOf('🟢 Estou cuidando'));
  assert.doesNotMatch(montarResumo(tarefas, { historico: [] }, agora).texto, /Evolução/);
  assert.equal(ev.montarEvolucao(medir().slice(1), { andaram: [], parados: [] }), null);
});
