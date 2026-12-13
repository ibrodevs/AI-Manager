import type { Appointment } from "@all/types";
import type { Booking, BookingExpected, Slots } from "./business-calendar-types";
import { calendarBookings, calendarSlots } from "./business-calendar-actions";

export type ScheduleQuery = { day: string; branch: string; resource: string; service: string };
export type ScheduleRead = { query: ScheduleQuery; bookings?: Booking[]; slots?: Slots; error?: string };

// Keep one generation per opening / filter change. A closed editor never
// refreshes on a grid event or a background server-component render.
export function readSchedule(query: ScheduleQuery | null, apply: (read: ScheduleRead) => void) {
  if (!query) return;
  const { day, branch, resource, service } = query;
  let active = true;
  void Promise.all([
    calendarBookings(resource, service, day, branch),
    resource && service ? calendarSlots(resource, service, day) : undefined,
  ]).then(([rows, slots]) => {
    if (!active) return;
    apply({
      query,
      bookings: rows.ok ? rows.data.bookings : undefined,
      slots: slots?.ok ? slots.data : undefined,
      error: !rows.ok ? rows.error : slots && !slots.ok ? slots.error : undefined,
    });
  }, () => { if (active) apply({ query, error: "" }); });
  return () => { active = false; };
}

// null means a previously selected time disappeared or became occupied.
// Never silently turn an intended move into a note-only edit.
export function checkedStart(start: string | null, slots: Slots) {
  return !start || slots.slots.some(slot => slot.startsAt === start && slot.available) ? start : null;
}

export function changedDraft(edit: Booking | undefined, bookings: Booking[]) {
  if (!edit) return false;
  const current = bookings.find(row => row.id === edit.id);
  // Another day or resource may deliberately be selected for a move.
  return !!current && (current.status !== edit.status || current.startsAt !== edit.startsAt ||
    current.endsAt !== edit.endsAt || current.resourceId !== edit.resourceId || current.serviceId !== edit.serviceId ||
    current.contactId !== edit.contactId || current.leadId !== edit.leadId || current.note !== edit.note);
}

// Use exactly what the operator reviewed. Don't read a newer snapshot here
// or forward display names, phone numbers, local notes, or other row fields.
export function reviewedBooking(row: Booking | Appointment): BookingExpected {
  const { status, startsAt, endsAt, resourceId, serviceId, contactId, leadId } = row;
  return { status, startsAt, endsAt, resourceId, serviceId: serviceId ?? null, contactId: contactId ?? null, leadId: leadId ?? null };
}
