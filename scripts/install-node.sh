#!/bin/bash
# 커스텀 노드를 n8n 컨테이너에 설치

set -e

NODE_DIR="$1"

if [ -z "$NODE_DIR" ]; then
  echo "사용법: install-node.sh <노드_디렉토리>"
  echo "예시:   install-node.sh custom-nodes/n8n-nodes-mcp"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
ABS_NODE_DIR="$PROJECT_DIR/$NODE_DIR"

if [ ! -f "$ABS_NODE_DIR/package.json" ]; then
  echo "[ERROR] package.json 없음: $ABS_NODE_DIR"
  exit 1
fi

NODE_NAME=$(node -p "require('$ABS_NODE_DIR/package.json').name" 2>/dev/null || basename "$ABS_NODE_DIR")
echo "노드 설치 중: $NODE_NAME"

# TypeScript 빌드
if [ -f "$ABS_NODE_DIR/tsconfig.json" ]; then
  echo "  TypeScript 빌드..."
  # --ignore-scripts: isolated-vm 네이티브 빌드 스킵 (Node 20 호환, 실행은 Docker 내 n8n 담당)
  cd "$ABS_NODE_DIR" && npm install --ignore-scripts && npm run build
fi

# n8n 재시작 (볼륨 마운트로 자동 인식)
echo "  n8n 재시작..."
cd "$PROJECT_DIR" && docker compose restart n8n

echo "✓ $NODE_NAME 설치 완료"
echo "  n8n UI에서 노드를 확인하세요: http://localhost:5678"
