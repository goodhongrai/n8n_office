#!/bin/bash
# 전체 초기화: .env 확인 → custom-nodes 빌드 → CLI 설치 → Docker 기동 → 워크플로우 import

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== n8n Wrapper Setup ==="

# [1/5] .env 확인
if [ ! -f "$PROJECT_DIR/.env" ]; then
  echo "[1/5] .env 파일이 없습니다. .env.example 을 복사합니다."
  cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"

  # N8N_ENCRYPTION_KEY 자동 생성
  if command -v openssl &>/dev/null; then
    KEY=$(openssl rand -hex 16)
    sed -i "s/change-this-to-random-32-char-string/$KEY/" "$PROJECT_DIR/.env"
    echo "      → N8N_ENCRYPTION_KEY 자동 생성됨"
  fi

  echo ""
  echo "      → $PROJECT_DIR/.env 생성 완료."
  echo "      필요 시 N8N_IMAGE(사내 mirror), API Key 등을 편집 후 다시 실행하세요."
  exit 1
fi
echo "[1/5] .env 확인 OK"

# [2/5] Docker 확인
if ! command -v docker &>/dev/null; then
  echo "[ERROR] Docker가 설치되어 있지 않습니다."
  exit 1
fi
if ! docker info &>/dev/null && ! sudo docker info &>/dev/null; then
  echo "[ERROR] Docker 데몬에 연결할 수 없습니다."
  echo "  Windows: Docker Desktop을 실행하세요."
  echo "  WSL:     sudo service docker start"
  exit 1
fi
echo "[2/5] Docker 확인 OK"

# [3/5] custom-nodes 빌드 (TypeScript → dist/)
echo "[3/5] custom-nodes 빌드 중..."
if ! command -v node &>/dev/null; then
  echo "  [SKIP] Node.js가 없어 custom-nodes 빌드를 건너뜁니다."
else
  for node_dir in "$PROJECT_DIR/custom-nodes"/*/; do
    pkg="$node_dir/package.json"
    [ -f "$pkg" ] || continue
    name=$(node -p "require('$pkg').name" 2>/dev/null || basename "$node_dir")
    tsconfig="$node_dir/tsconfig.json"
    if [ -f "$tsconfig" ]; then
      echo "  빌드: $name"
      (cd "$node_dir" && npm install --ignore-scripts --silent && npm run build --silent) \
        && echo "  ✓ $name" || echo "  ✗ $name 빌드 실패 (계속 진행)"
    fi
  done
fi

# [4/5] CLI npm install
echo "[4/5] CLI 의존성 설치 중..."
if command -v node &>/dev/null; then
  (cd "$PROJECT_DIR/cli" && npm install --silent) && echo "[4/5] CLI 설치 OK" \
    || echo "[4/5] CLI 설치 실패 (계속 진행)"
else
  echo "[4/5] [SKIP] Node.js가 없어 CLI 설치를 건너뜁니다."
fi

# [5/5] n8n 컨테이너 기동
echo "[5/5] n8n 서버 시작 중..."
cd "$PROJECT_DIR"
docker compose up -d 2>/dev/null || sudo docker compose up -d

# n8n 응답 대기
source "$PROJECT_DIR/.env" 2>/dev/null || true
N8N_URL="${WEBHOOK_URL:-http://localhost:${N8N_PORT:-8090}}"

echo "      n8n 응답 대기 중... ($N8N_URL)"
for i in $(seq 1 30); do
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
"$SCRIPT_DIR/import-workflows.sh"

echo ""
echo "=== Setup 완료 ==="
echo "n8n UI: $N8N_URL"
