#!/usr/bin/env bash
# Liga o timer dos avisos das tarefas por e-mail (local/tarefas/avisos.cjs): a cada 10 min e 4 min depois que o PC liga,
# 2 min depois da sincronização com a planilha, pra pegar o que eu marquei no celular. O resumo do dia sai na primeira
# volta depois das 7h. Grava as unidades em ~/.config/systemd/user, com o caminho do node de agora (o do nvm muda de
# versão: se trocar, rode de novo). Pra desligar: systemctl --user disable --now tarefas-avisos.timer
set -euo pipefail
NODE="$(command -v node)"
PASTA="$(cd "$(dirname "$0")/.." && pwd)"
DESTINO="$HOME/.config/systemd/user"
mkdir -p "$DESTINO"

cat > "$DESTINO/tarefas-avisos.service" <<UNIT
[Unit]
Description=Tarefas: avisos por e-mail (fechadas, resumo do dia e conferências)
After=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$PASTA
ExecStart=$NODE $PASTA/local/tarefas/avisos.cjs
UNIT

cat > "$DESTINO/tarefas-avisos.timer" <<UNIT
[Unit]
Description=Tarefas: avisos a cada 10 min

[Timer]
OnBootSec=4min
OnUnitActiveSec=10min
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now tarefas-avisos.timer
systemctl --user list-timers tarefas-avisos.timer --no-pager
