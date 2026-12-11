'use strict';
/**
 * De que projeto é cada tarefa e que pasta eu abro no VS Code pra começar (pedido de 11/12). As regras ficam no
 * rascunhos-e-anotacoes/pastas.json (fora deste repositório, que é público, porque citam as minhas tarefas):
 * { projeto, trecho, nome, pasta }, e vale a primeira que bater. Sem regra, o nome é o da seção da lista e não tem pasta.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ARQUIVO = path.join(os.homedir(), 'dev', 'projetos', 'rascunhos-e-anotacoes', 'pastas.json');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function lerRegras(arq = ARQUIVO) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')).regras || []; } catch (e) {
    if (e.code !== 'ENOENT') console.log(`… pastas.json: ${e.message}`);
    return [];
  }
}

/** { nome, pasta } da tarefa. O trecho olha só o texto (sem Markdown): o "Falta:" costuma citar outros projetos. */
function etiquetaDe(t, regras) {
  const projeto = norm(t.projeto), texto = norm(t.texto.replace(/[*`~]/g, ''));
  const r = regras.find(x => (!x.projeto || projeto.includes(x.projeto)) && (!x.trecho || new RegExp(x.trecho, 'u').test(texto)));
  return r ? { nome: r.nome, pasta: r.pasta || '' } : { nome: t.projeto.replace(/\s*[(:].*$/, ''), pasta: '' };
}

/** "vagas · 📂 vagasLinkedin"; "financeiro 📂" quando a pasta tem o mesmo nome; só "peças do pc" quando não tem pasta. */
function textoDaEtiqueta(e) {
  if (!e) return '';
  const base = e.pasta ? path.basename(e.pasta) : '';
  return !base ? e.nome : norm(base) === norm(e.nome) ? `${e.nome} 📂` : `${e.nome} · 📂 ${base}`;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A etiqueta no HTML do e-mail ('' se a tarefa não tem), já com o espaço depois. */
function etiquetaHtml(t) {
  const s = textoDaEtiqueta(t._etiqueta);
  return s ? `<span style="background:#e4edf7;color:#17406b;border-radius:3px;padding:1px 5px;font-size:12px;font-weight:bold">[${esc(s)}]</span> ` : '';
}

module.exports = { lerRegras, etiquetaDe, textoDaEtiqueta, etiquetaHtml };
