# Histórico do projeto

## 2026-12-17 — Feitos: 25 min e a segunda olhada

- `local/tarefas/feitos.cjs`: tarefa grande agora é a de 25 min ou mais de conversa (era 30).
- Corrigido: o tempo era olhado uma vez só, quando a tarefa fechava, e o ⏱️ certo às vezes só sai depois, com o `diario.py`. Agora a tarefa fechada é olhada de novo a cada volta, por 7 dias, até virar evento (`revisar`; guardado em `fechadas`, no `feitos.json`). Não repete.
- As 5 que tinham ficado de fora desde 05/12 foram pra 🏆 Feitos (10 eventos).
- Um teste novo (63 no total).

## 2026-12-11 — Evolução e etiqueta de projeto nos e-mails

- `local/tarefas/evolucao.cjs` (novo): o 📈 Evolução no resumo das 7h, com a semana × a anterior, o dia a dia de 14 dias e os projetos que andaram. O assunto ganha as fechadas em 7 dias.
- `local/tarefas/pastas.cjs` (novo): cada tarefa dos e-mails 📋, 🌅 e 🌙 mostra o projeto e a pasta pra abrir no VS Code.
- Oito testes novos (62 no total).

## 2026-12-09 — A % dos projetos no e-mail de tarefa fechada

- `local/tarefas/avisos.cjs`: o e-mail "✅ Fechou" / "✅ N tarefas fecharam" ganha no fim o "📊 Como ficou": pra cada projeto que aparece nele e pra tudo, a barrinha, a % e quantas de quantas (ex.: `█████████░ 90% · 🌦️ Quem acerta o tempo (27 de 30)`). A conta é a mesma do site: o Financeiro vai pela tabela de códigos.
- Um teste novo (44 no total).

## 2026-12-03 — Grandes feitos na Agenda

- `local/tarefas/feitos.cjs` (novo): quando fecha uma coisa grande (sprint no texto, 30 min ou mais de conversa, a última tarefa de um grupo "**Sprint ...:**", ou o projeto que virou `Status: terminado`), ela vira evento na agenda 🏆 Feitos. O horário vem das mensagens das conversas citadas no ⏱️ (`~/.claude/projects`), em blocos cortados nas pausas de mais de 30 min; o último bloco leva a nota no nome ("✅ 8,5 · ..."), os de antes "🔨 parte i/n". A descrição traz a conta da nota, o tempo, os dias, os commits feitos nos blocos (em todos os repositórios do `~/dev`) e as conversas.
- Nota de 0 a 10: 6 por terminar + 2 pelo prazo (ou, sem prazo, pela rapidez do ▶️ ao ✅) + 2 pela constância (em quantos dos dias eu trabalhei nela).
- `local/tarefas/avisos.cjs`: a volta chama os feitos depois dos e-mails (erro ali não derruba os avisos). O que não sai fica na fila em `~/.config/task-tracker/feitos.json` por 14 dias.
- `npm run feitos:ver [dias]` mostra os eventos sem mandar; `npm run feitos:passado [dias]` preenche a Agenda pra trás (padrão 60 dias).
- `apps-script-tarefas/Codigo.gs`: a ação `feitos` (cria a 🏆 Feitos na primeira vez e põe ou atualiza o evento pela etiqueta "feito", sem duplicar) e a 🏆 Feitos entra na aba Agendas desmarcada. O manifesto troca `calendar.readonly` por `calendar`, então o script pede autorização de novo.
- Os commits da descrição vêm só dos repositórios onde as conversas da tarefa estavam (o `cwd` de cada mensagem); antes entrava qualquer commit do horário, até de outra conversa rodando junto.
- No ar no mesmo dia (Apps Script versão 7); o `feitos:passado` pôs 90 eventos na 🏆 Feitos, sem duplicar.
- Oito testes novos (43 no total).

## 2026-11-16 — Quadro: as áreas dos projetos lado a lado

- `local/tarefas/ler.cjs`: o campo `area` em cada tarefa, da linha `Começou: … · Área: …` do projeto na lista mestra, e `lerAreas`, que dá a área de cada projeto pelo nome. O `sincronizar.cjs` passa pra tabela do financeiro a área da seção que ela substitui, e o `--ver` conta as tarefas por área.
- `apps-script-tarefas/Codigo.gs`: a coluna `area` no fim da aba Tarefas.
- `site/aba-tarefas.html`: a visão **Quadro**, com uma coluna por área, os projetos dentro e a faixa da etapa em cada tarefa (com prazo, fazendo, a fazer, ideia ou decidir). Tem ainda as pílulas que levam até cada coluna e o atalho do projeto com duas áreas. Enquanto o Apps Script não for atualizado, a área vem da foto.
- Na frente do Quadro, a coluna **🔴 Vence agora**: prazo vencido ou nos próximos 3 dias, tirado da coluna da área (cada cartão num lugar só).
- O prazo com o dia da semana antes da data ("**Até seg 16/11 23h59, ...**", o jeito das tarefas da faculdade) agora é lido; as duas AS1 de 16/11 estavam sem prazo e não apareciam no Hoje.
- Dois testes novos (26 no total).
- À noite, o Apps Script subiu na versão 6 (no mesmo deployment), com os níveis de 12/11, a área e as datas. Conferido na planilha em 17/11.

## 2026-11-16 — Datas da planilha Tarefas no jeito do Brasil

- `apps-script-tarefas/Codigo.gs`: a planilha passa pra localidade pt_BR (era a dos EUA: 11/8/2026 era 8 de novembro), e o próprio script põe o formato: dd/MM/yyyy HH:mm:ss nas colunas "Quando" de Marcações e Envios, e dd/MM/yyyy no comecou e no prazo da aba Tarefas. Esses dois iam como texto ("2026-11-08"), que o formato de data não muda, e a aba é reescrita a cada envio; formatar a coluna à mão não pegava por isso. Agora vão como data, e o `listar` devolve "aaaa-mm-dd" pro site, como antes.

## 2026-11-12 — Níveis de prioridade na aba Tarefas

- A lista mestra ganhou a seção "## 🎯 Prioridades por nível", com os nomes dos níveis em negrito (`**🔴 1. Prazo nesta semana (legenda)**`), e cada tarefa pode levar `🎯1` a `🎯5` na linha (na tabela de um projeto, na coluna Situação).
- `local/tarefas/ler.cjs`: o campo `nivel` em cada tarefa (o 🎯 sai do texto antes do id, então trocar o nível não muda o id) e `lerNiveis`, que lê os nomes da seção. O `sincronizar.cjs` manda os níveis junto pra planilha e grava na foto; o `--ver` conta as tarefas por nível.
- `apps-script-tarefas/Codigo.gs`: a coluna `nivel` no fim da aba Tarefas e os nomes dos níveis numa propriedade do script, devolvidos pelo `listar`.
- `site/aba-tarefas.html`: a visão **Níveis** (entre Hoje e Semana), nível por nível, com prazo primeiro e as paradas há mais tempo depois; a gaveta (o último nível) fechada; as feitas e a contagem do que ficou sem nível no fim. Enquanto o Apps Script não for atualizado, o nível vem da foto que vai dentro da página.
- Um teste novo (nove no total).

## 2026-11-08 — Tarefas num lugar só: aba no site do celular, planilha e App da Web

- `local/tarefas/`: leitura da lista mestra e da tabela de códigos dos projetos num formato único, com id estável (o código, ou projeto + começo do texto na lista); volta das marcações do celular pros arquivos (`[x]`, `✅ dd/mm`); `npm run tarefas` e `npm run tarefas:ver`.
- `apps-script-tarefas/`: planilha Tarefas com App da Web protegido por chave (abas Tarefas, Marcações, Agendas e Envios); Google Tasks e Agenda lidos ao vivo; marcar uma tarefa do Google Tasks conclui lá.
- `site/aba-tarefas.html`: aba Tarefas (Hoje, Semana, Tudo; filtros de quem faz e busca) que entra na página trancada do financeiro.
- `scripts/instalar-timer-tarefas.sh`: timer de 10 min pro PC sincronizar.
- Oito testes novos em `local/tarefas/tarefas.test.cjs`, com lista e tabela inventadas.
- Arrumação da aba no mesmo dia (a primeira versão misturava tudo): Hoje com Pra fazer (até amanhã), Agenda e rotina numa linha por evento e Comecei e parei com as 5 mais antigas; avisos, compras e feitas fechados; Semana só com prazos e compromissos; Tudo por projeto, fechado. Tipo de cada agenda e lista na planilha (abas Agendas e Listas), a planilha no fuso de São Paulo e o id do evento pelo começo de verdade (viagem de vários dias marcada uma vez fica marcada).
- Tipo "lembrança" pras agendas de datas que eu guardo (a 💘): aparece no topo do dia e na semana, sem caixa e sem contar como tarefa.

## 2026-09-14 — Limpeza de credenciais e meta descriptions

- Credenciais reais (SPREADSHEET_ID e SECRET_TOKEN) removidas do `apps-script/Code.gs`, substituídas por placeholders com instruções de preenchimento. O histórico do Git ainda contém os valores anteriores.
- Meta descriptions adicionadas em todas as páginas HTML servidas pelo Node (dia, mês, revisão, calendários, tarefas), melhorando SEO e acessibilidade.
- MAPA-DO-PROJETO atualizado para 14/09/2026 com nota sobre a limpeza realizada.
- Quinze testes aprovados; verificação de sintaxe de todos os módulos com sucesso; sem push.

## 2026-09-12 — Visão integrada de Mês Completo, Mês Reduzido (Mini-mês) e Semana Certinha com rotinas diárias

- Alternador de visões na aba Mês & Semana (`/mes`): Mês Completo, Semana Certinha e Mês Reduzido (Mini-calendário lateral).
- Visão de Mês Completo com rotinas diárias listadas diretamente em cada célula de dia, com horários, chips coloridos por propósito e botão expansível "+ Mais N" para inspeção completa.
- Visão de Semana ("semana certinha") com colunas detalhadas por dia, faixas de horários e blocos cronológicos de rotinas (estilo visual da grade semanal do Google Calendar).
- Mini-mês compacto na barra lateral com navegação ágil de meses e seleção imediata da semana ativa e dias.
- Projeção automática de rotinas recorrentes ativas para todos os dias do período, mantendo a regra de que rotinas projetadas não contam como concluídas até serem salvas ou planejadas.
- Novo endpoint `GET /api/overview/week?date=YYYY-MM-DD&start=MO` retornando a semana com suas rotinas diárias e estatísticas.
- Filtros rápidos de rotina por conta e propósito na barra lateral.
- Testes automatizados cobrindo o novo endpoint semanal e integridade dos dados; sem push.

## 2026-09-12 — Visão mensal com marcos periódicos, avanço e separação de melhorias vs dívidas morais

- Nova aba Mês & Avanço (`/mes`) com grade mensal de 30/31 dias, visualização panorâmica e atalho direto para planejamento diário.
- Destaque específico para os marcos periódicos de dias 05, 10, 15, 20, 25 e 30 com etiqueta de revisão e estilo diferenciado.
- Classificação de propósito pessoal para tarefas e rotinas: Melhorias (evolução, hábitos, saúde), Dívidas Morais (pendências atrasadas) e Rotina/Manutenção.
- Painel de avanço recente com taxa de realização, saldo de dívidas morais quitadas de pendentes, melhorias conquistadas e consistência diária nos últimos 7, 14 ou 30 dias.
- Divisão contextual de rotinas por dia de semana (Seg a Sex), final de semana (Sáb e Dom) e rotinas especiais de quarta-feira (sem aula / volta direto).
- Suporte a abertura do planejamento por parâmetro de data na URL (`/?date=YYYY-MM-DD`).
- Quinze testes automatizados aprovados; verificação de sintaxe de todos os módulos com sucesso; sem push.

## 2026-09-11 — Mais calendários e consulta Google Tasks

- Limite ampliado de 20 para 200 calendários, seleção em lote e até cinco fontes simultâneas por consulta.
- Nova aba Google Tasks com listas por conta, filtros de situação, busca, notas, datas e subtarefas.
- Autorização adicional de leitura Tasks por conta, reaproveitando o JSON e preservando as conexões existentes.
- Paginação, deduplicação por IDs e avisos de falhas parciais.
- Quatorze testes simulados aprovados; nenhuma tarefa real criada, concluída ou excluída.
- Uso real de Tasks depende da ativação da API e consentimento do usuário. Sem push.

## 2026-09-11 — Calendários e autorização Google por conta

- Navegação entre Meu dia, Calendários e Revisão de rotinas.
- Página de consulta de eventos por período, calendário e conta, com busca e identificação da origem.
- Configuração guiada do cliente OAuth e autorização de leitura separada para cada conta Google.
- Credenciais privadas fora do Git, pasta pública e backups; estado/cookie OAuth de uso único e renovação no servidor.
- Paginação, recorrências expandidas pelo Google, eventos de dia inteiro, exceções e avisos de falha parcial.
- Desconexão local sem excluir eventos; planejamento diário e revisões preservados.
- Onze testes isolados aprovados. Conexão real pendente de configuração e consentimento do usuário; sem publicação ou push.

## 2026-09-10 — Meu dia: planejamento por blocos

- Nova tela principal com data, sugestões filtráveis por conta e busca, priorizando rotinas aprovadas.
- Tarefas livres, comentários, horário opcional, duração e reservas de tempo com aviso de sobreposição.
- Organização por manhã, tarde, noite ou sem bloco; movimentação por arraste, setas e seletor acessível ao toque.
- Remoção do planejamento e conclusão/reabertura independentes da aprovação da rotina.
- Persistência diária no SQLite, histórico atômico, proteção contra conflito, salvamento idempotente e backup completo versão 2.
- Revisão original mantida em `/revisao`; dados pessoais preservados, sem sincronização Google ou push.
- Sintaxe validada e seis testes isolados aprovados. Sugestões são indicativas: expansão integral das exceções e regras ICS continua planejada.

## 2026-09-08 — Revisão local com persistência

- Página de revisão com dados reais do calendário, busca e filtros por categoria, situação e conta de destino.
- Edição de título, tipo, repetição, data, horário, duração, aprovação e observações.
- SQLite como fonte de verdade, importação inicial única e histórico transacional antes/depois.
- Proteção contra conflito entre abas e exportação de backup JSON.
- Servidor restrito a localhost, sem operações Google.
- Testes isolados de persistência, reinício, exceções, validação e API.

## 2026-09-08 — Mapeamento inicial

- Mapa da arquitetura existente e requisitos de várias contas, iPhone web e Android futuro.
- Inventário das rotinas do ICS preservando recorrências e exceções.
- Orientações para comentários em português e manutenção do projeto.
