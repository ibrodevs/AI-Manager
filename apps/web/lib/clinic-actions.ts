"use server";

import { revalidatePath } from "next/cache";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import type { ClinicDirectoryKind, ClinicPatient, ClinicTicketAction, ClinicWaitAction } from "./clinic-types";

const directory = ["specialties", "rooms", "districts", "doctors", "policies"];
const ticketActions = ["reserve", "confirm", "release", "move", "withdraw", "complete", "no-show"];
const waitActions = ["accept", "decline", "remove"];

function id(value: string) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) return invalid();
  return value;
}
function invalid(): never { throw new DjangoError("Недопустимое действие.", 400); }
async function execute<T>(fn: () => Promise<T>, refresh = true) {
  if (!isDjango) return { ok: false as const, error: "Клиника доступна только с сервером Django." };
  try {
    const result = await fn();
    if (refresh) { revalidatePath("/app/clinic"); revalidatePath("/app/calendar"); }
    return { ok: true as const, data: result };
  } catch (error) {
    return { ok: false as const, error: error instanceof DjangoError ? error.message : "Не удалось выполнить действие." };
  }
}
const post = (company: string, path: string, data: unknown, method = "POST") => djangoFetch(`/business/clinic/${path}`, {
  method, companyId: id(company), body: JSON.stringify(data), passDetail: true,
});
export async function clinicPatientSearch(company: string, term: string) {
  return execute(() => djangoFetch<{ results: ClinicPatient[] }>(`/business/clinic/patients/?${new URLSearchParams({ search: term.trim().slice(0, 100) })}`, {
    companyId: id(company),
  }), false);
}
export async function clinicSaveDirectory(company: string, kind: ClinicDirectoryKind, obj: string | null, data: Record<string, unknown>) {
  return execute(() => {
    if (!directory.includes(kind)) return invalid();
    return post(company, `directory/${kind}/${obj ? `${id(obj)}/` : ""}`, data, obj ? "PATCH" : "POST");
  });
}
export async function clinicIssueTickets(company: string, data: { doctorId: string; startsAt: string[]; opensAt: string; durationMinutes: number }) {
  return execute(() => post(company, "tickets/", data));
}
export async function clinicWriteTicket(company: string, ticket: string, action: ClinicTicketAction, data?: Record<string, unknown>) {
  return execute(() => {
    if (!ticketActions.includes(action)) return invalid();
    return post(company, `tickets/${id(ticket)}/${action}/`, data ?? {});
  });
}
export async function clinicJoinWait(company: string, data: Record<string, unknown>) {
  return execute(() => post(company, "wait/", data));
}
export async function clinicWriteWait(company: string, wait: string, action: ClinicWaitAction) {
  return execute(() => {
    if (!waitActions.includes(action)) return invalid();
    return post(company, `wait/${id(wait)}/${action}/`, {});
  });
}
