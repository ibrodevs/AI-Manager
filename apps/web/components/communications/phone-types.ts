export const phoneFilterKeys = ["search", "direction", "disposition", "branchId"] as const;
export type PhoneFilters = Partial<Record<typeof phoneFilterKeys[number], string>>;
export function samePhoneFilters(a: PhoneFilters, b: PhoneFilters) {
  return phoneFilterKeys.every(key => (a[key] ?? "") === (b[key] ?? ""));
}
export type PhoneRow = {id:string; caller:string; startedAt:string; durationS:number; direction:string;disposition:string; channelSource:string; branchId:string|null; assigneeName:string|null; assigneeId?:string|number; state:string; endReason?:string; summary?:string; flags?:string[]; rating?:1|-1|null; promptVersion?:number; kbVersion?:number;};
export type PhoneDetails=PhoneRow & {contactId:string|null; callbackState:string|null;canAssign:boolean;assignees:{id:number;name:string}[];events:{kind:string;at:string;state:string;sequence:number}[];transfers:{id:string;status:string;operator:string;at:string}[];notes:{id:string;text:string;at:string;author:string}[];recordings:{id:string;source:string;durationMs:number;mime:string}[];leads:{id:string;title:string;status:string}[];};
export type PhoneList={count:number;results:PhoneRow[];next?:string;previous?:string;};
export type PhonePolicyList={lines:{id:string;number:string;lines:number;mode:string|null;pool:string|null;operatorId:number|null;maxQueue:number;assetRef:string}[];externalVerified:boolean;browserCalls:boolean;};
