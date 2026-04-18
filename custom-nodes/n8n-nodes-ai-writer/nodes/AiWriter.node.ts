import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

type ChatMessage = { role: string; content: string };

function buildMessages(task: string, params: Record<string, string>): ChatMessage[] {
  if (task === 'freeform') {
    return [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ];
  }
  if (task === 'blog') {
    return [
      { role: 'system', content: '당신은 전문 블로그 작가입니다. SEO에 최적화된 양질의 블로그 포스트를 작성합니다.' },
      { role: 'user', content: `주제: "${params.blogTopic}"\n스타일: ${params.blogStyle}\n\n위 주제로 한국어 블로그 포스트를 작성해주세요. 제목, 소제목, 본문을 포함하여 구조적으로 작성해주세요.` },
    ];
  }
  if (task === 'social') {
    const limits: Record<string, string> = {
      instagram: '최대 2200자, 해시태그 포함',
      twitter: '최대 280자',
      naver: '네이버 블로그 스타일, 친근한 톤',
      tistory: '티스토리 포스팅 스타일',
    };
    return [
      { role: 'system', content: '당신은 소셜 미디어 마케터입니다.' },
      { role: 'user', content: `플랫폼: ${params.socialPlatform} (${limits[params.socialPlatform] || ''})\n주제: ${params.socialTopic}\n\n위 플랫폼에 최적화된 포스트를 한국어로 작성해주세요.` },
    ];
  }
  if (task === 'summary') {
    const lengthMap: Record<string, string> = { short: '3문장 이내로', medium: '1단락(5~7문장)으로', detailed: '3단락으로 나누어' };
    return [
      { role: 'system', content: '당신은 전문 편집자입니다.' },
      { role: 'user', content: `다음 텍스트를 ${lengthMap[params.summaryLength]} 한국어로 요약해주세요:\n\n${params.summaryText}` },
    ];
  }
  if (task === 'report') {
    return [
      { role: 'system', content: '당신은 데이터 분석가입니다.' },
      { role: 'user', content: `다음 데이터를 분석하여 한국어로 리포트를 작성해주세요:\n\n${params.reportData}` },
    ];
  }
  if (task === 'translate') {
    return [
      { role: 'system', content: '당신은 전문 번역가입니다. 자연스러운 번역을 제공합니다.' },
      { role: 'user', content: `다음 텍스트를 ${params.targetLanguage}로 번역해주세요:\n\n${params.translateText}` },
    ];
  }
  return [{ role: 'user', content: '' }];
}

async function callOpenAI(
  helpers: IExecuteFunctions['helpers'],
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
): Promise<string> {
  const response = (await helpers.request({
    method: 'POST',
    url: `${baseUrl}/chat/completions`,
    headers: { Authorization: `Bearer ${apiKey}` },
    body: { model, messages, temperature, max_tokens: maxTokens },
    json: true,
  })) as IDataObject;

  const choices = response.choices as IDataObject[];
  const message = choices[0]?.message as IDataObject;
  return (message?.content as string) || '';
}

async function callGemini(
  helpers: IExecuteFunctions['helpers'],
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
): Promise<string> {
  const systemMsg = messages.find((m) => m.role === 'system');
  const userMessages = messages.filter((m) => m.role !== 'system');

  const contents = userMessages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const body: IDataObject = {
    contents,
    generationConfig: { temperature, maxOutputTokens: maxTokens },
  };
  if (systemMsg) {
    body.systemInstruction = { parts: [{ text: systemMsg.content }] };
  }

  const response = (await helpers.request({
    method: 'POST',
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    body,
    json: true,
  })) as IDataObject;

  const candidates = response.candidates as IDataObject[];
  const content = candidates[0]?.content as IDataObject;
  const parts = content?.parts as IDataObject[];
  return (parts?.[0]?.text as string) || '';
}

export class AiWriter implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'AI Writer',
    name: 'aiWriter',
    icon: 'file:AiWriter.svg',
    group: ['transform'],
    version: 1,
    description: 'OpenAI, Groq(무료), Google Gemini(무료)를 이용하여 AI 콘텐츠를 생성합니다.',
    defaults: { name: 'AI Writer' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'aiProviderApi', required: true }],
    properties: [
      {
        displayName: 'Groq 모델',
        name: 'groqModel',
        type: 'options',
        options: [
          { name: 'Llama 3.3 70B (추천)', value: 'llama-3.3-70b-versatile' },
          { name: 'Llama 3.1 8B', value: 'llama-3.1-8b-instant' },
          { name: 'Gemma 2 9B', value: 'gemma2-9b-it' },
          { name: 'Mixtral 8x7B', value: 'mixtral-8x7b-32768' },
        ],
        default: 'llama-3.3-70b-versatile',
        displayOptions: { show: { '/credentials.aiProviderApi.provider': ['groq'] } },
      },
      {
        displayName: 'Gemini 모델',
        name: 'geminiModel',
        type: 'options',
        options: [
          { name: 'Gemini 2.5 Flash (무료 5 RPM)', value: 'gemini-2.5-flash' },
          { name: 'Gemini 2.5 Flash Lite (무료 10 RPM)', value: 'gemini-2.5-flash-lite' },
          { name: 'Gemini 3.1 Flash Lite (무료 15 RPM)', value: 'gemini-3.1-flash-lite' },
          { name: 'Gemini 3 Flash (무료 5 RPM)', value: 'gemini-3-flash' },
          { name: 'Gemini 2.5 Pro (유료)', value: 'gemini-2.5-pro' },
        ],
        default: 'gemini-2.5-flash',
        displayOptions: { show: { '/credentials.aiProviderApi.provider': ['gemini'] } },
      },
      {
        displayName: 'OpenAI 모델',
        name: 'openaiModel',
        type: 'options',
        options: [
          { name: 'GPT-4o Mini', value: 'gpt-4o-mini' },
          { name: 'GPT-4o', value: 'gpt-4o' },
          { name: 'GPT-4 Turbo', value: 'gpt-4-turbo' },
          { name: 'GPT-3.5 Turbo', value: 'gpt-3.5-turbo' },
        ],
        default: 'gpt-4o-mini',
        displayOptions: { show: { '/credentials.aiProviderApi.provider': ['openai'] } },
      },
      {
        displayName: '커스텀 모델명',
        name: 'customModel',
        type: 'string',
        default: '',
        placeholder: 'llama3, mistral 등',
        displayOptions: { show: { '/credentials.aiProviderApi.provider': ['custom'] } },
      },
      {
        displayName: '작업',
        name: 'task',
        type: 'options',
        options: [
          { name: '자유 생성', value: 'freeform', description: '사용자 정의 프롬프트로 생성' },
          { name: '블로그 포스트', value: 'blog', description: '주제 기반 블로그 글 작성' },
          { name: '소셜 미디어 포스트', value: 'social', description: '짧은 소셜 미디어용 글' },
          { name: '뉴스 요약', value: 'summary', description: '긴 텍스트를 요약' },
          { name: '데이터 분석 리포트', value: 'report', description: '데이터 기반 분석 리포트' },
          { name: '번역', value: 'translate', description: '텍스트 번역' },
        ],
        default: 'freeform',
      },
      {
        displayName: '시스템 프롬프트',
        name: 'systemPrompt',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '당신은 전문 콘텐츠 작가입니다. 명확하고 engaging한 내용을 한국어로 작성합니다.',
        displayOptions: { show: { task: ['freeform'] } },
      },
      {
        displayName: '사용자 프롬프트',
        name: 'userPrompt',
        type: 'string',
        typeOptions: { rows: 5 },
        default: '',
        required: true,
        description: '생성할 내용에 대한 지시사항. 이전 노드 데이터: {{$json.input.content}}',
        displayOptions: { show: { task: ['freeform'] } },
      },
      {
        displayName: '블로그 주제',
        name: 'blogTopic',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { task: ['blog'] } },
      },
      {
        displayName: '블로그 스타일',
        name: 'blogStyle',
        type: 'options',
        options: [
          { name: '정보성 (informational)', value: 'informational' },
          { name: '스토리텔링 (storytelling)', value: 'storytelling' },
          { name: '리스티클 (listicle)', value: 'listicle' },
          { name: '튜토리얼 (how-to)', value: 'howto' },
        ],
        default: 'informational',
        displayOptions: { show: { task: ['blog'] } },
      },
      {
        displayName: '소셜 미디어 플랫폼',
        name: 'socialPlatform',
        type: 'options',
        options: [
          { name: '인스타그램', value: 'instagram' },
          { name: '트위터/X', value: 'twitter' },
          { name: '네이버 블로그', value: 'naver' },
          { name: '티스토리', value: 'tistory' },
        ],
        default: 'instagram',
        displayOptions: { show: { task: ['social'] } },
      },
      {
        displayName: '소셜 미디어 주제/제품',
        name: 'socialTopic',
        type: 'string',
        default: '',
        displayOptions: { show: { task: ['social'] } },
      },
      {
        displayName: '요약할 텍스트',
        name: 'summaryText',
        type: 'string',
        typeOptions: { rows: 6 },
        default: '',
        description: '요약할 원문. 이전 노드 데이터: {{$json.content}}',
        displayOptions: { show: { task: ['summary'] } },
      },
      {
        displayName: '요약 길이',
        name: 'summaryLength',
        type: 'options',
        options: [
          { name: '짧게 (3문장)', value: 'short' },
          { name: '보통 (1단락)', value: 'medium' },
          { name: '상세 (3단락)', value: 'detailed' },
        ],
        default: 'medium',
        displayOptions: { show: { task: ['summary'] } },
      },
      {
        displayName: '리포트용 데이터',
        name: 'reportData',
        type: 'string',
        typeOptions: { rows: 5 },
        default: '',
        description: 'JSON 또는 텍스트 형식의 데이터. 이전 노드 데이터: {{JSON.stringify($json)}}',
        displayOptions: { show: { task: ['report'] } },
      },
      {
        displayName: '번역할 텍스트',
        name: 'translateText',
        type: 'string',
        typeOptions: { rows: 4 },
        default: '',
        displayOptions: { show: { task: ['translate'] } },
      },
      {
        displayName: '번역 대상 언어',
        name: 'targetLanguage',
        type: 'options',
        options: [
          { name: '한국어', value: '한국어' },
          { name: '영어', value: 'English' },
          { name: '일본어', value: '日本語' },
          { name: '중국어 (간체)', value: '中文(简体)' },
        ],
        default: '한국어',
        displayOptions: { show: { task: ['translate'] } },
      },
      {
        displayName: '온도 (Temperature)',
        name: 'temperature',
        type: 'number',
        typeOptions: { minValue: 0, maxValue: 2, numberStepSize: 0.1 },
        default: 0.7,
        description: '창의성 수준. 0(일관적) ~ 2(창의적)',
      },
      {
        displayName: '최대 토큰 수',
        name: 'maxTokens',
        type: 'number',
        default: 1000,
        description: '생성할 최대 토큰 수',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const credentials = (await this.getCredentials('aiProviderApi')) as {
      provider: string;
      apiKey: string;
      baseUrl?: string;
    };

    const { provider, apiKey, baseUrl: credBaseUrl } = credentials;
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const modelParamMap: Record<string, string> = {
          groq: 'groqModel',
          gemini: 'geminiModel',
          openai: 'openaiModel',
          custom: 'customModel',
        };
        const model = this.getNodeParameter(modelParamMap[provider] || 'groqModel', i) as string;
        const task = this.getNodeParameter('task', i) as string;
        const temperature = this.getNodeParameter('temperature', i, 0.7) as number;
        const maxTokens = this.getNodeParameter('maxTokens', i, 1000) as number;

        const taskParams: Record<string, string> = {
          systemPrompt: task === 'freeform' ? (this.getNodeParameter('systemPrompt', i, '') as string) : '',
          userPrompt: task === 'freeform' ? (this.getNodeParameter('userPrompt', i, '') as string) : '',
          blogTopic: task === 'blog' ? (this.getNodeParameter('blogTopic', i, '') as string) : '',
          blogStyle: task === 'blog' ? (this.getNodeParameter('blogStyle', i, '') as string) : '',
          socialPlatform: task === 'social' ? (this.getNodeParameter('socialPlatform', i, '') as string) : '',
          socialTopic: task === 'social' ? (this.getNodeParameter('socialTopic', i, '') as string) : '',
          summaryText: task === 'summary' ? (this.getNodeParameter('summaryText', i, '') as string) : '',
          summaryLength: task === 'summary' ? (this.getNodeParameter('summaryLength', i, '') as string) : '',
          reportData: task === 'report' ? (this.getNodeParameter('reportData', i, '') as string) : '',
          translateText: task === 'translate' ? (this.getNodeParameter('translateText', i, '') as string) : '',
          targetLanguage: task === 'translate' ? (this.getNodeParameter('targetLanguage', i, '') as string) : '',
        };

        const messages = buildMessages(task, taskParams);
        let generatedText = '';
        let providerUsed = provider;

        if (provider === 'openai') {
          generatedText = await callOpenAI(this.helpers, 'https://api.openai.com/v1', apiKey, model, messages, temperature, maxTokens);
        } else if (provider === 'groq') {
          generatedText = await callOpenAI(this.helpers, 'https://api.groq.com/openai/v1', apiKey, model, messages, temperature, maxTokens);
        } else if (provider === 'gemini') {
          generatedText = await callGemini(this.helpers, apiKey, model, messages, temperature, maxTokens);
        } else if (provider === 'custom') {
          generatedText = await callOpenAI(this.helpers, credBaseUrl || 'http://localhost:11434/v1', apiKey, model, messages, temperature, maxTokens);
          providerUsed = 'custom (OpenAI-compatible)';
        }

        results.push({
          json: {
            content: generatedText,
            task,
            model,
            provider: providerUsed,
            characterCount: generatedText.length,
            timestamp: new Date().toISOString(),
          },
        });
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
