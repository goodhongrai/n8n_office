import { ICredentialType, INodeProperties } from 'n8n-workflow';

export class AiProviderApi implements ICredentialType {
  name = 'aiProviderApi';
  displayName = 'AI Provider API Key';
  properties: INodeProperties[] = [
    {
      displayName: '제공자 (Provider)',
      name: 'provider',
      type: 'options',
      options: [
        {
          name: 'OpenAI (유료 — gpt-4o-mini 등)',
          value: 'openai',
        },
        {
          name: 'Groq (무료 — Llama3, Mixtral)',
          value: 'groq',
        },
        {
          name: 'Google Gemini (무료 — gemini-1.5-flash)',
          value: 'gemini',
        },
        {
          name: 'OpenAI 호환 엔드포인트 (Ollama 등)',
          value: 'custom',
        },
      ],
      default: 'groq',
    },
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      description: '선택한 제공자의 API 키. Groq: console.groq.com, Gemini: aistudio.google.com',
    },
    {
      displayName: '커스텀 Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'http://localhost:11434/v1',
      description: 'OpenAI 호환 엔드포인트 선택 시 사용 (Ollama: http://localhost:11434/v1)',
      displayOptions: {
        show: { provider: ['custom'] },
      },
    },
  ];
}
