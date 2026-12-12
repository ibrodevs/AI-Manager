export const NOTIFY = "/communications/notifications/";
export const HEALTH = "/communications/worker/health/";
export const CHANNELS = ["in_app","email","telegram","sms","push"] as const;
export const CHANNEL_NAMES: Record<string,string> = {in_app:"В кабинете",email:"Email",telegram:"Telegram",sms:"SMS",push:"Push"};
export const ROLES: Record<string,string> = {owner:"Собственник",admin:"Администратор",staff:"Сотрудник",accountant:"Бухгалтер"};
export const DELIVERY: Record<string,string> = {queued:"В очереди",processing:"Обрабатывается",saved:"Сохранено в кабинете",accepted:"Принято провайдером",delivered:"Доставлено получателю",retrying:"Ожидает повтора",dead:"Окончательная ошибка",unknown:"Результат неизвестен",blocked:"Канал не подключён",suppressed:"Отключено или нет согласия"};

export type FeedRow = {id:string;event:string;title:string;body:string;href:string;createdAt:string;readAt:string|null};
export type HistoryRow = {eventId:string;event:string;channel:string;status:string;attempts:number;resultCode:string;updatedAt:string;
 transitions:{status:string;detail:string;attempt:number;at:string}[]};
export type Rule = {event:string;title:string;body:string;enabled:boolean;roles:string[];recipients:number[];channels:string[]};
export type NotificationSettings = {events:{event:string;label:string;channels:string[]}[]; channels: Record<string,string>;
 rules:Rule[]; recipients:{id:number;label:string;role:string}[];canManage:boolean;accountOptOut:boolean};
export type WorkerHealth = {state:string;checkedAt:string|null};
