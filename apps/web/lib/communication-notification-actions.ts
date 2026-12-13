"use server";

import { djangoFetch, DjangoError } from "@/lib/django";
import { HEALTH, NOTIFY, type FeedRow, type HistoryRow, type NotificationSettings, type Rule, type WorkerHealth } from "./communication-notification-types";

const error = (e: unknown) => ({ok:false as const,error:e instanceof DjangoError ? e.message : "Не удалось выполнить запрос."});
export async function readNotificationPage(companyId:string) {
  try {
    const [feed,settings,history,worker] = await Promise.all([
      djangoFetch<FeedRow[]>(NOTIFY,{companyId}),
      djangoFetch<NotificationSettings>(NOTIFY+"preferences/",{companyId}),
      djangoFetch<HistoryRow[]>(NOTIFY+"history/",{companyId}),
      djangoFetch<WorkerHealth>(HEALTH,{companyId}),
    ]);
    return {ok:true as const,feed,settings,history,worker};
  } catch (e) { return error(e); }
}
export async function saveNotificationPreference(companyId:string,event:string,channels:string[]) {
  try {
    const data = await djangoFetch<NotificationSettings>(NOTIFY+"preferences/",{method:"PUT",body:JSON.stringify({event,channels}),passDetail:true,companyId});
    return {ok:true as const,data};
  } catch (e) { return error(e); }
}
export async function saveNotificationRule(companyId:string,rule:Rule) {
  try {
    const data = await djangoFetch<NotificationSettings>(NOTIFY+"rules/",{method:"PUT",body:JSON.stringify(rule),passDetail:true,companyId});
    return {ok:true as const,data};
  } catch (e) { return error(e); }
}
export async function markNotificationRead(companyId:string,ids:string[]) {
  try {
    await djangoFetch(NOTIFY,{method:"PATCH",body:JSON.stringify({ids}),companyId});
    return {ok:true as const};
  } catch (e) { return error(e); }
}
