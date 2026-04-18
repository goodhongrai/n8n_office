import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

export class TelegramBotSend implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Telegram Bot Send',
    name: 'telegramBotSend',
    icon: 'file:TelegramBot.svg',
    group: ['output'],
    version: 1,
    description: 'Telegram Bot으로 메시지, 사진, 파일 등을 전송합니다.',
    defaults: { name: 'Telegram Bot Send' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'telegramBotApi', required: true }],
    properties: [
      {
        displayName: '작업',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: '메시지 전송', value: 'sendMessage', description: '텍스트 메시지 전송' },
          { name: '사진 전송', value: 'sendPhoto', description: 'URL 또는 파일ID로 사진 전송' },
          { name: '문서 전송', value: 'sendDocument', description: '파일 전송' },
          { name: '답장', value: 'replyMessage', description: '특정 메시지에 답장' },
        ],
        default: 'sendMessage',
      },
      {
        displayName: 'Chat ID',
        name: 'chatId',
        type: 'string',
        default: '',
        required: true,
        description:
          '메시지를 보낼 채팅 ID. 표준 포맷 입력 시: {{$json.metadata.channel_data.chat_id}}',
      },
      {
        displayName: '메시지 내용',
        name: 'text',
        type: 'string',
        typeOptions: { rows: 4 },
        default: '',
        required: true,
        description: '전송할 메시지 텍스트',
        displayOptions: {
          show: { operation: ['sendMessage', 'replyMessage'] },
        },
      },
      {
        displayName: '파싱 모드',
        name: 'parseMode',
        type: 'options',
        options: [
          { name: '없음', value: '' },
          { name: 'Markdown', value: 'Markdown' },
          { name: 'MarkdownV2', value: 'MarkdownV2' },
          { name: 'HTML', value: 'HTML' },
        ],
        default: 'Markdown',
        displayOptions: {
          show: { operation: ['sendMessage', 'replyMessage'] },
        },
      },
      {
        displayName: '사진 URL 또는 파일 ID',
        name: 'photoSource',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { operation: ['sendPhoto'] } },
      },
      {
        displayName: '캡션',
        name: 'caption',
        type: 'string',
        default: '',
        displayOptions: { show: { operation: ['sendPhoto', 'sendDocument'] } },
      },
      {
        displayName: '문서 URL 또는 파일 ID',
        name: 'documentSource',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { operation: ['sendDocument'] } },
      },
      {
        displayName: '답장 대상 메시지 ID',
        name: 'replyToMessageId',
        type: 'number',
        default: 0,
        displayOptions: { show: { operation: ['replyMessage'] } },
        description: '표준 포맷 입력 시: {{$json.metadata.channel_data.message_id}}',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const credentials = (await this.getCredentials('telegramBotApi')) as { botToken: string };
    const { botToken } = credentials;
    const baseUrl = `https://api.telegram.org/bot${botToken}`;

    const items = this.getInputData();
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const operation = this.getNodeParameter('operation', i) as string;
        const chatId = this.getNodeParameter('chatId', i) as string;

        let endpoint = '';
        const body: IDataObject = { chat_id: chatId };

        if (operation === 'sendMessage' || operation === 'replyMessage') {
          endpoint = 'sendMessage';
          body.text = this.getNodeParameter('text', i) as string;
          const parseMode = this.getNodeParameter('parseMode', i) as string;
          if (parseMode) body.parse_mode = parseMode;
          if (operation === 'replyMessage') {
            const replyId = this.getNodeParameter('replyToMessageId', i) as number;
            if (replyId) body.reply_to_message_id = replyId;
          }
        } else if (operation === 'sendPhoto') {
          endpoint = 'sendPhoto';
          body.photo = this.getNodeParameter('photoSource', i) as string;
          const caption = this.getNodeParameter('caption', i) as string;
          if (caption) body.caption = caption;
        } else if (operation === 'sendDocument') {
          endpoint = 'sendDocument';
          body.document = this.getNodeParameter('documentSource', i) as string;
          const caption = this.getNodeParameter('caption', i) as string;
          if (caption) body.caption = caption;
        }

        const response = (await this.helpers.request({
          method: 'POST',
          url: `${baseUrl}/${endpoint}`,
          body,
          json: true,
        })) as IDataObject;

        results.push({ json: { success: response.ok, result: response.result, operation } });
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
