import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

function cleanHtml(str: string): string {
  return str.replace(/<[^>]+>/g, '').trim();
}

function extractByTag(html: string, tag: string, attribute: string, multiple: boolean): string | string[] {
  if (attribute === 'text') {
    const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi');
    const matches: string[] = [];
    let m;
    while ((m = pattern.exec(html)) !== null) {
      const text = cleanHtml(m[1]).replace(/\s+/g, ' ').trim();
      if (text) matches.push(text);
      if (!multiple) break;
    }
    return multiple ? matches : (matches[0] || '');
  }
  const attrPattern = new RegExp(`<${tag}(?:[^>]*?\\s${attribute}=["']([^"']*)["'][^>]*)`, 'gi');
  const matches: string[] = [];
  let m;
  while ((m = attrPattern.exec(html)) !== null) {
    if (m[1]) matches.push(m[1]);
    if (!multiple) break;
  }
  return multiple ? matches : (matches[0] || '');
}

function extractByRegex(html: string, pattern: string, multiple: boolean): string | string[] {
  const regex = new RegExp(pattern, 'g');
  const matches: string[] = [];
  let m;
  while ((m = regex.exec(html)) !== null) {
    matches.push(m[1] !== undefined ? m[1] : m[0]);
    if (!multiple) break;
  }
  return multiple ? matches : (matches[0] || '');
}

function extractBetween(html: string, start: string, end: string, multiple: boolean): string | string[] {
  const results: string[] = [];
  let searchFrom = 0;
  while (true) {
    const startIdx = html.indexOf(start, searchFrom);
    if (startIdx === -1) break;
    const contentStart = startIdx + start.length;
    const endIdx = html.indexOf(end, contentStart);
    if (endIdx === -1) break;
    results.push(html.slice(contentStart, endIdx).trim());
    searchFrom = endIdx + end.length;
    if (!multiple) break;
  }
  return multiple ? results : (results[0] || '');
}

export class WebCrawler implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Web Crawler',
    name: 'webCrawler',
    icon: 'file:DataCollector.svg',
    group: ['input'],
    version: 1,
    description: '웹페이지에서 데이터를 추출합니다. 정적 HTML 페이지 지원 (SPA 미지원).',
    defaults: { name: 'Web Crawler' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: '대상 URL',
        name: 'targetUrl',
        type: 'string',
        default: '',
        required: true,
        description: '크롤링할 웹페이지 URL. 동적 변수 가능: {{$json.url}}',
      },
      {
        displayName: 'User-Agent',
        name: 'userAgent',
        type: 'string',
        default: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      {
        displayName: '추출 규칙',
        name: 'extractionRules',
        type: 'fixedCollection',
        typeOptions: { multipleValues: true },
        default: { rules: [{ fieldName: 'title', patternType: 'tag', selector: 'title', attribute: 'text', multiple: false }] },
        options: [
          {
            name: 'rules',
            displayName: '추출 규칙',
            values: [
              { displayName: '필드명', name: 'fieldName', type: 'string', default: '' },
              {
                displayName: '패턴 타입',
                name: 'patternType',
                type: 'options',
                options: [
                  { name: 'HTML 태그', value: 'tag' },
                  { name: '정규식 (Regex)', value: 'regex' },
                  { name: '텍스트 사이 (Between)', value: 'between' },
                ],
                default: 'tag',
              },
              { displayName: '태그명', name: 'selector', type: 'string', default: 'title', displayOptions: { show: { patternType: ['tag'] } } },
              {
                displayName: '속성',
                name: 'attribute',
                type: 'options',
                options: [
                  { name: '텍스트 내용', value: 'text' },
                  { name: 'href (링크)', value: 'href' },
                  { name: 'src (이미지)', value: 'src' },
                  { name: 'content (meta)', value: 'content' },
                ],
                default: 'text',
                displayOptions: { show: { patternType: ['tag'] } },
              },
              { displayName: '정규식 패턴', name: 'regexPattern', type: 'string', default: '', displayOptions: { show: { patternType: ['regex'] } } },
              { displayName: '시작 문자열', name: 'betweenStart', type: 'string', default: '', displayOptions: { show: { patternType: ['between'] } } },
              { displayName: '끝 문자열', name: 'betweenEnd', type: 'string', default: '', displayOptions: { show: { patternType: ['between'] } } },
              { displayName: '다중 추출', name: 'multiple', type: 'boolean', default: false },
            ],
          },
        ],
      },
      {
        displayName: '요청 간격 (ms)',
        name: 'requestDelay',
        type: 'number',
        default: 1000,
        description: '여러 URL 크롤링 시 요청 간격 (서버 부하 방지)',
      },
      {
        displayName: '응답 인코딩',
        name: 'encoding',
        type: 'options',
        options: [
          { name: 'UTF-8', value: 'utf8' },
          { name: 'EUC-KR', value: 'latin1' },
        ],
        default: 'utf8',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const targetUrl = this.getNodeParameter('targetUrl', i) as string;
        const userAgent = this.getNodeParameter('userAgent', i) as string;
        const requestDelay = this.getNodeParameter('requestDelay', i, 1000) as number;
        const encoding = this.getNodeParameter('encoding', i) as string;

        if (i > 0 && requestDelay > 0) {
          await new Promise((r) => setTimeout(r, requestDelay));
        }

        const html = (await this.helpers.request({
          method: 'GET',
          url: targetUrl,
          headers: { 'User-Agent': userAgent },
          encoding,
        })) as string;

        const rulesConfig = this.getNodeParameter('extractionRules', i, { rules: [] }) as {
          rules: Array<{
            fieldName: string;
            patternType: string;
            selector: string;
            attribute: string;
            regexPattern: string;
            betweenStart: string;
            betweenEnd: string;
            multiple: boolean;
          }>;
        };

        const extracted: IDataObject = {
          _meta: { url: targetUrl, crawledAt: new Date().toISOString(), htmlLength: html.length },
        };

        for (const rule of rulesConfig.rules || []) {
          if (!rule.fieldName) continue;
          if (rule.patternType === 'tag') {
            extracted[rule.fieldName] = extractByTag(html, rule.selector, rule.attribute, rule.multiple);
          } else if (rule.patternType === 'regex' && rule.regexPattern) {
            extracted[rule.fieldName] = extractByRegex(html, rule.regexPattern, rule.multiple);
          } else if (rule.patternType === 'between') {
            extracted[rule.fieldName] = extractBetween(html, rule.betweenStart, rule.betweenEnd, rule.multiple);
          }
        }

        results.push({ json: extracted });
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
