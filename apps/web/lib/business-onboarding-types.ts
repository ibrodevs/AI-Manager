export type Hours = Record<string, { start: string; end: string }[]>;
export type AssistantConfiguration = {
  name: string; primaryLanguage: string; additionalLanguages: string[]; voice: string; tone: string;
  greeting: string; answerStyle: string; rules: string; hours: Hours; stopTopics: string[];
  complaintRules: string; handoffRules: string; endingRules: string; mode: string;
};
export type ConnectionPlan = { telephony: string; channels: string[]; };
export type CompanyDraft = {
  name: string; sphere: string; timezone: string; currency: string; country: string; contactEmail: string;
  contactPhone: string; hours: Hours; status: string;
};
export type AssistantRevision = { version: number; configuration: AssistantConfiguration; createdAt: string };
export type WizardState = {
  companyId: string; currentStep: number; revision: number; progress: number;
  steps: { step: number; title: string; complete: boolean; missing: { key: string; label: string }[]; }[];
  company: CompanyDraft;
  counts: { branches: number; services: number; staff: number; knowledgeVersion: number | null };
  template: { sections: string[]; stopTopics: string[]; hints: string[] };
  assistant: Omit<AssistantRevision, "createdAt"> | null;
  connectionPlan: Partial<ConnectionPlan>;
  moderator: { status: string; reason: string; submittedAt: string | null } | null;
  actualAiStatus: "not_connected";
};
export type WizardPatch = { step: number; revision: number; company?: Partial<CompanyDraft>; assistant?: AssistantConfiguration; connectionPlan?: ConnectionPlan };
export const WIZARD = "/business/onboarding/";
