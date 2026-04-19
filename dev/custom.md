# n8n 커스텀 노드 개발 가이드

> 이 문서는 다른 AI가 이 프로젝트의 커스텀 노드를 신규 생성하거나 수정할 수 있도록
> 구조, 규칙, 패턴, 절차를 명세합니다.

---

## 1. 전체 구조

```
custom-nodes/
├── _template/                        ← 신규 노드 시작점 (복사해서 사용)
├── n8n-nodes-ai-writer/              ← AI 콘텐츠 생성
├── n8n-nodes-data-collector/         ← 공공데이터/웹 크롤링
├── n8n-nodes-telegram-bot/           ← Telegram 봇 트리거/전송
└── n8n-nodes-windows-script/         ← WSL2 경유 Windows 스크립트 실행
```

각 노드 패키지의 내부 구조는 아래를 따릅니다:

```
n8n-nodes-<이름>/
├── nodes/
│   ├── MyNode.node.ts          ← 노드 구현 (필수)
│   └── MyNode.svg              ← 아이콘 (선택, 없으면 기본 아이콘)
├── credentials/
│   └── MyApi.credentials.ts   ← 인증정보 정의 (API Key 등 필요 시)
├── package.json                ← n8n 노드 등록 설정 (필수)
├── tsconfig.json               ← TypeScript 컴파일 설정 (공통 복사)
└── .npmrc                      ← ignore-scripts=true (공통 복사)
```

---

## 2. 신규 노드 만들기 — 단계별 절차

### Step 1: 디렉토리 복사

```bash
cp -r custom-nodes/_template custom-nodes/n8n-nodes-<이름>
cd custom-nodes/n8n-nodes-<이름>
```

### Step 2: package.json 수정

`package.json`에서 아래 3곳을 수정합니다.

```json
{
  "name": "n8n-nodes-<이름>",
  "version": "0.1.0",
  "description": "노드 설명",
  "keywords": ["n8n-community-node-package"],
  "license": "MIT",
  "main": "index.js",
  "scripts": {
    "build": "tsc && npm run copy-assets",
    "copy-assets": "cp nodes/*.svg dist/nodes/ 2>/dev/null || true",
    "dev": "tsc --watch"
  },
  "n8n": {
    "n8nNodesApiVersion": 1,
    "credentials": [
      "dist/credentials/MyApi.credentials.js"   // credentials 파일이 없으면 [] 로 비움
    ],
    "nodes": [
      "dist/nodes/MyNode.node.js"               // 노드가 여럿이면 배열에 추가
    ]
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "n8n-workflow": "*",
    "typescript": "^5.0.0"
  }
}
```

**규칙:**
- `n8n.nodes` 배열: 반드시 `dist/` 경로로 지정 (소스 경로 아님)
- `n8n.credentials` 배열: credentials 파일이 없으면 `[]`
- 외부 npm 패키지가 필요하면 `dependencies`에 추가 후 build 시 자동 포함됨

### Step 3: tsconfig.json 확인

모든 노드가 동일한 tsconfig를 씁니다. `_template/tsconfig.json`을 그대로 복사하면 됩니다.

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "strict": true,
    "esModuleInterop": true,
    "outDir": "dist",
    "rootDir": ".",
    "declaration": true,
    "skipLibCheck": true
  },
  "include": ["nodes/**/*", "credentials/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### Step 4: 노드 파일 작성

`nodes/MyNode.node.ts` 파일을 작성합니다. 아래는 최소 구조입니다:

```typescript
import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeOperationError,
} from 'n8n-workflow';

export class MyNode implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'My Node',          // n8n UI에 표시되는 이름
    name: 'myNode',                  // 내부 식별자 (camelCase, 프로젝트 내 유일해야 함)
    icon: 'file:MyNode.svg',         // SVG 아이콘 (없으면 이 줄 제거)
    group: ['transform'],            // 'input' | 'output' | 'transform' | 'trigger'
    version: 1,
    description: '노드 설명',
    defaults: { name: 'My Node' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [                   // credentials 사용 시 추가, 없으면 이 블록 제거
      { name: 'myApi', required: true }
    ],
    properties: [
      // 노드 파라미터 목록 — 아래 섹션 4 참조
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const myParam = this.getNodeParameter('myParam', i, '') as string;

        // 로직 구현
        const output = { result: myParam };
        results.push({ json: output });

      } catch (error) {
        if (this.continueOnFail()) {
          results.push({ json: { error: (error as Error).message }, pairedItem: i });
        } else {
          throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
        }
      }
    }

    return [results];
  }
}
```

### Step 5: credentials 파일 작성 (필요 시)

`credentials/MyApi.credentials.ts`:

```typescript
import { ICredentialType, INodeProperties } from 'n8n-workflow';

export class MyApi implements ICredentialType {
  name = 'myApi';                    // 노드의 credentials[].name 과 일치해야 함
  displayName = 'My API';
  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
    },
  ];
}
```

### Step 6: 빌드

```bash
cd custom-nodes/n8n-nodes-<이름>
npm install --ignore-scripts
npm run build
```

빌드 결과물은 `dist/` 폴더에 생성됩니다. `.gitignore`에 의해 git 추적에서 제외되므로,
매번 clone 후 또는 소스 변경 후 빌드가 필요합니다.

`scripts/install-node.sh`를 써도 됩니다:

```bash
bash scripts/install-node.sh custom-nodes/n8n-nodes-<이름>
```

이 스크립트는 빌드 후 n8n 컨테이너를 자동으로 재시작합니다.

---

## 3. 기존 노드 수정하기

### 소스 파일 위치

| 노드 | 수정 대상 파일 |
|------|---------------|
| AI Writer | `custom-nodes/n8n-nodes-ai-writer/nodes/AiWriter.node.ts` |
| Telegram 트리거 | `custom-nodes/n8n-nodes-telegram-bot/nodes/TelegramBotTrigger.node.ts` |
| Telegram 전송 | `custom-nodes/n8n-nodes-telegram-bot/nodes/TelegramBotSend.node.ts` |
| Windows Script | `custom-nodes/n8n-nodes-windows-script/nodes/WindowsScript.node.ts` |
| 공공데이터 | `custom-nodes/n8n-nodes-data-collector/nodes/PublicDataFetcher.node.ts` |
| 웹 크롤러 | `custom-nodes/n8n-nodes-data-collector/nodes/WebCrawler.node.ts` |

### 수정 → 반영 절차

```bash
# 1. 소스 파일 수정

# 2. 해당 노드 재빌드
cd custom-nodes/n8n-nodes-<이름>
npm run build

# 3. n8n 컨테이너 재시작 (볼륨 마운트로 자동 인식)
cd ../../
docker compose restart n8n
# 또는
sudo docker compose restart n8n
```

n8n은 시작 시 `custom-nodes/` 디렉토리를 스캔하므로, 재시작만으로 변경이 반영됩니다.

---

## 4. 노드 파라미터 타입 레퍼런스

`properties` 배열에 들어가는 각 파라미터의 타입별 예시입니다.

### string

```typescript
{
  displayName: '텍스트 입력',
  name: 'myText',
  type: 'string',
  default: '',
  placeholder: '값을 입력하세요',
  description: '설명',
}
```

### number

```typescript
{
  displayName: '숫자',
  name: 'myNumber',
  type: 'number',
  default: 10,
  typeOptions: { minValue: 1, maxValue: 100 },
}
```

### boolean

```typescript
{
  displayName: '활성화',
  name: 'myBool',
  type: 'boolean',
  default: false,
}
```

### options (드롭다운)

```typescript
{
  displayName: '모드 선택',
  name: 'myMode',
  type: 'options',
  options: [
    { name: '옵션 A', value: 'a' },
    { name: '옵션 B', value: 'b' },
  ],
  default: 'a',
}
```

### multiOptions (다중 선택)

```typescript
{
  displayName: '타입 선택',
  name: 'myTypes',
  type: 'multiOptions',
  options: [
    { name: '타입 1', value: 'type1' },
    { name: '타입 2', value: 'type2' },
  ],
  default: ['type1'],
}
```

### json (JSON 입력)

```typescript
{
  displayName: 'JSON 데이터',
  name: 'myJson',
  type: 'json',
  default: '{}',
}
```

### fixedCollection (구조화된 반복 입력)

```typescript
{
  displayName: '헤더 목록',
  name: 'headers',
  type: 'fixedCollection',
  typeOptions: { multipleValues: true },
  default: {},
  options: [
    {
      name: 'header',
      displayName: '헤더',
      values: [
        { displayName: 'Key', name: 'key', type: 'string', default: '' },
        { displayName: 'Value', name: 'value', type: 'string', default: '' },
      ],
    },
  ],
}
```

파라미터 값 읽기:
```typescript
const headers = this.getNodeParameter('headers.header', i, []) as Array<{key: string; value: string}>;
```

### 조건부 표시 (displayOptions)

다른 파라미터 값에 따라 파라미터를 보이거나 숨깁니다:

```typescript
{
  displayName: '파일 경로',
  name: 'filePath',
  type: 'string',
  default: '',
  displayOptions: {
    show: {
      myMode: ['file'],   // myMode 가 'file' 일 때만 표시
    },
  },
}
```

---

## 5. execute 함수에서 자주 쓰는 API

### 파라미터 읽기

```typescript
// 단순 값
const text = this.getNodeParameter('myText', i, '') as string;
const num  = this.getNodeParameter('myNumber', i, 0) as number;
const flag = this.getNodeParameter('myBool', i, false) as boolean;

// 이전 노드 데이터
const inputJson = items[i].json;
const fieldValue = inputJson['fieldName'] as string;
```

### HTTP 요청

n8n 내장 HTTP 헬퍼를 씁니다 (node-fetch 설치 불필요):

```typescript
import { IHttpRequestOptions } from 'n8n-workflow';

const options: IHttpRequestOptions = {
  method: 'POST',
  url: 'https://api.example.com/endpoint',
  headers: { 'Content-Type': 'application/json' },
  body: { key: 'value' },
  json: true,
};
const response = await this.helpers.httpRequest(options);
```

### credentials 읽기

```typescript
const creds = await this.getCredentials('myApi') as { apiKey: string };
const apiKey = creds.apiKey;
```

### 에러 처리 패턴

```typescript
try {
  // 로직
} catch (error) {
  if (this.continueOnFail()) {
    // 에러를 출력 데이터에 포함하고 다음 항목 계속
    results.push({ json: { error: (error as Error).message }, pairedItem: i });
  } else {
    // 워크플로우 실행 중단
    throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
  }
}
```

---

## 6. 트리거 노드 만들기 (폴링 방식)

일반 execute 노드 대신 주기적으로 외부를 폴링하는 트리거 노드는 `poll` 메서드를 씁니다.
`TelegramBotTrigger`가 실제 구현 예입니다.

```typescript
import {
  IPollFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow';

export class MyTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'My Trigger',
    name: 'myTrigger',
    group: ['trigger'],
    version: 1,
    description: '폴링 트리거',
    defaults: { name: 'My Trigger' },
    inputs: [],
    outputs: ['main'],
    polling: true,           // 폴링 트리거 표시
    properties: [],
  };

  async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
    // 마지막 실행 시각 저장/읽기 (중복 방지)
    const webhookData = this.getWorkflowStaticData('node');
    const lastId = (webhookData.lastId as number) || 0;

    // 외부 API 폴링
    const newItems = await fetchNewItems(lastId);

    if (newItems.length === 0) return null;   // null 반환 시 워크플로우 미실행

    // 마지막 ID 갱신
    webhookData.lastId = newItems[newItems.length - 1].id;

    return [newItems.map(item => ({ json: item }))];
  }
}
```

---

## 7. 기존 노드 주요 수정 지점

### AI Writer — 새 AI 제공자 추가

파일: `custom-nodes/n8n-nodes-ai-writer/nodes/AiWriter.node.ts`

1. `provider` options 배열에 항목 추가
2. `model` options 배열에 항목 추가 (displayOptions로 해당 provider일 때만 표시)
3. `execute` 내 provider 분기에 새 호출 함수 추가

### AI Writer — 새 task 추가

1. `task` options 배열에 항목 추가
2. `buildMessages` 함수에 분기 추가
3. task 전용 파라미터는 `displayOptions: { show: { task: ['newTask'] } }` 로 조건부 표시

### Telegram Bot — 새 operation 추가

파일: `custom-nodes/n8n-nodes-telegram-bot/nodes/TelegramBotSend.node.ts`

1. `operation` options 배열에 항목 추가
2. 해당 operation 전용 파라미터 추가 (displayOptions 조건부 표시)
3. `execute` 내 operation 분기에 Telegram API 호출 추가

### Windows Script — 새 스크립트 타입 추가

파일: `custom-nodes/n8n-nodes-windows-script/nodes/WindowsScript.node.ts`

1. `scriptType` options 배열에 항목 추가
2. `SCRIPT_SERVER_DIR/server.js`의 `EXECUTABLES` 맵과 `buildCommand` 함수에 타입 처리 추가

---

## 8. 전체 파일 체크리스트 (신규 노드)

새 노드를 만들 때 생성하거나 수정해야 하는 파일 목록입니다.

| 파일 | 작업 | 필수 |
|------|------|------|
| `custom-nodes/n8n-nodes-<이름>/package.json` | name, description, n8n.nodes, n8n.credentials 수정 | ✅ |
| `custom-nodes/n8n-nodes-<이름>/tsconfig.json` | _template에서 그대로 복사 | ✅ |
| `custom-nodes/n8n-nodes-<이름>/.npmrc` | _template에서 그대로 복사 | ✅ |
| `custom-nodes/n8n-nodes-<이름>/nodes/MyNode.node.ts` | 노드 구현 | ✅ |
| `custom-nodes/n8n-nodes-<이름>/nodes/MyNode.svg` | 아이콘 | ❌ 선택 |
| `custom-nodes/n8n-nodes-<이름>/credentials/MyApi.credentials.ts` | 인증정보 정의 | 조건부 |

노드 파일 작성 후 반드시 `package.json`의 `n8n.nodes` 배열에 `dist/nodes/MyNode.node.js` 경로를 등록해야 n8n이 인식합니다.

---

## 9. 빌드 및 배포 요약

```bash
# 신규 또는 수정된 노드 빌드 + n8n 재시작 (원스텝)
bash scripts/install-node.sh custom-nodes/n8n-nodes-<이름>

# 전체 노드 일괄 빌드 (setup.sh가 자동 처리)
bash scripts/setup.sh

# n8n만 재시작
docker compose restart n8n
```

빌드된 `dist/` 폴더는 git에 포함되지 않으므로 (`custom-nodes/*/dist/` gitignore),
clone 후 첫 실행 시 `bash scripts/setup.sh` 로 전체 빌드를 먼저 진행해야 합니다.
