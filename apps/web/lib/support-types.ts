export type SupportSide="client"|"internal";
export const supportCategories={account:"Аккаунт",moderation:"Модерация",tariff:"Тариф",communications:"Связь и чаты",technical:"Техническая проблема",other:"Другое"} as const;
export const supportPriorities={low:"Низкий",normal:"Обычный",high:"Высокий",urgent:"Срочный"} as const;
export const supportStates={open:"Открыто",waiting_support:"Ожидает поддержки",waiting_client:"Ожидает клиента",closed:"Закрыто"} as const;
export const supportEvents={opened:"Обращение создано",message:"Добавлено сообщение",assign:"Изменён ответственный",priority:"Изменён приоритет",close:"Обращение закрыто",reopen:"Обращение открыто заново"} as const;
export type SupportCase={
  id:string;subject?:string;category:string;priority:string;state:string;
  specialist?:string|null;specialistId?:string|null;assigned?:boolean;
  companyName?:string;createdAt:string;updatedAt:string;firstResponseAt?:string|null;closedAt?:string|null;consentAt?:string;
};
export type SupportFile={id:string;filename:string;mediaType:string;size:number};
export type SupportMessage={id:string;side:"support"|"client";body:string;createdAt:string;files:SupportFile[]};
export type SupportHistory={id:string;event:string;side:string;createdAt:string;previous:{status?:string};current:{status?:string}};
export type SupportDetail=SupportCase&{messages:SupportMessage[];history:SupportHistory[];before:string|null};
export type SupportPage={count:number;next:string|null;previous:string|null;results:SupportCase[]};
export type SupportArticle={id:string;title:string;category:string;text:string};
export type SupportHealth={checkedAt:string;components:{key:string;state:string}[]};
export type Specialist={id:string;name:string};
export type SupportFilters={search?:string;status?:string;category?:string;priority?:string;offset?:string};
export function supportUUID(v:string|undefined):v is string{return typeof v==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);}
