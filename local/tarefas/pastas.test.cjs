'use strict';
// Testes da etiqueta de projeto e pasta, com regras inventadas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { etiquetaDe, textoDaEtiqueta } = require('./pastas.cjs');
const { montarResumo } = require('./avisos.cjs');

const regras = [
  { projeto: 'rapidas', trecho: '\\bbanco\\b', nome: 'dinheiro', pasta: '~/dev/dinheiro' },
  { projeto: 'carreira', trecho: 'vaga', nome: 'vagas', pasta: '~/dev/monitor-vagas' },
  { projeto: 'carreira', nome: 'carreira', pasta: '' },
];
const de = (projeto, texto) => textoDaEtiqueta(etiquetaDe({ projeto, texto }, regras));

test('vale a primeira regra que bate, pela seção e pelo trecho', () => {
  assert.equal(de('Rápidas', '**Ir ao Banco**'), 'dinheiro 📂');
  assert.equal(de('Carreira', 'Vaga de analista'), 'vagas · 📂 monitor-vagas');
  assert.equal(de('Carreira', 'Outra coisa'), 'carreira');
  assert.equal(de('Cozinha (ideias)', 'Bolo'), 'Cozinha');
});

test('a etiqueta aparece na linha da tarefa do resumo', () => {
  const t = { id: '1', situacao: 'comecada', quem: '🙋', emoji: '💼', projeto: 'Carreira', texto: 'Vaga', falta: '', prazo: '',
    _bruta: '▶️ 20/11', _etiqueta: { nome: 'vagas', pasta: '~/dev/monitor-vagas' } };
  assert.match(montarResumo([t], { historico: [] }, new Date(2026, 10, 21, 8)).texto, /💼 \[vagas · 📂 monitor-vagas\] 🙋 Vaga/);
});
