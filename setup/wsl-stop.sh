#!/bin/bash
# WSL2 n8n 중지

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "=== n8n 중지 ==="
sudo docker compose down
echo "완료"
