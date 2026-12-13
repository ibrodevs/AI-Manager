import { expect, it } from "vitest";
import { defaults, preview, sameSettings, settings, update } from "@/lib/incident-settings";

const base = { ...defaults, canManage: true, version: 0, updatedAt: null };
const command = { ...defaults, version: 3, reason: "OPS-87413" };

it("does not manufacture defaults for a failed or incomplete settings read", () => {
  expect(settings.safeParse(null).success).toBe(false);
  expect(settings.safeParse({ version: 0 }).success).toBe(false);
  expect(settings.safeParse({ ...base, version: 1 }).success).toBe(false);
  expect(settings.safeParse({ ...base, extraField: "not a display control" }).success).toBe(false);
  expect(settings.parse(base)).toEqual(base);
  expect(settings.parse({ ...base, canManage: false }).canManage).toBe(false);
});

it.each([
  { incidentPreviewAudience: "all" }, { incidentPreviewEnabled: 1 },
  { incidentPreviewLimit: 0 }, { incidentPreviewLimit: 6 }, { incidentPreviewLimit: "2" },
  { incidentOrder: "custom" }, { version: -1 }, { reason: "x" },
  { canManage: true }, { reset: true }, { otherSetting: true },
])("allows only the four versioned presentation controls: %o", invalid => {
  expect(update.safeParse({ ...command, ...invalid }).success).toBe(false);
});

it("resets only the four display values and keeps version and audit reason", () => {
  expect(update.parse(command)).toEqual(command);
  expect(sameSettings(command, defaults)).toBe(true);
  expect(sameSettings({ ...command, incidentPreviewEnabled: true }, defaults)).toBe(false);
  expect(sameSettings({ ...command, incidentOrder: "active_first" }, defaults)).toBe(false);
});

it("never interprets a missing preview as an empty, enabled list", () => {
  const row = {
    id: "2f80f2dc-557c-4d53-9967-a920c45361cd", signalKey: "INC-50122", status: "open",
    version: 1, component: "api", severity: "medium", createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z", resolvedAt: null,
  };
  expect(preview.safeParse(undefined).success).toBe(false);
  expect(preview.parse([])).toEqual([]);
  expect(preview.parse([row])).toHaveLength(1);
  expect(preview.safeParse(Array(6).fill(row)).success).toBe(false);
  expect(preview.safeParse([{ ...row, status: "resolved", version: 3, resolvedAt: row.updatedAt }]).success).toBe(false);
});
