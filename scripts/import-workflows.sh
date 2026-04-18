#!/bin/bash
# 워크플로우 JSON 파일을 n8n API로 일괄 import

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORKFLOWS_DIR="$PROJECT_DIR/workflows"

source "$PROJECT_DIR/.env" 2>/dev/null || true

N8N_API_URL="${N8N_API_URL:-http://localhost:5678}"
N8N_API_KEY="${N8N_API_KEY:-}"

import_workflow() {
  local file="$1"
  local name
  name=$(basename "$file" .json)

  echo "  importing: $name"

  body=$(python3 -c "import sys,json; d=json.load(open('$file')); [d.pop(k,None) for k in ('active','tags','id')]; print(json.dumps(d))")

  response=$(curl -s -o /dev/null -w "%{http_code}" \
    -X POST "$N8N_API_URL/api/v1/workflows" \
    -H "X-N8N-API-KEY: $N8N_API_KEY" \
    -H "Content-Type: application/json" \
    -d "$body")

  if [[ "$response" == "200" || "$response" == "201" ]]; then
    echo "  ✓ $name"
  else
    echo "  ✗ $name (HTTP $response) - 이미 존재하거나 오류"
  fi
}

echo "--- Core 워크플로우 import ---"
for f in "$WORKFLOWS_DIR/core"/*.json; do
  [ -f "$f" ] && import_workflow "$f"
done

echo "--- Interface 워크플로우 import ---"
for f in "$WORKFLOWS_DIR/interfaces"/*.json; do
  [ -f "$f" ] && import_workflow "$f"
done

echo "--- Integration 워크플로우 import ---"
for f in "$WORKFLOWS_DIR/integrations"/*.json; do
  [ -f "$f" ] && import_workflow "$f"
done

echo "워크플로우 import 완료"
