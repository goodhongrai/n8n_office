import { ICredentialType, INodeProperties } from 'n8n-workflow';

export class PublicDataApi implements ICredentialType {
  name = 'publicDataApi';
  displayName = '공공데이터 API 인증';
  documentationUrl = 'https://www.data.go.kr';
  properties: INodeProperties[] = [
    {
      displayName: 'Service Key (인코딩)',
      name: 'serviceKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description: '공공데이터포털(data.go.kr)에서 발급받은 서비스키 (URL 인코딩된 키)',
    },
    {
      displayName: 'Service Key (디코딩)',
      name: 'serviceKeyDecoded',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description: '디코딩된 서비스키 (일부 API에서 사용)',
    },
  ];
}
