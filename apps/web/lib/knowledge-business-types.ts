import type { Weekday } from "@all/types";
export const knowledgeKinds = {
  service:"Услуга",product:"Товар",price:"Цена",faq:"Частый вопрос",address:"Адрес",schedule:"График",
  rule:"Правило",instruction:"Инструкция",document:"Документ",promotion:"Акция",restriction:"Ограничение",
  dialogue:"Пример диалога",handoff:"Передача сотруднику",
};
export type KnowledgeKind=keyof typeof knowledgeKinds;
export type EntryInput={kind:KnowledgeKind;title:string;category:string;tags:string[];body:string;assistantAllowed:boolean;promotionPeriod?:string|null};
export type Entry = EntryInput & {id:string;archived:boolean;status:string;sourceName:string;sourceKind:string;updatedAt:string};
export type Preview={name:string;format:string;text:string;rows:string[][];status:string};
export type Change={id:string;action:string;entity:string;actor:string;createdAt:string};
export type Compare={version:number;fields:{key:string;before:unknown;after:unknown}[];entries:{id:string;title:string;state:string}[]};

export type StaffTransfer={ enabled:boolean; phone?:string; hours?:Partial<Record<Weekday,[string,string][]>> };
