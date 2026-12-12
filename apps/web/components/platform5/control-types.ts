export type ControlIdentity = { roles: string[]; capabilities: string[]; tenantAccessGranted: false };
export const roleLabels: Record<string, string> = {
  platform_owner: "Владелец платформы", sales: "Отдел продаж", moderator: "Модератор",
  support: "Поддержка", finance: "Финансовый отдел", engineer: "Инженер",
};
export const companyStates: Record<string, string> = {
  onboarding: "Настройка", moderation: "На модерации", active: "Активна", suspended: "Заблокирована", closed: "Закрыта",
};
