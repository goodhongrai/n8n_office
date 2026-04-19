#!/bin/bash
# WSL2 환경 최초 셋업 스크립트
# git clone 이후 한 번만 실행

set -e
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "======================================"
echo "  n8n Wrapper — WSL2 최초 셋업"
echo "======================================"
echo ""

# Node.js 확인
if ! command -v node &>/dev/null; then
  echo "[오류] Node.js가 설치되어 있지 않습니다."
  echo ""
  echo "  설치 방법 (Ubuntu/Debian):"
  echo "    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -"
  echo "    sudo apt-get install -y nodejs"
  echo ""
  exit 1
fi
NODE_VER=$(node -e "process.exit(parseInt(process.version.slice(1)) < 18 ? 1 : 0)" 2>/dev/null \
  && node -e "console.log(process.version)" || echo "")
if [ -z "$NODE_VER" ]; then
  echo "[오류] Node.js 18 이상이 필요합니다. (현재: $(node -v))"
  exit 1
fi
echo "[OK] Node.js $(node -v)"

# Docker 확인
if ! command -v docker &>/dev/null; then
  echo "[오류] Docker가 설치되어 있지 않습니다."
  echo ""
  echo "  설치 방법:"
  echo "    curl -fsSL https://get.docker.com | sudo sh"
  echo "    sudo usermod -aG docker \$USER  # 재로그인 필요"
  echo ""
  exit 1
fi
if ! docker info &>/dev/null && ! sudo docker info &>/dev/null; then
  echo "[오류] Docker 데몬이 실행 중이지 않습니다."
  echo "  실행: sudo service docker start"
  exit 1
fi
echo "[OK] Docker $(docker --version | awk '{print $3}' | tr -d ',')"

echo ""

# 실제 셋업 실행
exec bash "$PROJECT_DIR/scripts/setup.sh"
