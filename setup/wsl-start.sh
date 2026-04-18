#!/bin/bash
# WSL2 n8n 시작 + 워크플로우 활성화 + Cloudflare Tunnel

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
N8N_URL="http://localhost:5678"
N8N_EMAIL="admin@local.com"
N8N_PASS='!Q@W3e4r1!'

echo "=== [1/4] n8n Docker 시작 ==="
cd "$PROJECT_DIR"
sudo docker compose up -d

echo "=== [2/4] n8n 응답 대기 ==="
for i in $(seq 1 30); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$N8N_URL/healthz")
  if [ "$STATUS" = "200" ]; then
    echo "      n8n 준비 완료"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "[ERROR] n8n 응답 없음"
    exit 1
  fi
  sleep 2
done

echo "=== [3/4] 워크플로우 활성화 ==="

# 로그인 쿠키 획득
COOKIE_FILE=$(mktemp)
curl -s -c "$COOKIE_FILE" -X POST "$N8N_URL/rest/login" \
  -H "Content-Type: application/json" \
  -d "{\"emailOrLdapLoginId\":\"$N8N_EMAIL\",\"password\":\"$N8N_PASS\"}" > /dev/null

# 워크플로우 목록 조회
source "$PROJECT_DIR/.env" 2>/dev/null || true
API_KEY="${N8N_API_KEY:-}"

WORKFLOWS=$(curl -s "$N8N_URL/api/v1/workflows" -H "X-N8N-API-KEY: $API_KEY")

activate_workflow() {
  local NAME="$1"
  local WF_ID=$(echo "$WORKFLOWS" | python3 -c "
import sys,json
d=json.load(sys.stdin)
for w in d['data']:
    if '$NAME' in w['name']:
        print(w['id'], w.get('versionId',''))
        break
")
  local ID=$(echo "$WF_ID" | awk '{print $1}')
  local VER=$(echo "$WF_ID" | awk '{print $2}')

  if [ -z "$ID" ]; then
    echo "  ✗ $NAME 워크플로우 없음"
    return
  fi

  RESULT=$(curl -s -b "$COOKIE_FILE" -X POST "$N8N_URL/rest/workflows/$ID/activate" \
    -H "Content-Type: application/json" \
    -d "{\"versionId\":\"$VER\"}" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('OK' if d.get('data',{}).get('active') else d.get('message','?')[:60])
")
  echo "  $NAME: $RESULT"
}

# Core 먼저, Interface 그 다음
activate_workflow "Core"
activate_workflow "Shell"
activate_workflow "Web"

rm -f "$COOKIE_FILE"

echo "=== [4/4] Cloudflare Tunnel 시작 ==="
WSL_IP=$(ip addr show eth0 | grep "inet " | awk '{print $2}' | cut -d/ -f1)
echo "WSL2 IP: $WSL_IP"
echo "Windows 포트포워딩: setup/windows-portforward.bat 실행 필요"
echo ""
echo "Cloudflare Tunnel 시작 중... (Ctrl+C로 종료)"
cloudflared tunnel --url "$N8N_URL" --protocol http2
