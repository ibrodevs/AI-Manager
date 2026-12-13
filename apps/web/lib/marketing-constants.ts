export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"] as const;
export const MARKETING_SOURCES = ["home", "contacts", "pricing", "demo", "business"] as const;
export type MarketingSource = typeof MARKETING_SOURCES[number];

export const SITE_PAGES = [
  ["/features", "Возможности"],
  ["/industries", "Отрасли"],
  ["/pricing", "Тарифы"],
  ["/demo", "Демо"],
  ["/try", "Ваш бизнес"],
  ["/security", "Безопасность"],
  ["/faq", "FAQ"],
  ["/contacts", "Контакты"],
  ["/blog", "Блог и кейсы"],
] as const;
