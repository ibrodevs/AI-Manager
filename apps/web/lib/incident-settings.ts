import { z } from "zod";
import { incident, reason } from "./platform-incidents";

export const audiences = ["owners", "operators"] as const;
export const orders = ["newest", "active_first"] as const;

const values = z.object({
  incidentPreviewEnabled: z.boolean(),
  incidentPreviewAudience: z.enum(audiences),
  incidentPreviewLimit: z.number().int().min(1).max(5),
  incidentOrder: z.enum(orders),
});
export type Preferences = z.infer<typeof values>;

// Only used for an explicit, versioned reset. Never fill in a missing GET.
export const defaults: Preferences = {
  incidentPreviewEnabled: false, incidentPreviewAudience: "owners",
  incidentPreviewLimit: 3, incidentOrder: "newest",
};

const version = z.number().int().min(0).max(2147483646);
export const settings = values.extend({
  version, updatedAt: z.iso.datetime({ offset: true }).nullable(), canManage: z.boolean(),
}).strict().refine(value => (value.version === 0) === (value.updatedAt === null));
export type Settings = z.infer<typeof settings>;
export const update = values.extend({ version, reason }).strict();
export const preview = z.array(incident.refine(row => row.status !== "resolved")).max(5);

export function sameSettings(a: Preferences, b: Preferences) {
  return a.incidentPreviewEnabled === b.incidentPreviewEnabled &&
    a.incidentPreviewAudience === b.incidentPreviewAudience &&
    a.incidentPreviewLimit === b.incidentPreviewLimit && a.incidentOrder === b.incidentOrder;
}
