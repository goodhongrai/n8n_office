import { ICredentialType, INodeProperties } from 'n8n-workflow';

export class TelegramBotApi implements ICredentialType {
  name = 'telegramBotApi';
  displayName = 'Telegram Bot API';
  documentationUrl = 'https://core.telegram.org/bots/api';
  properties: INodeProperties[] = [
    {
      displayName: 'Bot Token',
      name: 'botToken',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      description: '@BotFather에서 발급받은 Telegram Bot Token (예: 123456789:AAFx...)',
    },
  ];
}
