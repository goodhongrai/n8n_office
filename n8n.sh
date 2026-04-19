#!/bin/bash
set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

check_docker() {
  if ! sudo docker info &>/dev/null; then
    echo "[오류] Docker 데몬에 연결할 수 없습니다."
    echo "  Windows: Docker Desktop을 실행하세요."
    echo "  WSL:     sudo service docker start"
    exit 1
  fi
}

SCRIPT_SERVER_DIR="$PROJECT_DIR/scripts/windows-script-server"
SCRIPT_SERVER_PID_FILE="$PROJECT_DIR/.script-server.pid"

print_urls() {
  echo "  로컬: http://localhost:${N8N_PORT:-8090}"
}

start_script_server() {
  if [ -f "$SCRIPT_SERVER_PID_FILE" ] && kill -0 "$(cat "$SCRIPT_SERVER_PID_FILE")" 2>/dev/null; then
    echo "[OK] Script Server 이미 실행 중 (PID $(cat "$SCRIPT_SERVER_PID_FILE"))"
    return
  fi
  nohup node "$SCRIPT_SERVER_DIR/server.js" > "$PROJECT_DIR/.script-server.log" 2>&1 &
  echo $! > "$SCRIPT_SERVER_PID_FILE"
  echo "[OK] Script Server 시작됨 (PID $!, 포트 9999)"
}

stop_script_server() {
  if [ -f "$SCRIPT_SERVER_PID_FILE" ]; then
    PID=$(cat "$SCRIPT_SERVER_PID_FILE")
    if kill -0 "$PID" 2>/dev/null; then
      kill "$PID"
      echo "[OK] Script Server 중지됨 (PID $PID)"
    fi
    rm -f "$SCRIPT_SERVER_PID_FILE"
  fi
}

case "$1" in
  start)
    check_docker
    start_script_server
    sudo docker compose up -d
    echo "[OK] n8n 시작됨"
    print_urls
    ;;
  stop)
    check_docker
    stop_script_server
    sudo docker compose down
    echo "[OK] n8n 중지됨"
    ;;
  restart)
    check_docker
    stop_script_server
    start_script_server
    sudo docker compose down
    sudo docker compose up -d
    echo "[OK] n8n 재시작됨"
    print_urls
    ;;
  logs)
    sudo docker compose logs -f "${2:-}"
    ;;
  script-logs)
    tail -f "$PROJECT_DIR/.script-server.log"
    ;;
  status)
    sudo docker compose ps
    if [ -f "$SCRIPT_SERVER_PID_FILE" ] && kill -0 "$(cat "$SCRIPT_SERVER_PID_FILE")" 2>/dev/null; then
      echo "Script Server: 실행 중 (PID $(cat "$SCRIPT_SERVER_PID_FILE"))"
    else
      echo "Script Server: 중지됨"
    fi
    ;;
  *)
    echo "사용법: $0 {start|stop|restart|logs [서비스명]|script-logs|status}"
    exit 1
    ;;
esac
