#!/bin/bash
# 전체 초기화: .env 확인 → Docker 기동 → 워크플로우 import

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== n8n Wrapper Setup ==="

# .env 확인
if [ ! -f "$PROJECT_DIR/.env" ]; then
  echo "[1/4] .env 파일이 없습니다. .env.example 을 복사합니다."
  cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
  echo "      → $PROJECT_DIR/.env 생성 완료. 값을 입력 후 다시 실행하세요."
  exit 1
fi
echo "[1/4] .env 확인 OK"

# Docker 확인
if ! command -v docker &> /dev/null; then
  echo "[ERROR] Docker가 설치되어 있지 않습니다."
  echo "        WSL2에 Docker Engine을 설치하세요: https://docs.docker.com/engine/install/ubuntu/"
  exit 1
fi
echo "[2/4] Docker 확인 OK"

# n8n 컨테이너 기동
echo "[3/4] n8n 서버 시작 중..."
cd "$PROJECT_DIR"
docker compose up -d

# n8n 응답 대기
echo "      n8n 응답 대기 중..."
N8N_URL=$(grep WEBHOOK_URL "$PROJECT_DIR/.env" | cut -d= -f2 | tr -d '"' || echo "http://localhost:5678")
N8N_URL="${N8N_URL:-http://localhost:5678}"

for i in {1..30}; do
  if curl -s -o /dev/null -w "%{http_code}" "$N8N_URL/healthz" | grep -q "200"; then
    echo "      n8n 준비 완료!"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "[ERROR] n8n 응답 없음. 로그 확인: docker compose logs n8n"
    exit 1
  fi
  sleep 2
done

# 워크플로우 import
echo "[4/4] 워크플로우 import 중..."
"$SCRIPT_DIR/import-workflows.sh"

echo ""
echo "=== Setup 완료 ==="
echo "n8n UI: $N8N_URL"
echo "CLI:    n8n-cli --help"
