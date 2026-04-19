# n8n Wrapper

n8n 기반 워크플로우 자동화 프로젝트.  
Shell, Web, Telegram 등 다양한 채널을 표준 인터페이스로 추상화하여 확장 가능한 자동화 허브를 구성합니다.

---

## 사전 요구사항

| 항목 | 버전 | 비고 |
|------|------|------|
| Docker | 최신 | WSL2 내 Docker Engine 또는 Docker Desktop |
| Node.js | 18 LTS 이상 | custom-nodes 빌드용 (없어도 n8n은 실행됨) |

---

## 빠른 시작

```bash
git clone <repo-url>
cd n8n_office
```

환경에 따라 아래 중 하나를 선택합니다.

---

### A. WSL2 + Docker Engine (권장)

```bash
bash setup/setup-wsl.sh
```

- `.env` 생성 (암호화 키 자동 생성)
- custom-nodes TypeScript 빌드
- n8n 컨테이너 시작
- 워크플로우 자동 import

완료 후 → http://localhost:8090

---

### B. Windows + Docker Desktop

PowerShell에서 실행합니다:

```powershell
.\setup\setup-windows.ps1
```

> 실행 정책 오류가 나면 먼저 한 번만:
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```

- `.env` 생성 및 편집 안내
- custom-nodes 빌드 (Node.js 설치 시)
- n8n 컨테이너 시작
- 브라우저 자동 오픈

완료 후 → http://localhost:8090

---

## 사내 Docker mirror 사용 시

Docker Hub에 접근이 안 되는 환경에서는 `.env`의 `N8N_IMAGE`를 변경합니다:

```env
N8N_IMAGE=your-registry.company.com/n8nio/n8n:latest
```

setup 스크립트 실행 전에 `.env`를 미리 편집하거나, 스크립트 실행 중 편집 여부를 물어볼 때 수정합니다.

---

## 환경변수 (.env)

`.env.example`을 기반으로 `.env`가 자동 생성됩니다. 필요에 따라 수정하세요.

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `N8N_IMAGE` | `n8nio/n8n:latest` | Docker 이미지 (mirror 변경 시 수정) |
| `N8N_PORT` | `8090` | n8n 접속 포트 |
| `N8N_ENCRYPTION_KEY` | 자동 생성 | 자격증명 암호화 키 |
| `N8N_BASIC_AUTH_USER` | `admin` | 로그인 ID |
| `N8N_BASIC_AUTH_PASSWORD` | `changeme` | 로그인 비밀번호 (변경 권장) |
| `TELEGRAM_BOT_TOKEN` | - | 텔레그램 봇 사용 시 |
| `GROQ_API_KEY` | - | Groq AI 사용 시 |
| `GEMINI_API_KEY` | - | Google Gemini 사용 시 |
| `OPENAI_API_KEY` | - | OpenAI 사용 시 |

---

## 일상 사용 (셋업 완료 후)

```bash
# n8n 시작
./n8n.sh start

# n8n 중지
./n8n.sh stop

# 재시작
./n8n.sh restart

# 상태 확인
./n8n.sh status

# 컨테이너 로그
./n8n.sh logs
```

WSL2 포트포워딩이 필요한 경우 (IP가 바뀌었을 때):
```
setup\windows-portforward.bat  →  관리자 권한으로 실행
```

---

## 프로젝트 구조

```
n8n_office/
├── n8n.sh                    # 메인 실행 스크립트 (start/stop/restart/status/logs)
├── docker-compose.yml        # n8n 컨테이너 정의
├── .env.example              # 환경변수 템플릿
│
├── setup/                    # 최초 셋업 스크립트
│   ├── setup-wsl.sh          # WSL2 환경 셋업
│   ├── setup-windows.ps1     # Windows 환경 셋업 (PowerShell)
│   ├── windows-portforward.bat  # WSL2 → Windows 포트포워딩
│   └── windows-open.bat      # 브라우저 열기
│
├── scripts/                  # 운영 스크립트
│   ├── setup.sh              # 핵심 셋업 로직 (빌드 + 실행 + import)
│   ├── import-workflows.sh   # 워크플로우 일괄 import
│   └── install-node.sh       # 커스텀 노드 빌드 + 재시작
│
├── custom-nodes/             # n8n 커스텀 노드 (TypeScript)
│   ├── _template/            # 신규 노드 시작 템플릿
│   ├── n8n-nodes-ai-writer/
│   ├── n8n-nodes-data-collector/
│   ├── n8n-nodes-telegram-bot/
│   └── n8n-nodes-windows-script/
│
├── workflows/                # n8n 워크플로우 JSON
│   ├── core/
│   └── interfaces/
│
└── dev/                      # 개발 문서
    ├── custom.md             # 커스텀 노드 개발 가이드 (AI 참조용)
    └── node.md               # 노드별 개발 현황
```

---

## 커스텀 노드 개발

새 노드 추가 또는 기존 노드 수정 방법은 **[dev/custom.md](dev/custom.md)** 를 참조하세요.

```bash
# 노드 수정 후 빌드 + n8n 재시작
bash scripts/install-node.sh custom-nodes/n8n-nodes-<이름>
```

---

## 참고

- n8n 공식 문서: https://docs.n8n.io
- n8n API: http://localhost:8090/api/v1/docs (서버 실행 후)
- 프로젝트 아키텍처: [ARCHITECTURE.md](ARCHITECTURE.md)
