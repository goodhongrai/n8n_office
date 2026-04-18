import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeOperationError,
} from 'n8n-workflow';

export class Template implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Template Node',
    name: 'templateNode',
    icon: 'file:Template.svg',
    group: ['transform'],
    version: 1,
    description: '커스텀 노드 템플릿 — 이 파일을 복사하여 구현하세요.',
    defaults: {
      name: 'Template Node',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: '입력값',
        name: 'inputValue',
        type: 'string',
        default: '',
        placeholder: '처리할 값을 입력하세요',
        description: '노드가 처리할 입력값',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const inputValue = this.getNodeParameter('inputValue', i, '') as string;

        // ===================================================
        // 여기에 실제 노드 로직을 구현하세요
        // ===================================================
        const output = {
          input: inputValue,
          result: `처리됨: ${inputValue}`,
          timestamp: new Date().toISOString(),
        };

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
