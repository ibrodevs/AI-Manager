import { beforeEach, expect, it, vi } from "vitest";
import { setAppointmentStatus } from "@/lib/actions-1b";
import { djangoFetch, DjangoError } from "@/lib/django";

vi.mock("@/lib/env", () => ({ isDjango: true, isSupabase: false }));
vi.mock("@/lib/django", async original => ({ ...await original<typeof import("@/lib/django")>(), djangoFetch: vi.fn() }));
beforeEach(() => { vi.resetAllMocks(); });

const expected = {
  status: "held", resourceId: "room", startsAt: "2026-12-17T08:00:00+06:00", endsAt: "2026-12-17T08:45:00+06:00",
  serviceId: "exam", contactId: "client", leadId: null,
} as const;

it.each([
  [409, "booking_changed", "booking_changed"],
  [400, "invalid_choice", "unsupported"],
] as const)("keeps the snapshot inside the second argument, never retries or echoes %s %s", async (http, code, reason) => {
  vi.mocked(djangoFetch).mockRejectedValueOnce(new DjangoError("details not for display", http, code));
  expect(await setAppointmentStatus("row", "booked", expected)).toStrictEqual({ ok: false, reason });
  expect(djangoFetch).toHaveBeenCalledExactlyOnceWith("/commands/setAppointmentStatus/", {
    method: "POST", body: JSON.stringify({ args: ["row", { status: "booked", expected }] }),
  });
});

it("does not turn an ordinary timing rule into a review conflict", async () => {
  vi.mocked(djangoFetch).mockRejectedValueOnce(new DjangoError("Too early", 400, "invalid"));
  expect(await setAppointmentStatus("row", "done", { ...expected, status: "booked" })).toStrictEqual({ ok: false, error: "Too early" });
  expect(djangoFetch).toHaveBeenCalledTimes(1);
});
