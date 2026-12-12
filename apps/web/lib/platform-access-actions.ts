"use server";

import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import { platformAccessResult } from "./platform-roles";

export async function getPlatformAccess() {
  if (!isDjango) return null;
  try {
    return platformAccessResult.parse(await djangoFetch("/platform/me/", { companyId: null }));
  } catch (error) {
    if (error instanceof DjangoError && [401, 403, 404].includes(error.status)) return null;
    throw error;
  }
}
