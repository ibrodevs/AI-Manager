import "server-only";
import { z } from "zod";
import { publicBackend } from "./public-marketing";

const catalog = z.array(z.object({
  code: z.string(), label: z.string(), description: z.string(), version: z.number().int(),
  priceMinor: z.number().int().nonnegative().nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
})).max(200);

export async function publicPlans() {
  try {
    const res = await publicBackend("/plans/catalog/");
    if (res?.ok) {
      const parsed = catalog.safeParse(await res.json());
      if (parsed.success) return { available: true as const, plans: parsed.data };
    }
  } catch { /* No fixture, private subscription, or guessed price fallback. */ }
  return { available: false as const, plans: [] };
}
