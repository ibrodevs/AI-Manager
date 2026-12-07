import { describe, expect, it } from "vitest";
import { can, seesOnlyOwn } from "@/lib/permissions";
import { formatDuration, formatMoney, toE164, plural, leadEventStatus } from "@/lib/format";
import { matchSearch } from "@/lib/use-list-state";
import ru from "@/messages/ru.json";

describe("права (раздел 05)", () => {
  it("публикует анкету только собственник", () => {
    expect(can("owner", "publish")).toBe(true);
    expect(can("admin", "publish")).toBe(false);
  });
  it("админ редактирует анкету по разрешению", () => {
    expect(can("admin", "edit_questionnaire")).toBe(false);
    expect(can("admin", "edit_questionnaire", { edit_questionnaire: true })).toBe(true);
  });
  it("бухгалтер видит только тариф", () => {
    expect(can("accountant", "view_billing")).toBe(true);
    expect(can("accountant", "view_ops")).toBe(false);
  });
  it("сотрудник видит своё", () => expect(seesOnlyOwn("staff")).toBe(true));
  it("менеджер меняет только статус, а бухгалтер не редактирует CRM", () => {
    expect(can("staff", "change_lead_status")).toBe(true);
    expect(can("staff", "edit_leads")).toBe(false);
    expect(can("accountant", "change_lead_status")).toBe(false);
    for (const role of ["owner", "admin"] as const) {
      expect(can(role, "edit_leads")).toBe(true);
      expect(can(role, "change_lead_status")).toBe(true);
    }
    expect(can("admin", "manage_team")).toBe(false);
    expect(can("admin", "view_billing")).toBe(false);
  });
});

describe("форматы", () => {
  it("деньги из минорных единиц", () => expect(formatMoney(150000, "KGS")).toMatch(/1\s500 сом/));
  it("телефон в E.164", () => expect(toE164("0555 12 34 56")).toBe("+996555123456"));
  it("неверный телефон", () => expect(toE164("123")).toBeNull());
  it("статус в истории заявки из Django и демо", () => {
    expect(leadEventStatus({ status: "in_progress", title: "Тест" })).toBe("in_progress");
    expect(leadEventStatus("new")).toBe("new");
    expect(leadEventStatus({ title: "Тест" })).toBeUndefined();
  });
  it("длительность", () => expect(formatDuration(125)).toBe("02:05"));
  it("склонение", () => expect(plural(3, "минута", "минуты", "минут")).toBe("минуты"));
});

describe("поиск в списках", () => {
  it("не принимает цифры в запросе с названием за совпадение в имени", () => {
    expect(matchSearch("QA Компания 03.12", "QA Контакт 03.12", "+1 202 555 0198", "")).toBe(false);
  });
  it("ищет телефон независимо от пробелов и скобок", () => {
    expect(matchSearch("+1 (202) 555-0198", "+12025550198")).toBe(true);
  });
});

describe("i18n", () => {
  it("кнопки — глаголом, обращение на «вы»", () => {
    expect(ru.common.save).toBe("Сохранить");
    expect(JSON.stringify(ru)).not.toMatch(/\bты\b/);
  });
});
