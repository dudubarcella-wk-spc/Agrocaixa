#!/usr/bin/env bash
# Preparação de uma VPS Debian limpa para hospedar o AgroCaixa.
# Uso: sudo bash deploy/setup-server.sh agrocaixa.seudominio.com
set -euo pipefail

DOMAIN="${1:-agrocaixa.seudominio.com}"
APP_DIR="${APP_DIR:-/opt/agrocaixa}"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_DIR="$SOURCE_DIR/deploy"

if [ "$(id -u)" -ne 0 ]; then
  echo "Execute como root: sudo bash $0 $DOMAIN" >&2
  exit 1
fi

echo "==> Instalando pacotes"
apt-get update
apt-get install -y ca-certificates curl sqlite3 caddy

NODE_MAJOR="$(node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1 || true)"
if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 24 ]; then
  echo "==> Instalando Node 24"
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "==> Copiando a aplicação para $APP_DIR"
if [ "$SOURCE_DIR" != "$APP_DIR" ]; then
  mkdir -p "$APP_DIR"
  tar -C "$SOURCE_DIR" --exclude='./data' -cf - . | tar -C "$APP_DIR" -xf -
fi
mkdir -p "$APP_DIR/data" /var/backups/agrocaixa

if ! id -u agrocaixa >/dev/null 2>&1; then
  useradd --system --home /nonexistent --shell /usr/sbin/nologin agrocaixa
fi
chown -R agrocaixa:agrocaixa "$APP_DIR" /var/backups/agrocaixa
chmod 700 "$APP_DIR/data" /var/backups/agrocaixa
chmod 600 "$APP_DIR/data/agrocaixa.db" "$APP_DIR/data/.oauth-key" 2>/dev/null || true

echo "==> Instalando Caddy e o serviço systemd"
sed "s/agrocaixa.seudominio.com/$DOMAIN/g" "$DEPLOY_DIR/Caddyfile" > /etc/caddy/Caddyfile
sed -e "s#/opt/agrocaixa#$APP_DIR#g" \
    -e "s/agrocaixa.seudominio.com/$DOMAIN/g" \
    "$DEPLOY_DIR/agrocaixa.service" > /etc/systemd/system/agrocaixa.service
systemctl daemon-reload
systemctl enable --now agrocaixa
systemctl enable --now caddy
systemctl restart caddy

echo "==> Agendando backup diário"
cat > /etc/cron.d/agrocaixa-backup <<EOF
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 3 * * * root /usr/bin/runuser -u agrocaixa -- /usr/bin/sqlite3 "$APP_DIR/data/agrocaixa.db" ".backup /var/backups/agrocaixa/agrocaixa-\$(date +\%F).db"
15 3 * * * root /usr/bin/runuser -u agrocaixa -- /bin/tar -czf /var/backups/agrocaixa/segredos-\$(date +\%F).tgz -C "$APP_DIR/data" .oauth-key certificates 2>/dev/null || true
30 3 * * * root /usr/bin/find /var/backups/agrocaixa -type f -mtime +30 -delete
EOF
chmod 644 /etc/cron.d/agrocaixa-backup

echo "==> Verificação"
systemctl --no-pager --full status agrocaixa || true
curl -fsS http://127.0.0.1:3000/api/health || true
echo
echo "Próximos passos:"
echo "  1) Aponte o DNS de $DOMAIN para o IP desta VPS."
echo "  2) Libere 80/443 (e só o seu IP no SSH) no firewall."
echo "  3) Abra https://$DOMAIN e crie o primeiro administrador."
echo "  4) Cadastre os callbacks OAuth:"
echo "     https://$DOMAIN/api/auth/social/google/callback"
echo "     https://$DOMAIN/api/auth/social/apple/callback"
echo "  5) Copie /var/backups/agrocaixa para um local externo cifrado."
