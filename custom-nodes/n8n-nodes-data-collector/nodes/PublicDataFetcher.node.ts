import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

function getNestedValue(obj: IDataObject, path: string): unknown {
  return path.split('.').reduce((acc: unknown, key: string) => {
    if (acc && typeof acc === 'object') return (acc as IDataObject)[key];
    return undefined;
  }, obj);
}

function parseXmlSimple(xml: string): IDataObject {
  const result: IDataObject = {};
  const tagPattern = /<(\w+)(?:\s[^>]*)?>([^<]*)<\/\1>/g;
  let match;
  while ((match = tagPattern.exec(xml)) !== null) {
    result[match[1]] = match[2].trim();
  }
  return result;
}

export class PublicDataFetcher implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Public Data Fetcher',
    name: 'publicDataFetcher',
    icon: 'file:DataCollector.svg',
    group: ['input'],
    version: 1,
    description: '한국 공공데이터포털(data.go.kr) 및 공공 Open API를 호출하여 데이터를 수집합니다.',
    defaults: { name: 'Public Data Fetcher' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'publicDataApi', required: false }],
    properties: [
      {
        displayName: 'API URL',
        name: 'apiUrl',
        type: 'string',
        default: 'https://apis.data.go.kr/',
        required: true,
        description: '공공 API 엔드포인트 URL',
      },
      {
        displayName: '서비스키 사용',
        name: 'useCredential',
        type: 'boolean',
        default: true,
        description: 'Credential에 저장된 공공데이터 서비스키를 자동으로 파라미터에 추가',
      },
      {
        displayName: '서비스키 파라미터명',
        name: 'serviceKeyParamName',
        type: 'options',
        options: [
          { name: 'serviceKey (인코딩)', value: 'serviceKey' },
          { name: 'ServiceKey (인코딩)', value: 'ServiceKey' },
          { name: 'serviceKeyDecoded (디코딩)', value: 'serviceKeyDecoded' },
        ],
        default: 'serviceKey',
        displayOptions: { show: { useCredential: [true] } },
      },
      {
        displayName: '응답 형식',
        name: 'responseFormat',
        type: 'options',
        options: [
          { name: 'JSON', value: 'json' },
          { name: 'XML (JSON으로 변환)', value: 'xml' },
        ],
        default: 'json',
      },
      {
        displayName: '추가 파라미터',
        name: 'queryParams',
        type: 'fixedCollection',
        typeOptions: { multipleValues: true },
        default: { params: [{ name: 'numOfRows', value: '10' }, { name: 'pageNo', value: '1' }] },
        options: [
          {
            name: 'params',
            displayName: '파라미터',
            values: [
              { displayName: '이름', name: 'name', type: 'string', default: '' },
              { displayName: '값', name: 'value', type: 'string', default: '' },
            ],
          },
        ],
        description: 'API 쿼리 파라미터 추가 (numOfRows, pageNo 등)',
      },
      {
        displayName: '페이지네이션 자동 처리',
        name: 'pagination',
        type: 'boolean',
        default: false,
        description: '활성화 시 모든 페이지 데이터를 자동으로 수집',
      },
      {
        displayName: '최대 페이지 수',
        name: 'maxPages',
        type: 'number',
        default: 10,
        displayOptions: { show: { pagination: [true] } },
      },
      {
        displayName: '데이터 경로 (JSON Path)',
        name: 'dataPath',
        type: 'string',
        default: 'response.body.items.item',
        description: '응답에서 실제 데이터 배열 위치. 예: response.body.items.item',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const apiUrl = this.getNodeParameter('apiUrl', i) as string;
        const useCredential = this.getNodeParameter('useCredential', i, true) as boolean;
        const responseFormat = this.getNodeParameter('responseFormat', i) as string;
        const dataPath = this.getNodeParameter('dataPath', i) as string;
        const pagination = this.getNodeParameter('pagination', i, false) as boolean;
        const maxPages = this.getNodeParameter('maxPages', i, 10) as number;

        const queryParamsConfig = this.getNodeParameter('queryParams', i, { params: [] }) as {
          params: Array<{ name: string; value: string }>;
        };

        const qs: IDataObject = {};

        if (useCredential) {
          const creds = await this.getCredentials('publicDataApi').catch(() => null) as IDataObject | null;
          if (creds) {
            const keyParamName = this.getNodeParameter('serviceKeyParamName', i) as string;
            const keyValue = keyParamName === 'serviceKeyDecoded' ? creds.serviceKeyDecoded : creds.serviceKey;
            if (keyValue) qs[keyParamName === 'serviceKeyDecoded' ? 'serviceKey' : keyParamName] = keyValue;
          }
        }

        for (const param of queryParamsConfig.params || []) {
          if (param.name) qs[param.name] = param.value;
        }

        const allItems: IDataObject[] = [];
        let currentPage = 1;

        do {
          if (pagination) qs.pageNo = String(currentPage);

          const response = await this.helpers.request({
            method: 'GET',
            url: apiUrl,
            qs,
            headers: { Accept: responseFormat === 'xml' ? 'application/xml' : 'application/json' },
          });

          let parsed: IDataObject;
          if (responseFormat === 'xml' && typeof response === 'string') {
            parsed = parseXmlSimple(response);
          } else {
            parsed = typeof response === 'string' ? JSON.parse(response) : (response as IDataObject);
          }

          const data = getNestedValue(parsed, dataPath);
          const dataArray = Array.isArray(data) ? data : data ? [data] : [];
          allItems.push(...(dataArray as IDataObject[]));

          if (!pagination) break;

          const totalCountRaw = getNestedValue(parsed, 'response.body.totalCount');
          const totalCount = Number(totalCountRaw) || 0;
          const numOfRows = Number(qs.numOfRows) || 10;
          const totalPages = Math.ceil(totalCount / numOfRows);

          currentPage++;
          if (currentPage > totalPages || currentPage > maxPages) break;
        } while (true);

        if (allItems.length > 0) {
          for (const item of allItems) {
            results.push({ json: { ...item, _meta: { source: apiUrl, collectedAt: new Date().toISOString() } } });
          }
        } else {
          results.push({ json: { _meta: { source: apiUrl, collectedAt: new Date().toISOString(), message: '데이터 없음' } } });
        }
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
