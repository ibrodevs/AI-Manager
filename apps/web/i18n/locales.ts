/** Языки интерфейса. en временно скрыт до завершения перевода. */
export const LOCALES = ["ru", "ky"] as const;
export type Locale = (typeof LOCALES)[number];

/** Название языка пишем на нём самом: его ищут, когда интерфейс включён на чужом */
export const LOCALE_NAMES: Record<Locale, string> = { ru: "Русский", ky: "Кыргызча" };
