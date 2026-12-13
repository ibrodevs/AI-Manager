export type InboxFile = { id:string; name:string; mediaType:string; size:number };
export type InboxMessage = { id:string; direction:"in"|"out"; author:string; body:string; status:string; createdAt:string; attachments:InboxFile[] };
export type InboxContact = { id:string; name:string; phone:string|null };
export type InboxThread = {
  id:string; channel:string; state:string; assigneeId:string|null; contact:InboxContact|null;
  lastMessage:string;lastMessageAt:string;unread:number;needsHuman:boolean;tags:string[];
};
export type InboxHistory = {id:string;kind:string;at:string;actorId:string;previousAssigneeId:string;nextAssigneeId:string;previousState:string;nextState:string};
export type InboxDetail = InboxThread & {
  messages:InboxMessage[];before:string|null;optedOut:boolean;leadId:string|null;history:InboxHistory[];
};
export type InboxPage = { count:number;next:string|null;previous:string|null;results:InboxThread[];unread:number };
export type InboxMember = {id:string;name:string};
export type InboxAction = "assign"|"take"|"transfer"|"release"|"close"|"reopen";
export const inboxChannels = {widget:"Виджет сайта",telegram:"Telegram",whatsapp:"WhatsApp",instagram:"Instagram",facebook:"Facebook",vk:"ВКонтакте",phone:"Звонок"} as const;
export const inboxStates = {operator:"У оператора",ai:"В очереди",draft:"Черновик",closed:"Архив"} as const;
export const inboxDelivery:Record<string,string> = {
  received:"Получено", saved_local:"Сохранено в кабинете", queued:"В очереди отправки",
  accepted:"Передано провайдеру", delivered:"Доставлено", retrying:"Повторная попытка",
  unknown:"Доставка не подтверждена", dead:"Не отправлено", blocked:"Отправка заблокирована",
};
export function isInboxId(v:string|undefined):v is string {
  return typeof v==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
}
