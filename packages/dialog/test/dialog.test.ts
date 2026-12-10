import { describe, expect, it } from "vitest";
import { DEMO_SNAPSHOT as S, demoSnapshot, guardText, initialState, respondOffline, buildPrompt, buildSnapshot, parseLanguages, completeness, missingRequired, allowedTools } from "../src";

const ctx = { channel: "voice" as const, mode: "consult" as const };

describe("guard", () => {
  it("заменяет выдуманную цену", () => {
    expect(guardText("Замена масла стоит 999 сом.", S).actions).toContain("price_replaced");
  });
  it("пропускает цену из снимка", () => {
    expect(guardText("Замена масла стоит 1 500 сом.", S).actions).not.toContain("price_replaced");
  });
  it("блокирует «я человек»", () => {
    const r = guardText("Нет, я живой человек.", S);
    expect(r.actions).toContain("human_claim");
    expect(r.text).toMatch(/виртуальный помощник/);
  });
});

describe("engine", () => {
  it("цена «после осмотра» без чисел", () => {
    const r = respondOffline(S, "Сколько стоит ремонт двигателя?", initialState(), ctx);
    expect(r.text).toMatch(/после осмотра/);
    expect(r.text).not.toMatch(/\d/);
  });
  it("честно отвечает на «вы робот?»", () => {
    expect(respondOffline(S, "Вы робот?", initialState(), ctx).text).toMatch(/виртуальный помощник/);
  });
  it("жалоба → передача человеку", () => {
    expect(respondOffline(S, "У меня жалоба, вы испортили машину", initialState(), ctx).handoff?.reason).toBe("complaint");
  });
  it("в режиме заявок get_service запрещён", () => {
    const r = respondOffline(S, "Сколько стоит замена масла?", initialState(), { channel: "voice", mode: "leads" });
    expect(r.toolCalls.find((t) => t.name === "get_service")?.status).toBe("rejected");
    expect(r.text).not.toMatch(/1\s?500/);
  });
  it("собирает заявку без переспрашивания", () => {
    let st = initialState();
    let r = respondOffline(S, "Хочу записаться на замену масла завтра в 11:00", st, ctx);
    st = r.state;
    expect(st.fields.service).toBe("Замена масла");
    r = respondOffline(S, "Меня зовут Азамат", st, ctx);
    st = r.state;
    r = respondOffline(S, "0555 12 34 56", st, ctx);
    expect(r.toolCalls.some((t) => t.name === "create_lead" && t.status === "ok")).toBe(true);
    expect(r.state.fields.phone).toBe("+996555123456");
  });
  it("принимает короткое имя и завершает публичный сценарий без повторных вопросов", () => {
    const snap = demoSnapshot("autoservice");
    const demo = { channel: "voice" as const, mode: "demo" as const, phase: "1a" as const };
    let r = respondOffline(snap, "Сколько стоит замена масла?", initialState(), demo);
    expect(r.text).toContain("1 500 сом");
    r = respondOffline(snap, "да", r.state, demo);
    expect(r.text).toBe("Как к вам обращаться?");
    r = respondOffline(snap, "айман", r.state, demo);
    expect(r.state.fields.name).toBe("айман");
    expect(r.text).toBe("Подскажите номер телефона для связи.");
    r = respondOffline(snap, "+996 700 123 456", r.state, demo);
    expect(r.text).toContain("+996700123456");
    expect(r.state.fields.phone).toBeUndefined();
    expect(r.state.pendingPhone).toBe("+996700123456");
    r = respondOffline(snap, "да, верно", r.state, demo);
    expect(r.text).toBe("Когда вам удобно приехать?");
    r = respondOffline(snap, "завтра", r.state, demo);
    expect(r.state.leadCreated).toBe(true);
    expect(r.toolCalls).toContainEqual(expect.objectContaining({ name: "create_lead", status: "ok" }));
    r = respondOffline(snap, "хорошо", r.state, demo);
    expect(r.text).not.toContain("Как к вам обращаться");
    expect(r.toolCalls).toHaveLength(0);
  });
  it("не переходит к времени, пока номер не подтверждён, и принимает исправление", () => {
    const snap = demoSnapshot("clinic");
    const demo = { channel: "voice" as const, mode: "demo" as const, phase: "1a" as const };
    let r = respondOffline(snap, "Сколько стоит приём терапевта?", initialState(), demo);
    for (const phrase of ["да", "Исхак", "+996700123456"]) r = respondOffline(snap, phrase, r.state, demo);
    expect(r.state.pendingPhone).toBe("+996700123456");
    expect(r.state.fields.phone).toBeUndefined();
    expect(r.toolCalls.some((t) => t.name === "create_lead")).toBe(false);

    r = respondOffline(snap, "нет", r.state, demo);
    expect(r.text).toMatch(/номер заново/);
    expect(r.state.pendingPhone).toBeUndefined();
    r = respondOffline(snap, "+996701234567", r.state, demo);
    expect(r.state.pendingPhone).toBe("+996701234567");
    r = respondOffline(snap, "0 502 57 50 07:00", r.state, demo);
    expect(r.text).toMatch(/Верно/);
    expect(r.state.fields.preferred_time).toBeUndefined();
    expect(r.state.leadCreated).toBe(false);
    r = respondOffline(snap, "нет, +996701234567", r.state, demo);
    expect(r.state.pendingPhone).toBe("+996701234567");
    r = respondOffline(snap, "+996700123456 нет, +996701234567", r.state, demo);
    expect(r.state.pendingPhone).toBe("+996701234567");
    r = respondOffline(snap, "да", r.state, demo);
    expect(r.text).toBe("Когда вам удобно приехать?");
    expect(r.state.fields.phone).toBe("+996701234567");
    r = respondOffline(snap, "нет, номер неверный", r.state, demo);
    expect(r.text).toMatch(/номер заново/);
    expect(r.state.fields.phone).toBeUndefined();
    r = respondOffline(snap, "+996701234567", r.state, demo);
    r = respondOffline(snap, "да", r.state, demo);
    r = respondOffline(snap, "завтра", r.state, demo);
    expect(r.state.leadCreated).toBe(true);
  });
  it("в публичном демо не обещает реальный перевод оператору", () => {
    const r = respondOffline(demoSnapshot("autoservice"), "Позовите администратора", initialState(), { channel: "voice", mode: "demo", phase: "1a" });
    expect(r.text).toContain("оператор не подключён");
    expect(r.text).toContain("заявка не сохраняется");
    expect(r.toolCalls).toHaveLength(0);
  });
  it("после тестовой заявки отвечает на прощание, а не оставляет пустую реплику", () => {
    const r = respondOffline(demoSnapshot("autoservice"), "Хорошо до свидания", { ...initialState(), wantsLead: true, leadCreated: true }, { channel: "voice", mode: "demo", phase: "1a" });
    expect(r.text).toBe("Спасибо за обращение! Хорошего дня.");
    expect(r.toolCalls).toContainEqual(expect.objectContaining({ name: "end_call", status: "ok" }));
  });
  it("понимает просьбу об услуге без явного вопроса о цене", () => {
    const r = respondOffline(demoSnapshot("autoservice"), "Надо заменить масло", initialState(), { channel: "voice", mode: "demo", phase: "1a" });
    expect(r.text).toContain("Замена масла");
    expect(r.text).toContain("Записать вас?");
  });
  it("короткое распознанное название услуги всё равно даёт полезный ответ", () => {
    const r = respondOffline(demoSnapshot("clinic"), "Терапевта", initialState(), { channel: "voice", mode: "demo", phase: "1a" });
    expect(r.text).toContain("1 200 сом");
    expect(r.text).toContain("Записать вас?");
  });
  it("промпт не содержит незаполненных переменных", () => {
    expect(buildPrompt(S, ctx)).not.toMatch(/\{\{/);
  });
});

describe("questionnaire", () => {
  it("converts old and new language values without losing older codes", () => {
    expect(parseLanguages("ru, ky\nkk")).toEqual(["ru", "ky", "kk"]);
    expect(parseLanguages(["ru, ky", "en", "xx"])).toEqual(["ru", "ky", "en", "xx"]);
    const snapshot = buildSnapshot({ version: 2, fields: { "style.languages": "ru, ky" }, branches: [], services: [], staff: [], faq: [] });
    expect(snapshot.style.languages).toEqual(["ru", "ky"]);
  });
  it("пустая анкета — 0% и список обязательных", () => {
    expect(completeness({}, { services: 0, staff: 0, faq: 0 })).toBe(0);
    expect(missingRequired({}, { services: 0, staff: 0, faq: 0 }).length).toBeGreaterThan(10);
  });
  it("фаза 1а не включает функции записи", () => {
    expect(allowedTools("booking", "1a").map((t) => t.name)).not.toContain("book_slot");
  });
});
