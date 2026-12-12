"use server";

import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import { platformAccessInput, platformAccessResult, type Department } from "./platform-roles";

export async function getPlatformAccess() {
  if (!isDjango) return null;
  try {
    return platformAccessResult.parse(await djangoFetch("/platform/me/", { companyId: null }));
  } catch (error) {
    if (error instanceof DjangoError && [401, 403, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function setPlatformDepartments(userId: number, roles: Department[]) {
  const input = platformAccessInput.safeParse({ userId, roles });
  if (!isDjango || !input.success) return { ok: false as const, error: "Укажите действительный ID сотрудника и отделы." };
  try {
    // The backend checks both the confirmed platform-owner permission and
    // whether the exact target is already an internal staff user.
    const result = platformAccessResult.parse(await djangoFetch(`/platform/staff/${input.data.userId}/departments/`, {
      companyId: null, method: "PUT", body: JSON.stringify({ roles: input.data.roles }),
    }));
    return { ok: true as const, roles: result.roles };
  } catch (error) {
    return { ok: false as const, error: error instanceof DjangoError ? error.message : "Не удалось изменить отделы." };
  }
}
