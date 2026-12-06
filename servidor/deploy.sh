#!/usr/bin/env bash
# Despliegue en la Raspberry Pi. Desde el notebook:  ssh pi 'bash ~/verso/servidor/deploy.sh'
set -euo pipefail
cd "$(dirname "$0")"

# Secretos de la Pi: se crean una sola vez y nunca se versionan.
umask 077
touch .env
grep -q '^VERSO_COOKIE_SEGURA=' .env || echo "VERSO_COOKIE_SEGURA=auto" >> .env
# El puerto se publica solo en la IP de Tailscale (si la hay).
if ! grep -q '^VERSO_IP=' .env && command -v tailscale >/dev/null; then
  ip_ts=$(tailscale ip -4 2>/dev/null | head -1)
  if [ -n "$ip_ts" ]; then echo "VERSO_IP=$ip_ts" >> .env; fi
fi
umask 022
mkdir -p data

git pull --ff-only
# Con TUNNEL_TOKEN en .env se levanta tambien Cloudflare Tunnel (perfil "tunel" del compose).
perfil=()
grep -q '^TUNNEL_TOKEN=.' .env && perfil=(--profile tunel)
docker compose "${perfil[@]}" up -d --build
docker image prune -f >/dev/null

echo "Esperando a que el contenedor quede sano…"
estado="?"
for _ in $(seq 1 30); do
  estado=$(docker inspect -f '{{.State.Health.Status}}' verso 2>/dev/null || echo "?")
  [ "$estado" = "healthy" ] && break
  sleep 2
done
echo "Estado: $estado"
docker stats --no-stream --format 'Memoria: {{.MemUsage}}  CPU: {{.CPUPerc}}' verso
[ "$estado" = "healthy" ]
