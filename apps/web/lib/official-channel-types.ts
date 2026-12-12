export const OFFICIAL_CHANNELS = {
  telegram:{label:"Telegram", account:"ID Telegram-бота", verification:"Webhook secret Telegram"},
  whatsapp:{label:"WhatsApp Business", account:"Phone Number ID", verification:"Verify token Meta"},
  instagram:{label:"Instagram Direct", account:"ID профессионального аккаунта Instagram", verification:"Verify token Meta"},
  facebook:{label:"Facebook Messenger", account:"Facebook Page ID", verification:"Verify token Meta"},
  vk:{label:"ВКонтакте", account:"ID сообщества ВКонтакте", verification:"Секрет Callback API"},
} as const;
export type OfficialChannel = keyof typeof OFFICIAL_CHANNELS;
export type ChannelBinding = { provider:OfficialChannel; id?:string; accountId?:string;
  status:"disconnected"|"awaiting_webhook"|"webhook_challenged"|"verified_inbound"|"blocked";
  challengeAt?:string; inboundAt?:string; webhookPath?:string; outboundEnabled:boolean; };
