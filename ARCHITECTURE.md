# n8n Wrapper Project Architecture

> 작성일: 2026-04-18  
> 목적: WSL2 기반 n8n 래퍼 프로젝트 구상 문서. 추후 개발 시 AI 참조용.

---

## 프로젝트 개요

n8n을 중심으로 한 워크플로우 자동화 래퍼 프로젝트.  
Shell, Web, 메신저 봇(Telegram, Kakao, Slack 등) 등 다양한 채널을 **인터페이스 레이어**로 추상화하여,
채널 추가 시 Core 로직 변경 없이 확장 가능한 구조를 목표로 한다.

---

## 실행 환경

| 항목 | 내용 |
|------|------|
| OS | Windows 11 + WSL2 (Ubuntu 22.04+) |
| 컨테이너 | Docker Engine (WSL2 내 네이티브, Docker Desktop 불사용) |
| Node.js | 20 LTS (CLI 도구용) |
| n8n | Docker 컨테이너로 실행 (port: 8090) |
| 보조 도구 | curl, jq |

---

## 핵심 설계 원칙

```
[각 채널] → [Interface Layer] → [Core Processor] → [Integration Layer]
               표준 포맷 변환        비즈니스 로직        외부 시스템 연동
```

- **Interface Layer**: 채널별 입출력 어댑터. 표준 메시지 포맷으로 변환.
- **Core Layer**: 채널 무관한 비즈니스 로직 처리. 라우팅 및 응답 포맷 표준화.
- **Integration Layer**: MCP 서버, 사내 시스템 등 외부 연동 노드.

모든 채널은 동일한 표준 메시지 포맷을 통해 Core와 통신한다.

---

## 표준 메시지 인터페이스

### 입력 포맷 (Interface → Core)

```json
{
  "source": "telegram | shell | web | kakao | slack",
  "user_id": "string",
  "session_id": "string",
  "input": {
    "type": "text | file | command",
    "content": "string"
  },
  "metadata": {
    "timestamp": "ISO8601",
    "channel_data": {}
  }
}
```

### 출력 포맷 (Core → Interface)

```json
{
  "status": "success | error",
  "output": {
    "type": "text | json | html",
    "content": "string"
  },
  "metadata": {
    "elapsed_ms": 0,
    "trace_id": "string"
  }
}
```

---

## 프로젝트 디렉토리 구조

```
n8n/
├── docker-compose.yml                # n8n 서버 (WSL2 Docker)
├── .env.example                      # 환경변수 템플릿
├── .env                              # 실제 환경변수 (gitignore)
├── ARCHITECTURE.md                   # 이 문서
│
├── cli/                              # CLI 도구 (Node.js + Commander.js)
│   ├── package.json
│   ├── bin/
│   │   └── n8n-cli                   # 실행 진입점 (심볼릭 링크용)
│   └── src/
│       ├── index.js
│       └── commands/
│           ├── run.js                # 워크플로우 실행
│           ├── list.js               # 워크플로우 목록
│           ├── import.js             # 워크플로우 import
│           ├── logs.js               # 실행 로그 조회
│           └── node.js               # 커스텀 노드 관리
│
├── workflows/
│   ├── interfaces/                   # [Interface Layer] 채널별 어댑터
│   │   ├── shell.json                # Shell 입출력
│   │   ├── web.json                  # Web 입출력
│   │   ├── telegram.json             # 텔레그램 봇
│   │   ├── kakao.json                # (추가 예정) 카카오 봇
│   │   └── slack.json                # (추가 예정) 슬랙 봇
│   │
│   ├── core/                         # [Core Layer] 중앙 처리
│   │   ├── message-processor.json    # 메시지 라우팅 & 처리
│   │   └── response-formatter.json   # 응답 포맷 표준화
│   │
│   └── integrations/                 # [Integration Layer] 외부 연동
│       ├── mcp-server.json           # (추가 예정) MCP 서버
│       └── internal-system.json      # (추가 예정) 사내 시스템
│
├── custom-nodes/                     # n8n 커스텀 노드 패키지
│   ├── n8n-nodes-mcp/               # MCP 서버 노드
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── nodes/
│   │       ├── McpServer.node.ts
│   │       └── McpServer.svg
│   ├── n8n-nodes-internal/          # 사내 시스템 노드
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── nodes/
│   │       ├── InternalSystem.node.ts
│   │       └── InternalSystem.svg
│   └── _template/                   # 신규 노드 개발 템플릿
│       ├── package.json
│       ├── tsconfig.json
│       └── nodes/
│           ├── Template.node.ts
│           └── Template.svg
│
├── ui-config/                        # n8n UI 커스터마이징
│   ├── custom.env                    # UI 관련 환경변수
│   └── themes/                       # 커스텀 테마 (추후 확장)
│
└── scripts/
    ├── setup.sh                      # 전체 초기화 (Docker 기동 + workflow import)
    ├── start.sh                      # n8n 서버 시작
    ├── stop.sh                       # n8n 서버 중지
    └── install-node.sh               # 커스텀 노드 설치
```

---

## 워크플로우 채널별 흐름

### Shell 워크플로우
```
CLI → POST /webhook/shell {input} → n8n → Core Processor → JSON 응답 → CLI 출력
```

### Web 워크플로우
```
브라우저 → GET /webhook/web?input=... → n8n → Core Processor → HTML/JSON 응답
```

### Telegram 봇 워크플로우
```
텔레그램 메시지 → n8n Telegram Trigger → Interface 정규화 → Core Processor → 봇 응답
```

### Kakao 봇 워크플로우 (추가 예정)
```
카카오 메시지 → Webhook → Interface 정규화 → Core Processor → 봇 응답
```

### Slack 봇 워크플로우 (추가 예정)
```
슬랙 메시지 → Slack Event API → Interface 정규화 → Core Processor → 봇 응답
```

---

## 커스텀 노드 개발 가이드

### 노드 마운트 방식
`docker-compose.yml`에서 커스텀 노드 디렉토리를 n8n 컨테이너에 마운트:

```yaml
volumes:
  - ./custom-nodes:/home/node/.n8n/custom
```

### 신규 노드 추가 절차
1. `custom-nodes/_template/` 복사 후 디렉토리명 변경
2. `package.json`의 `name`, `n8n.nodes` 경로 수정
3. `nodes/Template.node.ts` → 실제 로직 구현
4. `scripts/install-node.sh` 실행하여 n8n에 등록
5. n8n 재시작 후 UI에서 노드 확인

### 노드 파일 구조
```typescript
// nodes/MyNode.node.ts
import { IExecuteFunctions, INodeType, INodeTypeDescription } from 'n8n-workflow';

export class MyNode implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'My Node',
    name: 'myNode',
    group: ['transform'],
    version: 1,
    inputs: ['main'],
    outputs: ['main'],
    properties: []
  };

  async execute(this: IExecuteFunctions) {
    // 노드 실행 로직
  }
}
```

---

## n8n UI 커스터마이징 (Action Item)

### 환경변수로 제어 가능한 항목
```env
N8N_DEFAULT_LOCALE=ko
N8N_PERSONALIZATION_ENABLED=false
N8N_VERSION_NOTIFICATIONS_ENABLED=false
N8N_TEMPLATES_ENABLED=true
N8N_PUBLIC_API_DISABLED=false
EXECUTIONS_DATA_PRUNE=true
EXECUTIONS_DATA_MAX_AGE=336
```

### 커스터마이징 예정 항목
- [ ] 로고 / 파비콘 변경
- [ ] 기본 색상 테마 변경
- [ ] 초기 진입 메뉴 구성
- [ ] 불필요한 메뉴 항목 숨김

> n8n UI 커스터마이징은 공식적으로 Enterprise 기능 일부 포함.
> 오픈소스 범위 내 커스터마이징은 환경변수 + 볼륨 마운트 방식으로 진행.

---

## Action Items (우선순위별)

### Phase 1 — 기반 구성 (필수)
- [ ] `docker-compose.yml` + `.env.example` 작성
- [ ] `scripts/setup.sh`, `start.sh`, `stop.sh` 작성
- [ ] 표준 메시지 인터페이스 확정
- [ ] `workflows/core/message-processor.json` 작성
- [ ] `workflows/interfaces/shell.json` 작성
- [ ] `workflows/interfaces/web.json` 작성
- [ ] `workflows/interfaces/telegram.json` 작성
- [ ] CLI 도구 기본 구조 (`run`, `list`, `import`)

### Phase 2 — 확장 기반 (커스텀 노드)
- [ ] `custom-nodes/_template/` 노드 템플릿 작성
- [ ] `n8n-nodes-mcp/` MCP 서버 노드 skeleton
- [ ] `n8n-nodes-internal/` 사내 시스템 노드 skeleton
- [ ] `scripts/install-node.sh` 노드 설치 자동화
- [ ] CLI `node` 명령어 추가

### Phase 3 — 채널 확장
- [ ] `workflows/interfaces/kakao.json` 카카오 봇
- [ ] `workflows/interfaces/slack.json` 슬랙 봇

### Phase 4 — UI 커스터마이징
- [ ] n8n UI 브랜딩 (로고, 색상)
- [ ] 기본 메뉴 구성 최적화
- [ ] 커스텀 테마 적용

---

## 환경변수 목록 (.env.example 기준)

```env
# n8n 기본 설정
N8N_HOST=localhost
N8N_PORT=8090
N8N_PROTOCOL=http
N8N_ENCRYPTION_KEY=your-encryption-key-here

# 인증
N8N_BASIC_AUTH_ACTIVE=true
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=changeme

# 웹훅 URL (외부 접근 시)
WEBHOOK_URL=http://localhost:8090

# 텔레그램
TELEGRAM_BOT_TOKEN=

# 카카오 (추가 예정)
KAKAO_BOT_TOKEN=

# 슬랙 (추가 예정)
SLACK_BOT_TOKEN=
SLACK_SIGNING_SECRET=

# MCP 서버 (추가 예정)
MCP_SERVER_URL=
MCP_SERVER_API_KEY=

# 사내 시스템 (추가 예정)
INTERNAL_SYSTEM_URL=
INTERNAL_SYSTEM_API_KEY=

# UI 설정
N8N_DEFAULT_LOCALE=ko
N8N_PERSONALIZATION_ENABLED=false
EXECUTIONS_DATA_PRUNE=true
EXECUTIONS_DATA_MAX_AGE=336
```

---

## 참고 사항

- n8n 공식 문서: https://docs.n8n.io
- 커스텀 노드 개발: https://docs.n8n.io/integrations/creating-nodes/
- n8n API: http://localhost:8090/api/v1/docs (서버 실행 후 접근)
- 워크플로우 import/export: n8n UI > Settings > Import/Export 또는 CLI 사용
