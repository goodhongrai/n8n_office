# n8n 커스텀 노드 개발 현황

> 작성일: 2026-04-18  
> 목적: 생성된 커스텀 노드 목록, 위치, 구현 방법 요약

---

## 생성된 커스텀 노드

### 1. Telegram Bot 노드 (`n8n-nodes-telegram-bot`)

**위치:** `custom-nodes/n8n-nodes-telegram-bot/`

| 파일 | 설명 |
|------|------|
| `nodes/TelegramBotTrigger.node.ts` | Telegram Bot API 폴링 트리거 |
| `nodes/TelegramBotSend.node.ts` | 메시지/사진/문서 전송 |
| `credentials/TelegramBotApi.credentials.ts` | Bot Token 인증 정보 |

#### TelegramBotTrigger 노드
- **동작 방식:** Telegram `getUpdates` API 폴링 (Webhook 설정 불필요)
- **기능:**
  - 수신 업데이트 타입 선택 (message, callback_query, channel_post, edited_message)
  - 표준 메시지 포맷 자동 변환 (`source/user_id/session_id/input/metadata`)
  - 명령어 접두사 필터 (`/start`, `/help` 등)
  - 마지막 update_id를 static data에 저장하여 중복 수신 방지
- **설정:**
  1. @BotFather 에서 봇 생성 → Bot Token 발급
  2. n8n Credentials > Add Credential > "Telegram Bot API" 추가
  3. 워크플로우에 "Telegram Bot Trigger" 노드 추가

#### Telegram Bot 설정 방법 (처음부터)
```
1. Telegram에서 @BotFather 검색
2. /newbot 명령 입력
3. 봇 이름 입력 (예: MyAutomationBot)
4. 봇 username 입력 (예: my_automation_bot) — _bot으로 끝나야 함
5. 발급된 Token을 복사 (예: 7123456789:AAFxxxxxxxxxxx)
6. .env 파일에 TELEGRAM_BOT_TOKEN=<token> 설정
7. n8n UI > Credentials > New > Telegram Bot API > Bot Token 입력
```

---

### 2. Windows Script 노드 (`n8n-nodes-windows-script`)

**위치:** `custom-nodes/n8n-nodes-windows-script/`

| 파일 | 설명 |
|------|------|
| `nodes/WindowsScript.node.ts` | Windows 스크립트 실행 노드 |

#### 동작 방식
Docker 내 n8n은 Windows 명령을 직접 실행할 수 없으므로, WSL2 호스트에서 실행되는 별도 HTTP 서비스를 경유합니다.

```
n8n Docker → HTTP POST → WSL2 호스트 Script Server → cmd.exe/powershell.exe → 결과 반환
```

#### Script Executor 서비스 설정
```bash
# WSL2 터미널에서 실행
cd /mnt/d/myspace/n8n/scripts/windows-script-server
node server.js

# 백그라운드 실행
npm run start:bg

# 상태 확인
curl http://localhost:9999/health
```

- **서비스 URL:** `http://host.docker.internal:9999` (노드 기본값)
- **포트 변경:** `SCRIPT_SERVER_PORT=8888 node server.js`
- `docker-compose.yml`에 `extra_hosts: host.docker.internal:host-gateway` 추가 완료

#### 지원 스크립트 타입
| 타입 | 실행파일 |
|------|---------|
| PowerShell | `powershell.exe -EncodedCommand` (한글 깨짐 방지) |
| CMD | `cmd.exe /c` |
| VBScript | `cscript.exe //NoLogo` |

#### 실행 모드
- **인라인:** 노드에서 직접 스크립트 코드 입력
- **파일 경로:** Windows 파일 경로 입력 (예: `C:\scripts\collect.ps1`)

---

### 3. AI Writer 노드 (`n8n-nodes-ai-writer`)

**위치:** `custom-nodes/n8n-nodes-ai-writer/`

| 파일 | 설명 |
|------|------|
| `nodes/AiWriter.node.ts` | AI 콘텐츠 생성 노드 |
| `credentials/AiProviderApi.credentials.ts` | AI 제공자 API Key 인증 |

#### 지원 AI 제공자 및 무료 모델 현황

| 제공자 | 무료 여부 | 추천 모델 | 비고 |
|--------|----------|----------|------|
| **Groq** | ✅ 무료 티어 | `llama-3.3-70b-versatile` | 분당 30 요청, 가장 빠름 |
| **Groq** | ✅ 무료 티어 | `gemma2-9b-it` | Google Gemma 모델 |
| **Google Gemini** | ✅ 무료 티어 | `gemini-1.5-flash` | 분당 15 요청 |
| **Ollama (로컬)** | ✅ 완전 무료 | `llama3.2`, `qwen2.5` 등 | GPU/CPU 자체 실행 |
| **OpenAI** | ❌ 유료 | `gpt-4o-mini` | $0.15/1M tokens, 신규 $5 크레딧 |

> **결론:** OpenAI API는 유료입니다. 무료 대안으로 **Groq**(권장, 빠르고 강력)이나 **Gemini** 사용을 권장합니다.

#### API Key 발급 방법
- **Groq 무료:** [console.groq.com](https://console.groq.com) → API Keys → Create
- **Gemini 무료:** [aistudio.google.com](https://aistudio.google.com) → Get API Key
- **Ollama 로컬:** WSL2에 Ollama 설치 후 사용 (API Key 불필요, 빈 값 입력)

#### 지원 작업 (Tasks)
| 작업 | 설명 |
|------|------|
| 자유 생성 | 사용자 정의 시스템/사용자 프롬프트 |
| 블로그 포스트 | 주제 + 스타일 선택으로 블로그 글 생성 |
| 소셜 미디어 포스트 | 인스타그램/트위터/네이버/티스토리용 |
| 뉴스 요약 | 텍스트 요약 (3문장/1단락/3단락) |
| 데이터 분석 리포트 | JSON/텍스트 데이터 기반 리포트 |
| 번역 | 한/영/일/중 번역 |

---

### 4. Data Collector 노드 (`n8n-nodes-data-collector`)

**위치:** `custom-nodes/n8n-nodes-data-collector/`

| 파일 | 설명 |
|------|------|
| `nodes/PublicDataFetcher.node.ts` | 공공데이터 API 수집 |
| `nodes/WebCrawler.node.ts` | 웹 크롤링 |
| `credentials/PublicDataApi.credentials.ts` | 공공데이터 서비스키 |

#### PublicDataFetcher 노드
- **목적:** 한국 공공데이터포털(data.go.kr) 및 공공 Open API 호출
- **기능:**
  - 서비스키 자동 파라미터 추가 (인코딩/디코딩 선택)
  - JSON/XML 응답 처리 (XML은 자동으로 JSON 변환)
  - 페이지네이션 자동 처리 (totalCount 기반)
  - 데이터 경로 설정 (예: `response.body.items.item`)

#### WebCrawler 노드
- **목적:** 정적 HTML 웹페이지에서 데이터 추출
- **제약:** SPA(React/Vue 등) 동적 렌더링 페이지 지원 안 함 (정적 HTML만)
- **추출 방식:**
  - **HTML 태그 기반:** 태그명 + 속성(text/href/src/content) 선택
  - **정규식(Regex):** 커스텀 패턴으로 추출
  - **텍스트 사이(Between):** 시작/끝 문자열 사이 텍스트 추출
- **기능:**
  - 다중 추출 (배열 반환)
  - 요청 간격 설정 (서버 부하 방지)
  - User-Agent 커스터마이징
  - 한글 인코딩 지원 (UTF-8/EUC-KR)

---

## 노드 빌드 및 설치 방법

```bash
# 개별 노드 빌드 (예: telegram-bot)
cd custom-nodes/n8n-nodes-telegram-bot
npm install
npm run build

# 전체 노드 한번에 빌드
for dir in custom-nodes/n8n-nodes-*/; do
  if [ -f "$dir/package.json" ] && [ "$dir" != "custom-nodes/_template/" ]; then
    echo "Building: $dir"
    (cd "$dir" && npm install && npm run build)
  fi
done

# n8n 재시작 (빌드 후 적용)
docker-compose restart n8n
```

---

## 미흡한 구현 사항 (TODO)

### 우선순위 높음
- [ ] **WebCrawler**: 현재 CSS 선택자 미지원. 태그명/정규식 기반만 지원. `cheerio` 라이브러리 추가 후 CSS 선택자 지원 필요.
- [ ] **TelegramBotTrigger**: 폴링 간격 설정 옵션 없음. n8n의 `pollTimes` 설정 활용 필요.
- [ ] **WindowsScript**: 한글(EUC-KR) 출력 처리가 완전하지 않음. iconv-lite 라이브러리 추가 고려.
- [ ] **AiWriter**: 스트리밍 응답 미지원. 긴 콘텐츠 생성 시 타임아웃 발생 가능.

### 우선순위 중간
- [ ] **특정 사이트 콘텐츠 업로드 노드**: 미구현. 사이트별 API 또는 폼 전송 로직 필요.
  - 네이버 블로그, 티스토리, 워드프레스 등 각 플랫폼별 노드 필요
- [ ] **n8n-nodes-telegram-bot**: 인라인 키보드(버튼) 전송 기능 미구현.
- [ ] **PublicDataFetcher**: XML 파싱이 간단한 정규식 기반. 복잡한 중첩 XML 처리 한계.

### 우선순위 낮음
- [ ] 모든 노드에 단위 테스트 미작성
- [ ] 노드 아이콘(SVG) 더 정교한 디자인 필요
- [ ] 노드 빌드 자동화 스크립트(`scripts/build-all-nodes.sh`) 미작성

---

## 관련 워크플로우

| 파일 | 설명 |
|------|------|
| `workflows/interfaces/telegram.json` | Telegram 인터페이스 (빌트인 노드 사용) |
| `workflows/interfaces/web.json` | Web Webhook 인터페이스 |
| `workflows/interfaces/shell.json` | Shell CLI 인터페이스 |
| `workflows/core/message-processor.json` | 핵심 메시지 처리 |

---

## 디렉토리 구조 (추가된 파일)

```
custom-nodes/
├── n8n-nodes-telegram-bot/
│   ├── package.json
│   ├── tsconfig.json
│   ├── credentials/
│   │   └── TelegramBotApi.credentials.ts   ← Bot Token 인증
│   └── nodes/
│       ├── TelegramBotTrigger.node.ts       ← 폴링 트리거
│       ├── TelegramBotSend.node.ts          ← 메시지 전송
│       └── TelegramBot.svg
├── n8n-nodes-windows-script/
│   ├── package.json
│   ├── tsconfig.json
│   └── nodes/
│       ├── WindowsScript.node.ts            ← WSL2 경유 스크립트 실행
│       └── WindowsScript.svg
├── n8n-nodes-ai-writer/
│   ├── package.json
│   ├── tsconfig.json
│   ├── credentials/
│   │   └── AiProviderApi.credentials.ts     ← AI 제공자 API Key
│   └── nodes/
│       ├── AiWriter.node.ts                 ← 콘텐츠 생성 (Groq/Gemini/OpenAI)
│       └── AiWriter.svg
└── n8n-nodes-data-collector/
    ├── package.json
    ├── tsconfig.json
    ├── credentials/
    │   └── PublicDataApi.credentials.ts     ← 공공데이터 서비스키
    └── nodes/
        ├── PublicDataFetcher.node.ts        ← 공공API 수집
        ├── WebCrawler.node.ts               ← 웹 크롤링
        └── DataCollector.svg

scripts/
└── windows-script-server/
    ├── package.json
    └── server.js                            ← WSL2 호스트 스크립트 실행 서비스
```
