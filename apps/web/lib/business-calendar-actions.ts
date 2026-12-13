"use server";

import { DjangoError, djangoFetch } from "@/lib/django";
import type { Booking, BookingExpected, BookingInput, BookingState, CalendarException, CalendarOptions, History, Pair, Resource, Rule, Slots, Window } from "./business-calendar-types";
import { revalidatePath } from "next/cache";

const prefix = "/business/calendar";
type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; httpStatus?: number };
const uid = (s: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Error("Некорректный идентификатор.");
  return s;
};
const date = (s: string) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) throw new Error("Укажите дату.");
  return s;
};
async function handle<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await fn() }; }
  catch (e) { return { ok: false, error: e instanceof DjangoError ? e.message : "Проверьте данные расписания.", code: e instanceof DjangoError ? e.code : undefined, httpStatus: e instanceof DjangoError ? e.status : undefined }; }
}
const body = (method: string, data: object) => ({ method, body: JSON.stringify(data), passDetail: true });
export async function calendarOptions() { return handle(() => djangoFetch<CalendarOptions>(prefix + "/options/")); }
export async function calendarSlots(resource: string, service: string, day: string) {
  return handle(() => djangoFetch<Slots>(prefix + "/slots/?" + new URLSearchParams({ resourceId: uid(resource), serviceId: uid(service), date: date(day) })));
}
export async function calendarBookings(resource: string, service: string, day: string, branch: string) {
  return handle(() => {
    const q = new URLSearchParams({ date: date(day) });
    if (resource) q.set("resourceId", uid(resource));
    if (branch) q.set("branchId", uid(branch));
    if (service) q.set("serviceId", uid(service));
    return djangoFetch<{ bookings: Booking[] }>(prefix + "/bookings/?" + q);
  });
}
export async function calendarContacts(term: string) {
  return handle(async () => {
    const data = await djangoFetch<{ results: Pair[] }>("/contacts/?" + new URLSearchParams({ search: term.slice(0, 100), limit: "50" }));
    return data.results.map(({ id, name }) => ({ id, name }));
  });
}
export async function saveCalendarBooking(key: string | null, data: BookingInput) {
  return handle(async () => {
    const record = await djangoFetch<Booking>(prefix + (key ? "/bookings/" + uid(key) + "/" : "/bookings/"), body(key ? "PATCH" : "POST", data));
    revalidatePath("/app/calendar");
    return record;
  });
}
export async function setCalendarBookingStatus(key: string, status: BookingState, expected: BookingExpected) {
  return handle(async () => {
    const record = await djangoFetch<Booking>(prefix + "/bookings/" + uid(key) + "/status/", body("POST", { status, expected }));
    revalidatePath("/app/calendar");
    return record;
  });
}
export async function calendarBookingHistory(key: string) {
  return handle(() => djangoFetch<{ history: History[] }>(prefix + "/bookings/" + uid(key) + "/history/"));
}
export async function calendarSchedule(kind: "branches" | "staff", key: string, pattern?: Record<string, Window[]>) {
  return handle(() => {
    if (!["branches", "staff"].includes(kind)) throw new Error("Неизвестный график.");
    return djangoFetch<{ hours: Record<string, Window[]> }>(prefix + "/schedules/" + kind + "/" + uid(key) + "/", pattern ? body("PUT", { hours: pattern }) : undefined);
  });
}
export async function calendarExceptions(day: string) {
  return handle(() => djangoFetch<{ exceptions: CalendarException[] }>(prefix + "/exceptions/?" + new URLSearchParams({ date: date(day) })));
}
export async function putCalendarException(day: string, scope: "branchId" | "resourceId", key: string, windows: Window[], label: string) {
  return handle(() => {
    if (!(scope === "branchId" || scope === "resourceId")) throw new Error("Неизвестный график.");
    return djangoFetch<CalendarException>(prefix + "/exceptions/", body("PUT", { date: date(day), [scope]: uid(key), windows, label }));
  });
}
export async function removeCalendarException(key: string) {
  return handle(() => djangoFetch<void>(prefix + "/exceptions/" + uid(key) + "/", { method: "DELETE" }));
}
export async function saveCalendarRules(rule: Rule) {
  return handle(() => djangoFetch<Rule>(prefix + "/rules/", body("PUT", rule)));
}

export async function createBusinessCalendarResource(input: { name: string; kind: string; branchId?: string; staffId?: string }) {
  return handle(() => djangoFetch<Resource>(prefix + "/resources/", body("POST", input)));
}
