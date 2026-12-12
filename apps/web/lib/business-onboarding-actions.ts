"use server";

import { DjangoError, djangoFetch } from "@/lib/django";
import { isDjango } from "@/lib/env";
import { WIZARD, type WizardPatch, type WizardState } from "./business-onboarding-types";

export async function saveWizard(companyId: string, changes: WizardPatch) {
  if (!isDjango) return { ok: false as const, error: "Мастер доступен только в рабочем кабинете." };
  try {
    const state = await djangoFetch<WizardState>(WIZARD, { method: "PATCH", body: JSON.stringify(changes), passDetail: true, companyId });
    return { ok: true as const, state };
  } catch (error) {
    return { ok: false as const, error: error instanceof DjangoError ? error.message : "Не удалось сохранить черновик." };
  }
}

export async function submitWizard(companyId: string, revision: number) {
  if (!isDjango) return { ok: false as const, error: "Мастер доступен только в рабочем кабинете." };
  try {
    const state = await djangoFetch<WizardState>(WIZARD + "submit/", { method: "POST", body: JSON.stringify({ revision }), passDetail: true, companyId });
    return { ok: true as const, state };
  } catch (error) {
    return { ok: false as const, error: error instanceof DjangoError ? error.message : "Не удалось отправить компанию на модерацию." };
  }
}
