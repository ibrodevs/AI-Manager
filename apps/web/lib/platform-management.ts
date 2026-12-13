import "server-only";
import { cache } from "react";
import { z } from "zod";
import { DjangoError, djangoFetch } from "@/lib/django";
import { platformAccessResult } from "@/lib/platform-roles";

const identity = platformAccessResult.extend({ capabilities: z.array(z.string()) });

// A missing membership is not a transport failure. Reuse the check only within
// this render; every read and mutation still authorizes again in Django.
export const controlAccess = cache(async () => {
  try {
    const response = await djangoFetch<{ result: unknown }>("/platform-management/control/me/", { companyId: null });
    const result = identity.safeParse(response.result);
    if (result.success) return { state: "ready" as const, identity: result.data };
  } catch (error) {
    if (error instanceof DjangoError && [401, 403].includes(error.status)) return { state: "denied" as const };
  }
  return { state: "unavailable" as const };
});

export async function currentControl() {
  const access = await controlAccess();
  return access.state === "ready" ? access.identity : null;
}
