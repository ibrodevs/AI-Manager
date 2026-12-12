export const crmStages = ["new", "in_progress", "awaiting_reply", "scheduled", "completed", "cancelled", "closed"] as const;
export type CRMStage = typeof crmStages[number];
export type CRMTransitions = Record<CRMStage, CRMStage[]>;

export function allowedCRMStages(current: CRMStage, transitions: CRMTransitions): CRMStage[] {
  return crmStages.filter(stage => stage === current || transitions[current]?.includes(stage));
}

export type CRMRole = "owner" | "admin" | "staff";
export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type Contact = {
  id: string; name: string; phone: string | null; email: string; organization: string;
  channels: string[]; tags: string[]; source: string; assigneeId: string | null; archivedAt?: string | null;
};
export type Note = { id: string; text: string; at: string; authorId: string | null };
export type ContactHistory = { kind: string; id: string; at: string; label: string; conversationId?: string };
export type ContactDetail = Contact & { canEdit: boolean; history: ContactHistory[]; notes: Note[] };
export type Lead = {
  id: string; title: string; number: number; status: CRMStage; type: string; priority: "normal" | "urgent";
  tags: string[]; contactId: string | null; assigneeId: string | null; dueAt: string | null; source: string;
};
export type LeadDetail = Lead & { contact: Contact | null; files: { id: string; name: string; mediaType: string; at: string }[];
  history: { id: string; action: string; at: string; comment: string; before: { status?: string }; after: { status?: string } }[] };
export type Assignee = { id: string; name: string };
export type Query = Record<string, string | undefined>;
