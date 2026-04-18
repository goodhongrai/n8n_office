import {
  IPollFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  NodeOperationError,
} from 'n8n-workflow';

export class TelegramBotTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Telegram Bot Trigger',
    name: 'telegramBotTrigger',
    icon: 'file:TelegramBot.svg',
    group: ['trigger'],
    version: 1,
    description: 'Telegram Bot API 폴링으로 메시지를 수신합니다. Webhook 설정 없이 동작.',
    defaults: { name: 'Telegram Bot Trigger' },
    inputs: [],
    outputs: ['main'],
    credentials: [{ name: 'telegramBotApi', required: true }],
    polling: true,
    properties: [
      {
        displayName: '수신할 업데이트 타입',
        name: 'updateTypes',
        type: 'multiOptions',
        options: [
          { name: '메시지 (message)', value: 'message' },
          { name: '콜백 쿼리 (callback_query)', value: 'callback_query' },
          { name: '채널 포스트 (channel_post)', value: 'channel_post' },
          { name: '편집된 메시지 (edited_message)', value: 'edited_message' },
        ],
        default: ['message'],
        description: '수신할 Telegram 업데이트 타입 선택',
      },
      {
        displayName: '표준 포맷으로 변환',
        name: 'normalizeOutput',
        type: 'boolean',
        default: true,
        description:
          '활성화 시 출력을 표준 메시지 포맷(source/user_id/session_id/input/metadata)으로 변환',
      },
      {
        displayName: '명령어 접두사 필터',
        name: 'commandPrefix',
        type: 'string',
        default: '',
        placeholder: '/start, /help',
        description: '쉼표로 구분된 명령어만 수신 (비워두면 모든 메시지 수신)',
      },
    ],
  };

  async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
    const credentials = (await this.getCredentials('telegramBotApi')) as { botToken: string };
    const { botToken } = credentials;

    const normalizeOutput = this.getNodeParameter('normalizeOutput', true) as boolean;
    const updateTypes = this.getNodeParameter('updateTypes', ['message']) as string[];
    const commandPrefix = this.getNodeParameter('commandPrefix', '') as string;

    const staticData = this.getWorkflowStaticData('node');
    const lastUpdateId = (staticData.lastUpdateId as number) || 0;

    const baseUrl = `https://api.telegram.org/bot${botToken}`;

    // 최초 실행 시 기존 webhook 제거 (polling과 webhook은 동시에 사용 불가)
    if (!staticData.webhookDeleted) {
      await this.helpers.request({
        method: 'GET',
        url: `${baseUrl}/deleteWebhook`,
        qs: { drop_pending_updates: false },
        json: true,
      });
      staticData.webhookDeleted = true;
    }

    let response: IDataObject;
    try {
      response = (await this.helpers.request({
        method: 'GET',
        url: `${baseUrl}/getUpdates`,
        qs: {
          offset: lastUpdateId + 1,
          limit: 100,
          timeout: 0,
          allowed_updates: JSON.stringify(updateTypes),
        },
        json: true,
      })) as IDataObject;
    } catch (error) {
      throw new NodeOperationError(
        this.getNode(),
        `Telegram API 호출 실패: ${(error as Error).message}`,
      );
    }

    if (!response.ok) {
      throw new NodeOperationError(
        this.getNode(),
        `Telegram API 오류: ${response.description || '알 수 없는 오류'}`,
      );
    }

    const updates = (response.result as IDataObject[]) || [];
    if (updates.length === 0) return null;

    staticData.lastUpdateId = updates[updates.length - 1].update_id as number;

    const allowedCommands = commandPrefix
      ? commandPrefix.split(',').map((c) => c.trim())
      : [];

    const filteredUpdates = updates.filter((update) => {
      if (allowedCommands.length === 0) return true;
      const msg = (update.message || update.channel_post || {}) as IDataObject;
      const text = (msg.text as string) || '';
      return allowedCommands.some((cmd) => text.startsWith(cmd));
    });

    if (filteredUpdates.length === 0) return null;

    const items: INodeExecutionData[] = filteredUpdates.map((update) => {
      if (!normalizeOutput) return { json: update };

      const message = (update.message ||
        update.channel_post ||
        update.edited_message ||
        {}) as IDataObject;
      const chat = (message.chat || {}) as IDataObject;
      const from = (message.from || {}) as IDataObject;
      const text = (message.text as string) || (message.caption as string) || '';

      return {
        json: {
          source: 'telegram',
          user_id: String(from.id || chat.id || 'unknown'),
          session_id: `tg-${chat.id}-${update.update_id}`,
          input: {
            type: 'text',
            content: text,
          },
          metadata: {
            timestamp: new Date().toISOString(),
            channel_data: {
              update_id: update.update_id,
              chat_id: chat.id,
              chat_type: chat.type,
              username: from.username,
              first_name: from.first_name,
              message_id: message.message_id,
              raw_update: update,
            },
          },
        },
      };
    });

    return [items];
  }
}
