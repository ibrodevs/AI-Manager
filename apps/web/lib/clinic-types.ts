export type ClinicOption = { id: string; name: string };
export type ClinicHours = Partial<Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", { start: string; end: string }[]>>;
export type ClinicRoom = ClinicOption & { branchId: string };
export type ClinicDistrict = ClinicRoom & { coverage: string };
export type ClinicDoctor = ClinicOption & { specialtyId: string; roomId: string; districtId: string | null; staffId: string | null; active: boolean; hours: ClinicHours };
export type ClinicPolicy = { id: string; branchId: string; attachmentRequired: boolean; bookingNoticeMinutes: number; confirmMinutes: number };
export type ClinicTicket = { id: string; doctorId: string; doctorName: string; specialtyName: string; room: string; startsAt: string; endsAt: string; opensAt: string; state: string; patientName: string };
export type ClinicWaiting = { id: string; name: string; doctorId: string | null; specialtyId: string | null; districtId: string | null; state: string; startsAt: string; endsAt: string; consentAt: string; priority: number; preference: string; position: number | null; expiresAt: string | null };
export type ClinicEvent = { id: string; ticketId: string | null; waitId: string | null; kind: string; at: string; delivery: string };
export type ClinicView = {
  timezone: string; staff: ClinicRoom[]; branches: ClinicOption[]; specialties: ClinicOption[]; rooms: ClinicRoom[]; districts: ClinicDistrict[]; doctors: ClinicDoctor[]; policies: ClinicPolicy[];
  tickets: ClinicTicket[]; waiting: ClinicWaiting[]; events: ClinicEvent[]; legacyTickets: number; legacyWaits: number;
  legacyTicketRows?: { id: string; doctor: string; specialty: string; startsAt: string; status: string }[];
  legacyWaitRows?: { id: string; scope: string; position: number; status: string }[];
};
export type ClinicPatient = ClinicOption & { phoneEnding: string };
export type ClinicDirectoryKind = "specialties" | "rooms" | "districts" | "doctors" | "policies";
export type ClinicTicketAction = "reserve" | "confirm" | "release" | "move" | "withdraw" | "complete" | "no-show";
export type ClinicWaitAction = "accept" | "decline" | "remove";
