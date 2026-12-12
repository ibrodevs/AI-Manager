"use server";

import { revalidatePath } from "next/cache";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";

export type WidgetAdminData = {
  id: string | null; enabled: boolean; origins: string[]; name: string; greeting: string; primaryColor: string;
  showLogo: boolean; hasLogo: boolean; privacyUrl: string; fallbackText: string; available: boolean; operatorUntil: string | null;
};
type Config = Pick<WidgetAdminData,"enabled"|"origins"|"name"|"greeting"|"primaryColor"|"showLogo"|"privacyUrl"|"fallbackText">;

async function run(companyId: string, path: "settings" | "availability", method: "PATCH" | "POST", body: unknown) {
  if (!isDjango || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(companyId)) return { ok:false as const,error:"Настройки недоступны." };
  try {
    const data = await djangoFetch<WidgetAdminData>(`/communications/widget/${path}/`, { companyId, method, body:JSON.stringify(body), passDetail:true });
    revalidatePath("/app/widget-settings");
    return { ok:true as const,data };
  } catch (error) {
    return { ok:false as const,error:error instanceof DjangoError ? error.message : "Виджет временно недоступен." };
  }
}

export async function saveWidgetSettings(company: string, fields: Config) { return run(company,"settings","PATCH",fields); }
export async function setWidgetAvailability(company: string, active: boolean) { return run(company,"availability","POST",{active}); }
