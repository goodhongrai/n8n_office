import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

/**
 * Windows 스크립트 실행 노드
 *
 * n8n은 Docker 컨테이너 내에서 실행되므로 Windows 명령을 직접 실행할 수 없습니다.
 * WSL2 호스트에 별도의 스크립트 실행 서비스(scripts/windows-script-server/)를 띄우고
 * 이 노드가 해당 HTTP 서비스에 요청을 보내는 방식으로 동작합니다.
 *
 * 호스트 서비스 실행: cd scripts/windows-script-server && node server.js
 * Docker에서 호스트 접근: host.docker.internal 또는 172.17.0.1
 */
export class WindowsScript implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Windows Script',
    name: 'windowsScript',
    icon: 'file:WindowsScript.svg',
    group: ['transform'],
    version: 1,
    description: 'WSL2 호스트 서비스를 통해 Windows PowerShell/CMD 스크립트를 실행합니다.',
    defaults: { name: 'Windows Script' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: '실행 서비스 URL',
        name: 'executorUrl',
        type: 'string',
        default: 'http://host.docker.internal:9999',
        required: true,
        description:
          'WSL2 호스트의 스크립트 실행 서비스 URL. Docker에서 호스트 접근 시 host.docker.internal 사용.',
      },
      {
        displayName: '스크립트 타입',
        name: 'scriptType',
        type: 'options',
        options: [
          { name: 'PowerShell', value: 'powershell', description: '.ps1 스크립트 또는 명령' },
          { name: 'CMD (배치)', value: 'cmd', description: '.bat/.cmd 스크립트 또는 명령' },
          { name: 'VBScript', value: 'vbscript', description: '.vbs 스크립트' },
        ],
        default: 'powershell',
      },
      {
        displayName: '실행 방식',
        name: 'executeMode',
        type: 'options',
        options: [
          { name: '인라인 스크립트', value: 'inline', description: '직접 입력한 스크립트 실행' },
          { name: '파일 경로', value: 'file', description: 'Windows 경로의 스크립트 파일 실행' },
        ],
        default: 'inline',
      },
      {
        displayName: '스크립트 내용',
        name: 'scriptContent',
        type: 'string',
        typeOptions: { rows: 8 },
        default: 'Write-Host "Hello from PowerShell"',
        description: '실행할 PowerShell/CMD 스크립트 내용',
        displayOptions: { show: { executeMode: ['inline'] } },
      },
      {
        displayName: '스크립트 파일 경로 (Windows)',
        name: 'scriptPath',
        type: 'string',
        default: 'C:\\scripts\\my-script.ps1',
        description: 'Windows 파일 경로 (예: C:\\scripts\\collect-data.ps1)',
        displayOptions: { show: { executeMode: ['file'] } },
      },
      {
        displayName: '인수 (Arguments)',
        name: 'arguments',
        type: 'string',
        default: '',
        description: '스크립트에 전달할 인수. 예: -Param1 value1 -Param2 value2',
      },
      {
        displayName: '작업 디렉토리 (Windows)',
        name: 'workingDirectory',
        type: 'string',
        default: 'C:\\',
        description: '스크립트 실행 기준 디렉토리 (Windows 경로)',
      },
      {
        displayName: '타임아웃 (초)',
        name: 'timeout',
        type: 'number',
        default: 60,
        description: '스크립트 최대 실행 시간 (초)',
      },
      {
        displayName: '인코딩',
        name: 'encoding',
        type: 'options',
        options: [
          { name: 'UTF-8', value: 'utf8' },
          { name: 'EUC-KR (CP949)', value: 'cp949' },
        ],
        default: 'utf8',
        description: '스크립트 출력 인코딩. 한글 출력 시 EUC-KR 선택.',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const executorUrl = this.getNodeParameter('executorUrl', i) as string;
        const scriptType = this.getNodeParameter('scriptType', i) as string;
        const executeMode = this.getNodeParameter('executeMode', i) as string;
        const args = this.getNodeParameter('arguments', i, '') as string;
        const workingDirectory = this.getNodeParameter('workingDirectory', i) as string;
        const timeout = this.getNodeParameter('timeout', i, 60) as number;
        const encoding = this.getNodeParameter('encoding', i) as string;

        const requestBody: IDataObject = {
          scriptType,
          executeMode,
          arguments: args,
          workingDirectory,
          timeout,
          encoding,
        };

        if (executeMode === 'inline') {
          requestBody.scriptContent = this.getNodeParameter('scriptContent', i) as string;
        } else {
          requestBody.scriptPath = this.getNodeParameter('scriptPath', i) as string;
        }

        const response = (await this.helpers.request({
          method: 'POST',
          url: `${executorUrl}/execute`,
          body: requestBody,
          json: true,
          timeout: (timeout + 10) * 1000,
        })) as IDataObject;

        results.push({
          json: {
            success: response.exitCode === 0,
            exitCode: response.exitCode,
            stdout: response.stdout,
            stderr: response.stderr,
            executionTime: response.executionTime,
            scriptType,
            executeMode,
          },
        });
      } catch (error) {
        const errMsg = (error as Error).message;
        const isConnError = errMsg.includes('ECONNREFUSED') || errMsg.includes('ENOTFOUND');

        if (this.continueOnFail()) {
          results.push({
            json: {
              error: isConnError
                ? '스크립트 실행 서비스에 연결할 수 없습니다. WSL2 호스트에서 scripts/windows-script-server/server.js를 실행하세요.'
                : errMsg,
            },
            pairedItem: i,
          });
        } else {
          throw new NodeOperationError(
            this.getNode(),
            isConnError
              ? '스크립트 실행 서비스 연결 실패. WSL2 호스트에서 node scripts/windows-script-server/server.js 실행 필요.'
              : (error as Error).message,
            { itemIndex: i },
          );
        }
      }
    }

    return [results];
  }
}
