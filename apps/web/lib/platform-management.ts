import "server-only";
import { djangoFetch } from "@/lib/django";
import type { ControlIdentity } from "@/components/platform5/control-types";

export async function currentControl() {
  try {
    return (await djangoFetch<{ result: ControlIdentity }>("/platform-management/control/me/", { companyId: null })).result;
  } catch { return null; }
}
