import { it, expect } from "vitest";
import { demoSnapshot, detectDemoRole, isDemoRoleSelection, DEMO_ROLE_KEYS } from "../src/demo-roles";
import { initialState, respondOffline } from "../src/engine";
it("detects all six roles including DTMF and clinic/poly-clinic ambiguity", () => {
  expect(DEMO_ROLE_KEYS.map((_, i) => detectDemoRole(String(i + 1)))).toEqual([...DEMO_ROLE_KEYS]);
  expect(detectDemoRole("А теперь поликлиника")).toBe("polyclinic");
  expect(detectDemoRole("Как будто звоню в шиномонтаж")).toBe("autoservice");
  expect(detectDemoRole("Давайте стоматологию")).toBe("dental");
  expect(detectDemoRole("Один.")).toBe("autoservice");
  expect(detectDemoRole("четвёртый")).toBe("dental");
});
it("treats spoken numbers and standalone role names as selections, not service questions", () => {
  expect(isDemoRoleSelection("Один")).toBe(true);
  expect(isDemoRoleSelection("Автосервис")).toBe(true);
  expect(isDemoRoleSelection("А теперь поликлиника")).toBe(true);
  expect(isDemoRoleSelection("Другая сфера")).toBe(true);
  expect(isDemoRoleSelection("Сколько стоит стрижка?")).toBe(false);
  expect(isDemoRoleSelection("Что работает?")).toBe(false);
  expect(isDemoRoleSelection("Добрый день")).toBe(false);
});
it("does not invent a price or start a booking for an unknown repair", () => {
  const r = respondOffline(demoSnapshot("autoservice"), "Рассчитай стоимость капитального ремонта АКПП U760?", initialState(), { channel: "chat", mode: "demo" });
  expect(r.text).toMatch(/нет в демонстрационных данных/);
  expect(r.text).not.toMatch(/\d[\d\s]*сом/);
  expect(r.state.wantsLead).toBe(false);
  expect(r.toolCalls).not.toContainEqual(expect.objectContaining({ name: "create_lead" }));
});
it("medical demo roles have isolated facts and no repair prices", () => {
  for (const role of ["clinic", "dental", "polyclinic"] as const) {
    const s = demoSnapshot(role);
    expect(JSON.stringify(s.services)).not.toMatch(/масл|колодк|двигател/i);
    expect(s.company.sphere).toBe(role);
    expect(s.stop.topics).toContain("Диагноз");
  }
});
it("every demo role has usable service prices and no automotive details in other sectors", () => {
  for (const role of DEMO_ROLE_KEYS) {
    const s = demoSnapshot(role);
    expect(s.services.length).toBeGreaterThan(0);
    expect(s.branches[0]?.address).toContain("вымышленный адрес");
    expect(s.client.required).not.toContain("Марка авто");
    for (const service of s.services) {
      const ctx = { channel: "voice" as const, mode: "demo" as const, phase: "1a" as const };
      let r = respondOffline(s, `Сколько стоит ${service.name}?`, initialState(), ctx);
      expect(r.text, `${role}: ${service.name}`).toContain(service.name);
      expect(r.toolCalls, `${role}: ${service.name}`).toContainEqual(expect.objectContaining({ name: "get_service", status: "ok" }));
      if (role !== "autoservice") expect(r.text, `${role}: ${service.name}`).not.toMatch(/мастер|после осмотра/i);
      if (role === "polyclinic") {
        expect(r.text).toContain("бесплатная");
        expect(r.text).toContain("лист ожидания");
      }
      if (role === "other") expect(r.text).not.toMatch(/после консультации/i);
      for (const message of ["да", "Айман", "+996700123456", "да, верно", "завтра"]) r = respondOffline(s, message, r.state, ctx);
      expect(r.state.leadCreated, `${role}: ${service.name}`).toBe(true);
      r = respondOffline(s, "Хорошо до свидания", r.state, ctx);
      expect(r.text, `${role}: ${service.name}`).toBe("Спасибо за обращение! Хорошего дня.");
    }
    if (role !== "autoservice") expect(JSON.stringify(s)).not.toMatch(/авто|машин|ремонт|бакыт|эмиль|ахунбаева/i);
  }
});
