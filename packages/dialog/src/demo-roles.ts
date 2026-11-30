import { DEMO_SNAPSHOT } from "./fixtures";
import type { KbSnapshot } from "./snapshot";
export const DEMO_ROLE_KEYS = ["autoservice", "clinic", "salon", "dental", "polyclinic", "other"] as const;
export type DemoRole = typeof DEMO_ROLE_KEYS[number];
const SPOKEN_NUMBERS: Record<string, DemoRole> = {
  один: "autoservice", первый: "autoservice", первая: "autoservice",
  два: "clinic", второй: "clinic", вторая: "clinic",
  три: "salon", третий: "salon", третья: "salon",
  четыре: "dental", четвертый: "dental", четвёртый: "dental", четвертая: "dental", четвёртая: "dental",
  пять: "polyclinic", пятый: "polyclinic", пятая: "polyclinic",
  шесть: "other", шестой: "other", шестая: "other",
};
const COMPANIES: Record<DemoRole, string> = { autoservice: "Автосервис «Мотор»", clinic: "Медцентр «Ала-Тоо»", salon: "Салон «Лаванда»", dental: "Стоматология «Улыбка»", polyclinic: "Городская поликлиника № 7", other: "Демонстрационная компания" };
const SERVICES: Record<DemoRole, [string, number | null, string[]?][]> = {
  autoservice: [["Замена масла", 150000, ["заменить масло", "поменять масло"]], ["Диагностика", 200000]],
  clinic: [["Приём терапевта", 120000, ["терапевт", "терапевта", "к терапевту"]], ["Общий анализ крови", 50000]],
  salon: [["Стрижка", 100000], ["Окрашивание", null]],
  dental: [["Консультация стоматолога", 80000], ["Установка винира", null]],
  polyclinic: [["Приём участкового терапевта", 0]],
  other: [["Консультация", null]],
};
/** Fictional, isolated demo facts. No automotive data is reused for medical roles. */
export function demoSnapshot(role: DemoRole): KbSnapshot {
  const base = structuredClone(DEMO_SNAPSHOT);
  base.company = { name: COMPANIES[role], sphere: role, description: "Вымышленная компания для демонстрации. Записи и цены тестовые.", advantages: [] };
  base.style.greeting = `Здравствуйте! ${COMPANIES[role]}, я AI-администратор. Это демонстрация, запись тестовая. Чем помочь?`;
  base.branches = [{
    id: `${role}-demo-branch`, name: "Демо-филиал", address: "Бишкек, ул. Примерная, 1 (вымышленный адрес)",
    hours: { mon: [["09:00", "18:00"]], tue: [["09:00", "18:00"]], wed: [["09:00", "18:00"]], thu: [["09:00", "18:00"]], fri: [["09:00", "18:00"]], sat: [], sun: [] },
    phones: [],
  }];
  base.services = SERVICES[role].map(([name, price, synonyms], i) => ({ id: `${role}-${i}`, name, synonyms: synonyms ?? [], priceType: price === null ? "after_inspection" : "exact", priceMin: price ?? undefined, currency: "KGS", durationMin: 30, staff: [] }));
  base.staff = [];
  base.faq = [{ id: `${role}-faq`, question: "Это настоящая компания?", synonyms: [], shortAnswer: "Это вымышленная компания. В демонстрации настоящие записи не создаются." }];
  base.booking = { order: role === "polyclinic" ? "Талонов сейчас нет. Можно оставить заявку в лист ожидания; в демо это симуляция." : "Создаём тестовую заявку. Реальную запись подтверждает администратор." };
  base.client = { required: ["Имя", "Телефон"], never: [] };
  base.handoff = { who: "Администратор", when: "После подключения", how: "callback", noAnswer: "В публичном демо оператор не подключён." };
  base.objections = {};
  base.stop.neverPromise = ["Подтверждённая запись без ответа администратора"];
  if (["clinic", "dental", "polyclinic"].includes(role)) {
    base.stop.neverPromise = ["Диагноз", "Лечение", "Медицинские рекомендации", "Гарантированное выздоровление"];
    base.stop.topics = ["Диагноз", "Назначение лекарств", "Дозировки"];
  }
  return base;
}
export function detectDemoRole(text: string): DemoRole | undefined {
  const input = text.toLowerCase().trim().replace(/[.!?]+$/, "").trim();
  const digit = /^([1-6])$/.exec(input);
  if (digit) return DEMO_ROLE_KEYS[Number(digit[1]) - 1];
  if (SPOKEN_NUMBERS[input]) return SPOKEN_NUMBERS[input];
  if (/поликлиник|цсм|участков/.test(input)) return "polyclinic";
  if (/стомат|зуб|дент/.test(input)) return "dental";
  if (/салон|красот|парикмах|стрижк/.test(input)) return "salon";
  if (/автосервис|шиномонтаж|сто\b|мотор|ремонт авто/.test(input)) return "autoservice";
  if (/клиник|медцентр|терапевт/.test(input)) return "clinic";
  if (/универсальн|другой бизнес|другая сфера/.test(input)) return "other";
  return undefined;
}

/** A role is selected explicitly, rather than merely mentioned in a question. */
export function isDemoRoleSelection(text: string): boolean {
  const input = text.toLowerCase().trim().replace(/[.!?]+$/, "").trim();
  if (!detectDemoRole(input)) return false;
  return !!SPOKEN_NUMBERS[input]
    || /^(?:[1-6]|автосервис|клиника|салон|стоматология|поликлиника|другая сфера|универсальная сфера)$/.test(input)
    || /^(?:а теперь|давай(?:те)?|выбери(?:те)?|роль|как будто)(?:\s|$)/.test(input);
}
