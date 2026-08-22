#!/usr/bin/env bash
# Run this ON THE VPS, inside the cloned repo, to ship the latest commit.
#   ssh you@vps
#   cd /opt/wordcraft   (wherever you cloned it)
#   ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git pull --ff-only
docker compose build
docker compose up -d
docker image prune -f

echo "Deployed. Checking health..."
sleep 2
curl -fsS http://127.0.0.1:8787/status && echo
