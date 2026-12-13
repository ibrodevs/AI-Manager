import { beforeEach, expect, it, vi } from "vitest";
import type { Booking, Slots } from "@/lib/business-calendar-types";
import { changedDraft, checkedStart, readSchedule, reviewedBooking, type ScheduleRead } from "@/lib/schedule-read";

const { bookings, slots } = vi.hoisted(() => ({ bookings: vi.fn(), slots: vi.fn() }));
vi.mock("@/lib/business-calendar-actions", () => ({ calendarBookings: bookings, calendarSlots: slots }));
beforeEach(() => { vi.resetAllMocks(); });

const query = { day: "2026-12-17", resource: "room", service: "exam", branch: "north" };
const held: Booking = {
  id: "first", resourceId: query.resource, serviceId: query.service, contactId: "client", leadId: null,
  startsAt: "2026-12-17T02:00:00Z", endsAt: "2026-12-17T02:45:00Z", status: "held", note: "draft",
};
const moved = { ...held, startsAt: "2026-12-17T11:15:00Z", endsAt: "2026-12-17T12:00:00Z" };
const availability: Slots = { timezone: "Asia/Bishkek", configured: true, slots: [
  { startsAt: held.startsAt, endsAt: held.endsAt, available: true, reason: "" },
  { startsAt: moved.startsAt, endsAt: moved.endsAt, available: false, reason: "occupied" },
] };

it("does not read when collapsed, uses editor filters on reopen and drops late replies from the earlier opening", async () => {
  const results: ScheduleRead[] = [];
  const accept = (value: ScheduleRead) => { results.push(value); };
  readSchedule(null, accept);
  expect(bookings).not.toHaveBeenCalled();
  expect(slots).not.toHaveBeenCalled();
  let complete!: (value: unknown) => void;
  const delayed = new Promise(resolve => { complete = resolve; });
  bookings.mockReturnValueOnce(delayed).mockResolvedValueOnce({ ok: true, data: { bookings: [moved] } });
  slots.mockResolvedValue({ ok: true, data: availability });
  const close = readSchedule(query, accept);
  close!();
  const reopening = { ...query };
  const fresh = new Promise<void>(resolve => readSchedule(reopening, value => { accept(value); resolve(); }));
  await fresh;
  complete({ ok: true, data: { bookings: [held] } });
  await delayed;
  await Promise.resolve();
  expect(bookings).toHaveBeenCalledTimes(2);
  expect(bookings).toHaveBeenLastCalledWith("room", "exam", "2026-12-17", "north");
  expect(slots).toHaveBeenCalledTimes(2);
  expect(slots).toHaveBeenLastCalledWith("room", "exam", "2026-12-17");
  expect(results).toHaveLength(1);
  expect(results[0]?.query).toBe(reopening);
  expect(results[0]?.bookings).toEqual([moved]);
  expect(results[0]?.slots).toEqual(availability);
});

it("never presents a failed list as empty or actionable and skips unselected slots", async () => {
  const unfiltered = { ...query, service: "" };
  bookings.mockResolvedValueOnce({ ok: false, error: "unavailable" }).mockResolvedValueOnce({ ok: true, data: { bookings: [] } });
  const read = () => new Promise<ScheduleRead>(resolve => readSchedule(unfiltered, resolve));
  const failure = await read();
  expect(failure.error).toBe("unavailable");
  expect(failure.bookings).toBeUndefined();
  expect((await read()).bookings).toEqual([]);
  expect(slots).not.toHaveBeenCalled();
});

it("invalidates an occupied or missing time, preserves valid choices and flags only a verified changed draft", () => {
  expect(checkedStart(moved.startsAt, availability)).toBeNull();
  expect(checkedStart(held.startsAt, { ...availability, slots: [] })).toBeNull();
  expect(checkedStart(held.startsAt, availability)).toBe(held.startsAt);
  expect(checkedStart("", availability)).toBe("");
  expect(changedDraft(held, [moved])).toBe(true);
  expect(changedDraft(held, [{ ...held, status: "booked" }])).toBe(true);
  expect(changedDraft(held, [{ ...held }])).toBe(false);
  expect(changedDraft(held, [{ ...moved, id: "other" }])).toBe(false);
  expect(changedDraft(held, [])).toBe(false);
});

it("sends only the seven reviewed fields without rounding times or dropping null IDs", () => {
  const row = { ...held, contactName: "Example", startsAt: "2026-12-17T08:00:00.123456+06:00" };
  expect(reviewedBooking(row)).toStrictEqual({
    startsAt: row.startsAt, endsAt: held.endsAt, status: "held", resourceId: "room",
    serviceId: "exam", contactId: "client", leadId: null,
  });
  expect(reviewedBooking({ ...held, contactId: null, serviceId: null, leadId: "assigned" }))
    .toMatchObject({ contactId: null, serviceId: null, leadId: "assigned" });
});

it("maps optional grid links to explicit nulls without copying the appointment details", () => {
  const snapshot = reviewedBooking({
    id: "block", resourceId: "room", status: "blocked", startsAt: held.startsAt, endsAt: held.endsAt,
    createdByAi: false, note: "internal", contactPhone: "not sent",
  });
  expect(snapshot).toStrictEqual({
    status: "blocked", resourceId: "room", startsAt: held.startsAt, endsAt: held.endsAt,
    serviceId: null, contactId: null, leadId: null,
  });
});
