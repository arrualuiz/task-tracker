'use strict';
/**
 * Manda e-mail pelo Gmail (SMTP com SSL e senha de app), sem biblioteca de fora.
 *
 * O endereço e a senha de app ficam em ~/.config/task-tracker/gmail.toml (fora do git, só o meu usuário lê):
 *   usuario = "eu@gmail.com"
 *   senha = "abcdefghijklmnop"
 *   para = "eu@gmail.com"      (opcional; sem ele vai pro próprio usuario)
 * Sem esse arquivo, vale o do financeiro (dados/_segredos/gmail.toml, o mesmo formato): uma senha de app serve pros dois.
 * `node local/tarefas/avisos.cjs --configurar-email` cria o arquivo e manda um e-mail de teste.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');

const SEGREDOS = [
  path.join(os.homedir(), '.config', 'task-tracker', 'gmail.toml'),
  path.join(os.homedir(), 'dev', 'projetos', 'financeiro', 'dados', '_segredos', 'gmail.toml'),
];

/** Lê o "chave = valor" do .toml (só o que o arquivo usa: texto entre aspas). */
function lerToml(texto) {
  const dados = {};
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^\s*(\w+)\s*=\s*(".*")\s*$/);
    if (m) dados[m[1]] = JSON.parse(m[2]);
  }
  return dados;
}

/** { usuario, senha, para, arquivo } do primeiro arquivo que existir, ou null. */
function lerSegredo(caminhos = SEGREDOS) {
  for (const arq of caminhos) {
    if (!fs.existsSync(arq)) continue;
    const d = lerToml(fs.readFileSync(arq, 'utf8'));
    if (!d.usuario || !d.senha) throw new Error(`${arq} precisa de usuario e senha`);
    return { usuario: d.usuario, senha: d.senha.replace(/\s/g, ''), para: d.para || d.usuario, arquivo: arq };
  }
  return null;
}

function gravarSegredo(arq, { usuario, senha, para }) {
  fs.mkdirSync(path.dirname(arq), { recursive: true, mode: 0o700 });
  const linhas = [`usuario = ${JSON.stringify(usuario)}`, `senha = ${JSON.stringify(senha.replace(/\s/g, ''))}`];
  if (para && para !== usuario) linhas.push(`para = ${JSON.stringify(para)}`);
  fs.writeFileSync(arq, linhas.join('\n') + '\n', { mode: 0o600 });
  fs.chmodSync(arq, 0o600);
}

const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const quebrar = s => s.replace(/.{1,76}/g, '$&\r\n');

/** A mensagem inteira (cabeçalho + texto e HTML), pronta pro DATA. */
function montar({ de, para, assunto, texto, html }) {
  const fronteira = 'tarefas-' + Date.now().toString(36);
  return [
    `From: Tarefas <${de}>`,
    `To: ${para}`,
    `Subject: =?UTF-8?B?${b64(assunto)}?=`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${fronteira}"`,
    '',
    `--${fronteira}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    quebrar(b64(texto)),
    `--${fronteira}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    quebrar(b64(html || texto)),
    `--${fronteira}--`,
    '',
  ].join('\r\n');
}

/** Manda um e-mail. Erro (senha errada, sem internet) sobe pra quem chamou. */
function enviar(cfg, { assunto, texto, html }) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect(465, 'smtp.gmail.com', { servername: 'smtp.gmail.com' });
    sock.setTimeout(30000, () => { sock.destroy(); reject(new Error('o Gmail não respondeu em 30 s')); });
    let buf = '';
    let espera = null;
    sock.on('data', d => {
      buf += d.toString('utf8');
      // a resposta termina na linha "250 ..." (as do meio são "250-...")
      const m = buf.match(/(?:^|\r\n)(\d{3}) [^\r\n]*\r\n$/);
      if (m && espera) { const f = espera; espera = null; const r = buf; buf = ''; f(+m[1], r); }
    });
    sock.on('error', reject);
    const passo = (cmd, ok) => new Promise((res, rej) => {
      espera = (codigo, resposta) => (ok.includes(codigo) ? res() : rej(new Error(`o Gmail recusou (${resposta.trim().split('\r\n').pop()})`)));
      if (cmd != null) sock.write(cmd + '\r\n');
    });
    (async () => {
      await passo(null, [220]);
      await passo('EHLO tarefas', [250]);
      await passo('AUTH PLAIN ' + b64(`\0${cfg.usuario}\0${cfg.senha}`), [235]);
      await passo(`MAIL FROM:<${cfg.usuario}>`, [250]);
      await passo(`RCPT TO:<${cfg.para}>`, [250, 251]);
      await passo('DATA', [354]);
      await passo(montar({ de: cfg.usuario, para: cfg.para, assunto, texto, html }) + '\r\n.', [250]);
      sock.end('QUIT\r\n');
      resolve();
    })().catch(e => { sock.destroy(); reject(e); });
  });
}

module.exports = { lerSegredo, gravarSegredo, enviar, montar, lerToml, SEGREDOS };
