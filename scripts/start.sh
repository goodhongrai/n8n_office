#!/bin/bash
set -e
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"
docker compose up -d
echo "n8n 시작됨: http://localhost:${N8N_PORT:-8090}"
