# Task Tracker — Google Tasks/Calendar + Apps Script + Sheets + Site

## Continuidade do projeto

**Tarefas num lugar só (08/11/2026):** tarefa é tarefa, venha de onde vier. A aba **✅ Tarefas** da página do celular (o mesmo endereço e a mesma senha do financeiro, com o cabeçalho 💰 Financeiro | ✅ Tarefas) junta a lista mestra, a tabela de códigos do financeiro, o Google Tasks e a Agenda, nas visões Hoje, Semana e Tudo, e cada tarefa tem uma caixa pra marcar. Como funciona:

- `apps-script-tarefas/`: a planilha **Tarefas** com o App da Web. Guarda a lista que o PC manda e as marcações do celular, e lê o Google Tasks e a Agenda ao vivo. Na aba **Agendas** eu escolho quais agendas entram e o **Tipo** de cada uma (tarefa, rotina, aviso ou lembrança); na aba **Listas**, o tipo de cada lista do Google Tasks (tarefa ou compra). O tipo decide onde a tarefa aparece no site: aviso e compra ficam fechados, rotina vai pra agenda do dia e lembrança (uma data que eu guardo, como as da agenda 💘) aparece no topo do dia sem caixa de marcar, porque não é tarefa. Subir mudança: `cd apps-script-tarefas && clasp push && clasp redeploy <id do deployment>`.
- `local/tarefas/`: `npm run tarefas` lê os arquivos, passa pra eles o que eu marquei no celular (a lista manda: o PC escreve o `[x] ✅ dd/mm`) e manda as abertas pra planilha. `npm run tarefas:ver` mostra o resumo sem internet. O timer liga com `scripts/instalar-timer-tarefas.sh` (a cada 10 min).
- **Níveis de prioridade (12/11):** a seção "## 🎯 Prioridades por nível" da lista mestra dá os nomes, e cada tarefa entra num nível com `🎯1` a `🎯5` na linha, logo depois de quem faz (na tabela de um projeto, na coluna Situação). A aba mostra na visão **Níveis**; o `npm run tarefas:ver` conta quantas tarefas tem em cada um.
- **Quadro (16/11):** o kanban das áreas lado a lado, uma coluna por área. A área vem da linha `Começou: … · Status: … · Área: 💼 Carreira` logo abaixo do título de cada projeto na lista mestra; a tabela do financeiro pega a da seção "Projeto financeiro". Dentro da coluna ficam os projetos, e cada tarefa tem uma faixa na esquerda: com prazo, fazendo, a fazer ou ideia/decidir. Na frente vem a coluna 🔴 Vence agora (prazo vencido ou nos próximos 3 dias). Projeto com duas áreas fica na primeira e vira atalho na outra. Pra mudar um projeto de coluna, troco a `Área:` dele (ou a ordem, quando tem duas). O `npm run tarefas:ver` conta as tarefas por área.
- **Projetos (02/12):** a visão **Projetos**, depois do Quadro, é o kanban dos projetos com um cartão por projeto (a barra de quanto fechou, "8 de 15 · 53%" e há quantos dias mexi). Tem duas arrumações, e vou testar as duas antes de escolher: **🕒 Recentes** (as colunas são 🔥 hoje e ontem, 🟢 nesta semana, 🟡 esfriando, de 7 a 20 dias, e 🧊 parado; mexer num projeto traz ele pra esquerda, e ele vai pra direita conforme fica parado) e **📈 Etapas** (🌱 menos de 25% feito, 🔨 de 25% a 59%, 🏁 60% ou mais, ✅ feito ou com `Status: terminado`). Os números vêm da foto (`projetos` no `foto.json`, por `resumirProjetos` do `ler.cjs`): "mexi" é o último dia com ▶️, ✅ ou ⏱️ em alguma tarefa do projeto. Por isso o cartão só muda quando a página é publicada (9h, 21h ou `painel publicar`); o ao vivo só acrescenta o que marquei no celular. `npm run tarefas:ver` lista os projetos do mais recente pro mais parado. A barra das visões desliza de lado no iPhone, porque os seis botões não cabem. No mesmo dia consertei a leitura: o "## 📊 21. Curiosidades com dados" ficava de fora, porque o 📊 era tomado pelo Placar.
- **Onde parei (17/11):** tudo de 12/11 e 16/11 está no ar (o Apps Script na versão 6, a página com a busca do financeiro). Falta só eu abrir o Quadro e a visão Níveis no iPhone e dizer se a arrumação serve. Subir o Apps Script pelo navegador: Implantar → Gerenciar implantações → lápis na "Tarefas: lembranças" → Nova versão. Nunca "Nova implantação", porque muda o endereço.
- **Retomada (20/11):** nada mudou no código desde 17/11; o timer roda sem erro (174 tarefas abertas na planilha). A página com a aba já está na Vercel (https://financeiro-la-kohl.vercel.app/#tarefas), então dá pra conferir no iPhone a barra de abas que flutua embaixo, a visão Níveis e o Quadro. Próximo passo: eu abrir as três no celular e dizer o que muda (ou que serve). Continua pendente trocar o `SECRET_TOKEN` antigo, que segue no histórico público.
- **Onde parei (03/12):** os Grandes feitos na Agenda estão no ar (Apps Script versão 7, 90 eventos na 🏆 Feitos, conferidos sem duplicar). A visão Projetos de 02/12 e os feitos foram para o GitHub em 09/12, junto com a % dos projetos no e-mail de tarefa fechada. Próximo passo: decidir se a nota fica mais exigente (23 dos 35 feitos tiraram 10, porque quase tudo fecha no mesmo dia e sem prazo escrito); e abrir no iPhone as visões Projetos, Quadro e Níveis. Continua pendente trocar o `SECRET_TOKEN` antigo.
- **Avisos por e-mail (21/11):** `local/tarefas/avisos.cjs`, no timer `tarefas-avisos` (a cada 10 min, ligado com `scripts/instalar-timer-avisos.sh`). Três coisas: (1) um e-mail quando uma tarefa fecha, seja marcada por mim no celular, numa conversa ou pela conferência, com o "📊 Como ficou" no fim (desde 09/12: a % feita de cada projeto que aparece no e-mail e a de tudo, com barrinha); (2) o resumo do dia na primeira volta depois das 7h, com os prazos dos próximos 7 dias, o que fechou e as começadas separadas em cuidando (mexi em até 5 dias), largadas (6 a 14) e esquecidas (15 ou mais), pelo ▶️ e pelos dias do ⏱️; (3) as **conferências**: no `rascunhos-e-anotacoes/conferencias.json` (fica lá porque cita as minhas tarefas e este repositório é público), cada tarefa tem um comando que só dá certo quando ela está feita (o PR foi mesclado, o site responde na Vercel, o Actions rodou). Quando dá certo, a linha é fechada com `🔎 conferido sozinho: ...` e o ✅ do dia, sem eu marcar. Conferência tem de ser rígida: o primeiro teste do site do futebol passou com o `localhost` do `.env`, então a regra é exigir o endereço de fora. `npm run avisos:ver` mostra o resumo e quais conferências passariam agora, sem mandar nada. O Gmail vai por SMTP com senha de app, em `~/.config/task-tracker/gmail.toml` (fora do git): `node local/tarefas/avisos.cjs --configurar-email` num terminal guarda e manda um e-mail de teste. A mesma senha serve pro aviso de login do financeiro (o arquivo dele é criado junto, se ainda não existe). Sem o Gmail, os avisos ficam na fila por até 2 dias.
- **O começo e o fim do dia por e-mail (09/12):** `local/tarefas/dia.cjs`. O **🌅 Comecei** sai na primeira conversa do Claude Code do dia (o `pendencias.py` do caderno, no começo de cada conversa, roda o `avisos.cjs --comecei` em segundo plano; só uma vez por dia de trabalho, que vai até as 5h, e nunca depois do 🌙 do mesmo dia). O **🌙 Terminei** sai no fechamento (`avisos.cjs --terminei`, depois do `diario.py`); se eu esquecer de fechar, a volta do timer manda o do dia anterior sozinha. Os dois juntam as métricas no formato do placar (tarefas feitas, terminadas no dia e em 7 dias, tempo ativo, perguntas, tempo por pasta, commits e o saldo terminou × abriu, lidos do `DIARIO.md`), o que andou desde o último e-mail (cada e-mail guarda uma foto das tarefas em `~/.config/task-tracker/dia.json`; 315 → 342 é +27), o ritmo × os 7 dias antes, e **todos os projetos** com a barrinha, o +N e as tarefas principais: em **negrito** o que só depende de mim (🙋) e ⏩ no que dá pra matar em segundos (a marca ⚡ na linha, ou só minha com um "Falta:" de um passo curto: mesclar, responder, pagar, confirmar...). O e-mail de tarefa fechada também ganhou o "+N hoje" no "📊 Como ficou". `npm run dia:comecei` e `npm run dia:terminei` mostram o texto sem mandar. A conta é a deste projeto (a lista mestra + a tabela do financeiro), que não é a mesma do `placar.py` do caderno: em 09/12 eram 315 de 544 aqui e 342 de 542 lá.
- **Evolução e etiquetas nos e-mails (11/12):** o resumo das 7h ganhou em cima das listas o **📈 Evolução** (`local/tarefas/evolucao.cjs`): 7 dias × os 7 antes, o dia a dia de 14 dias e os projetos que andaram ou pararam. As abertas de cada dia vêm do git (a lista como estava no último commit antes das 5h do dia seguinte), as fechadas vêm do ✅, e o tempo e os commits do `diario.json`; não guarda estado novo, e se der erro o resumo sai sem o bloco. Cada tarefa do 📋, do 🌅 e do 🌙 ganhou a etiqueta do projeto e da pasta do VS Code (`local/tarefas/pastas.cjs`), como `[vagas · 📂 vagasLinkedin]`; as regras ficam no `rascunhos-e-anotacoes/pastas.json`, fora daqui porque citam as minhas tarefas. `npm run avisos:ver` mostra tudo sem mandar.
- **Grandes feitos na Agenda (03/12):** quando eu termino uma coisa grande, ela vira evento na agenda **🏆 Feitos**, no horário em que eu trabalhei nela, com a nota no nome ("✅ 8,5 · AS2 de FES") e o resumo na descrição (a conta da nota, o tempo, os dias, os commits e as conversas). É grande: sprint no texto, 25 min ou mais de conversa (a tarefa fechada é olhada de novo por 7 dias, porque o ⏱️ certo às vezes só sai depois), a última tarefa de um grupo "**Sprint ...:**" e o projeto que vira `Status: terminado` (este, de dia inteiro). O horário vem do ⏱️: as conversas citadas nele guardam a hora de cada mensagem, e uma pausa de mais de 30 min corta o bloco. Cada bloco é um evento; o último leva a nota, e os dos dias antes do ✅ (só os de 15 min ou mais) levam "🔨 parte i/n". Nota = 6 por terminar + 2 pelo prazo (sem prazo, 2 até 3 dias do ▶️ ao ✅, 1 até 7) + 2 pela constância (metade ou mais dos dias com trabalho = 2). Roda na volta do `avisos.cjs`; `npm run feitos:ver` mostra sem mandar e `npm run feitos:passado` preenche a Agenda pra trás (60 dias). O que não sai fica na fila do PC por 14 dias. **Subir (a ordem importa, porque o manifesto agora pede a Agenda com escrita):** (1) `cd apps-script-tarefas && clasp push --force`; (2) no editor, rodar `autorizar` e aceitar; (3) Implantar → Gerenciar implantações → lápis na "Tarefas: lembranças" → Nova versão. Publicar a versão antes do (2) deixa a aba do celular sem resposta até autorizar.
- `site/aba-tarefas.html`: o desenho da aba. Quem põe ela na página é o `painel/abas.py` do financeiro, a cada publicação.
- A chave e o endereço ficam em `~/.config/task-tracker/tarefas.json` e no `apps-script-tarefas/Segredo.gs`, os dois fora do git (`npm run tarefas -- --configurar` cria a chave).
- Primeira vez: no editor do script, rodar a função `autorizar` e aceitar as permissões (planilha, Agenda só leitura e Google Tasks). Até isso, a aba abre com a foto que o PC mandou junto na página.

**Google Tasks:** a aba http://localhost:3210/tarefas consulta tarefas por conta e lista, com busca e filtros de situação. Ative a Google Tasks API no mesmo projeto e clique em **Autorizar Google Tasks**; o JSON já configurado é reaproveitado. Calendários agora aceita até 200 agendas por consulta.

**Calendários Google:** a aba http://localhost:3210/calendarios tem configuração guiada do projeto OAuth, conexão por conta e consulta dos eventos. Veja o [guia de integração](docs/INTEGRACAO-GOOGLE-CALENDAR.md). A conexão real requer que você configure o cliente Google e autorize cada conta; os acessos desta conversa e do site são independentes.

**Planejamento do dia:** execute `npm start` com Node.js 24+ e abra http://localhost:3210. Escolha sugestões, adicione tarefas, organize por blocos e reserve horários. Clique em **Salvar meu dia** para persistir. A revisão das rotinas continua em http://localhost:3210/revisao. Ambos usam o SQLite local. Veja [execução, fonte de verdade e backups](docs/REVISAO-LOCAL.md) e o [histórico de entregas](CHANGELOG.md). A integração Apps Script descrita abaixo é o quadro anterior e não é necessária para o planejador local.

Veja o [mapa do projeto e plano de evolução](docs/MAPA-DO-PROJETO.md) para o estado real das funcionalidades, limites encontrados e primeira etapa para computador e Chrome no iPhone 11. O app Android em Kotlin fica para a segunda etapa. As orientações de comentários e manutenção estão em [docs/ORIENTACOES.md](docs/ORIENTACOES.md).

Site próprio (Netlify/Vercel) que conclui tasks do Google Tasks, registra o
que foi/não foi feito numa planilha do Google Sheets, e mostra um dashboard
de cumprimento — tudo sem custo.

```
[Site (Netlify/Vercel)] --fetch--> [Apps Script Web App] --> Tasks API
                                                          --> Calendar API
                                                          --> Google Sheets
```

## 1. Crie a planilha

1. Crie uma planilha nova no Google Sheets (nome livre).
2. Copie o **ID da planilha** — é a parte da URL entre `/d/` e `/edit`:
   `https://docs.google.com/spreadsheets/d/ESTE_É_O_ID/edit`
3. Não precisa criar abas nem cabeçalhos: o script cria a aba `Log`
   automaticamente na primeira execução.

## 2. Crie o projeto Apps Script

1. Acesse [script.google.com](https://script.google.com) → **Novo projeto**.
2. Apague o conteúdo padrão de `Code.gs` e cole o conteúdo de
   [`apps-script/Code.gs`](apps-script/Code.gs).
3. No menu **Editor de manifesto do app** (ou nas Configurações do projeto,
   ative "Mostrar arquivo de manifesto appsscript.json"), substitua o
   conteúdo pelo de [`apps-script/appsscript.json`](apps-script/appsscript.json).
4. Ative o serviço avançado **Tasks API**:
   - Menu lateral → **Serviços** → `+` → escolha "Tasks API" → Adicionar.
   (Isso já está declarado no manifesto, mas confirme que aparece na lista.)
5. Em `Code.gs`, preencha as constantes no topo:
   ```js
   const SPREADSHEET_ID = 'cole o ID da planilha aqui';
   const SECRET_TOKEN = 'invente uma string aleatória longa';
   ```
   Dica para gerar um token: qualquer gerador de UUID online, ou rode
   `openssl rand -hex 16` no terminal.

## 3. Publique como Web App

1. No editor, clique em **Implantar → Nova implantação**.
2. Tipo: **App da Web**.
3. "Executar como": **Eu (seu e-mail)**.
4. "Quem pode acessar": **Qualquer pessoa**.
5. Implantar. Na primeira vez, o Google vai pedir para autorizar os escopos
   (Tasks, Calendar, Sheets) — autorize com sua conta.
6. Copie a **URL do app da web** gerada (termina em `/exec`).

> Sempre que editar o código, use **Gerenciar implantações → Editar → Nova
> versão** para que a URL publicada reflita as mudanças.

## 4. Crie o gatilho diário (opcional, mas recomendado)

Isso registra automaticamente como "não feito" tudo que ficou pendente no
fim do dia.

1. No editor do Apps Script, selecione a função `criarTriggerDiario` no
   seletor de funções (topo).
2. Clique em **Executar** uma única vez.
3. Confirme em **Gatilhos** (ícone de relógio na lateral) que o trigger
   `snapshotDiario` foi criado para rodar todo dia às 23h.

## 5. Configure o site

1. Dentro de `site/`, copie `config.example.js` para `config.js`:
   ```bash
   cp site/config.example.js site/config.js
   ```
2. Edite `site/config.js` com a URL do passo 3 e o token do passo 2:
   ```js
   const CONFIG = {
     APPS_SCRIPT_URL: 'https://script.google.com/macros/s/SEU_ID/exec',
     TOKEN: 'o mesmo token que você colocou no Code.gs'
   };
   ```
3. Teste local: abra `site/index.html` direto no navegador (ou rode um
   servidor estático simples, tipo `npx serve site`).

⚠️ **Sobre o token**: como é um site estático, o token fica visível no
JS do navegador (F12 → Sources). Para uso pessoal isso é aceitável — ele só
impede acesso casual/automatizado de terceiros, não é uma segurança forte.
Se quiser mais proteção depois, dá pra colocar uma função serverless na
Vercel/Netlify na frente, que guarda o token como variável de ambiente e
repassa a chamada para o Apps Script.

## 6. Deploy no Netlify ou Vercel

Como é HTML/CSS/JS puro, não tem build step.

**Netlify:**
```bash
npx netlify-cli deploy --dir=site --prod
```
ou simplesmente conecte o repositório Git e configure:
- Base directory: `site`
- Build command: (vazio)
- Publish directory: `site`

**Vercel:**
```bash
npx vercel --cwd site --prod
```
ou conecte o repo e configure "Root Directory" = `site`.

## 7. Git

```bash
cd task-tracker
git init
git add .
git commit -m "Setup inicial: task tracker com Apps Script + site"
git branch -M main
git remote add origin <URL_DO_SEU_REPO>
git push -u origin main
```

O `.gitignore` já exclui `site/config.js` (onde fica seu token real) —
quem clonar o repo usa `config.example.js` como referência.

## Estrutura de dados na planilha (aba `Log`)

| data       | hora     | item              | categoria | status     | origem  |
|------------|----------|-------------------|-----------|------------|---------|
| 2026-09-03 | 14:32:01 | Enviar relatório  | task      | feito      | task    |
| 2026-09-03 | 23:00:00 | Reunião com time  | evento    | não feito  | evento  |

## Próximos passos possíveis

- Adicionar categorias customizadas (ex: saúde, trabalho, estudo) passando
  `categoria` na hora de concluir, ao invés de usar só a origem.
- Streak de dias consecutivos cumprindo 100% das tarefas.
- Notificação (e-mail via `MailApp`) se a taxa de cumprimento cair muito.
- PWA no site pra virar "appzinho" instalável no celular.
