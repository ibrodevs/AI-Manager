import { test, expect, type BrowserContext } from "@playwright/test";
import { createHmac } from "node:crypto";

// Uses seed_demo (DEBUG only). No provider calls and no production credentials.
const password = process.env.E2E_OWNER_PASSWORD ?? "local-e2e-password-only";
const email = process.env.E2E_OWNER_EMAIL ?? "demo.owner@example.com";
const backend = process.env.E2E_DJANGO_URL ?? "http://127.0.0.1:8000/api/v1";
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>> = [];
let token = "";
const run = Date.now().toString(36);
function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest(); const offset = mac[19]! & 15;
  return ((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}
test.describe.configure({ mode: "serial" });
test("Django: password + required TOTP enrolment, session survives reload", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  const otp = page.getByLabel("Код из приложения аутентификации");
  await expect(otp).toBeVisible();
  const secret = process.env.E2E_TOTP_SECRET ?? await page.locator("code").textContent();
  expect(secret).toBeTruthy();
  await otp.fill(totp(secret!.trim()));
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 20_000 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Обзор", exact: true })).toBeVisible();
  cookies = await context.cookies(); token = cookies.find((c) => c.name === "all_django_session")!.value;
});
test.beforeEach(async ({ context }) => { if (cookies.length) await context.addCookies(cookies); });
test("Django: owner manages a number and reload keeps its unverified state", async ({ page }) => {
  const phone = `+996555${String(Date.now() % 1_000_000).padStart(6, "0")}`;
  await page.goto("/app/settings/numbers");
  await page.getByRole("textbox", { name: "Номер (международный формат)" }).fill(phone);
  await page.getByRole("textbox", { name: "Оператор" }).fill("E2E operator");
  await page.getByRole("button", { name: "Добавить номер" }).click();
  await expect(page.getByRole("row").filter({ hasText: "E2E operator" })).toContainText("Номер добавлен");
  await page.reload();
  const row = page.getByRole("row").filter({ hasText: "E2E operator" });
  await expect(row).toContainText("номер назначения");
  await expect(row).toContainText("SIP-линия");
  await row.getByRole("button", { name: "Изменить" }).click();
  await page.getByRole("textbox", { name: "Оператор" }).fill("E2E updated");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "E2E updated" })).toBeVisible();
  await page.reload();
  const updated = page.getByRole("row").filter({ hasText: "E2E updated" });
  await expect(updated).toContainText("Номер добавлен");
  page.once("dialog", (dialog) => dialog.accept());
  await updated.getByRole("button", { name: "Удалить" }).click();
  await expect(updated.getByRole("button", { name: "Удалить" })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "E2E updated" })).toHaveCount(0);
});
test("Django: integrations show verified status and requirements on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/integrations");
  await expect(page.getByText("Ещё не реализована", { exact: true })).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Подключить" })).toHaveCount(0);
  await page.getByRole("button", { name: "Подробнее" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("токена на сервере");
  await expect(page.getByRole("dialog")).toContainText("Данные не передаются");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
test("Django: owner saves and clears a company sales script without an AI provider", async ({ page, request }) => {
  const script = `Уточни потребность клиента и предложи оставить заявку ${run}.`;
  const headers = { Authorization: `Bearer ${token}` };
  await page.goto("/app/assistant");
  const field = page.getByRole("textbox", { name: "Как вести разговор" });
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  await field.fill(script);
  await expect(field).toHaveValue(script);
  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(async () => {
    const response = await request.get(`${backend}/read/getAssistant/`, { headers });
    return (await response.json()).salesScript;
  }).toBe(script);
  await page.reload({ waitUntil: "networkidle" });
  await expect(field).toHaveValue(script);

  await field.fill("");
  await expect(field).toHaveValue("");
  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(async () => {
    const response = await request.get(`${backend}/read/getAssistant/`, { headers });
    return (await response.json()).salesScript;
  }).toBe("");
  await page.reload();
  await expect(field).toHaveValue("");
});
test("Django: create lead in UI, reload, verify via independent REST read", async ({ page, request }) => {
  await page.goto("/app/leads?create=1");
  const title = `Django UI ${run}`;
  await page.getByLabel("Описание", { exact: true }).fill(title);
  await page.getByLabel("Телефон", { exact: true }).fill("+996555000301");
  await page.getByLabel("Имя", { exact: true }).fill("Тестовый клиент");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await page.waitForURL(/open=/); await page.reload();
  await expect(page.getByText(title).first()).toBeVisible();
  const response = await request.get(`${backend}/leads/`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok()).toBeTruthy();
  expect((await response.json()).results.some((x: { title: string }) => x.title === title)).toBeTruthy();
});
test("Django: all enabled cabinet screens render using real API data", async ({ page }) => {
  for (const path of ["calls", "contacts", "knowledge", "assistant", "inbox", "calendar", "analytics", "team", "billing", "settings/company", "settings/notifications", "settings/security", "integrations"]) {
    const response = await page.goto(`/app/${path}`);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByText("Application error", { exact: false })).toHaveCount(0);
  }
  await page.screenshot({ path: "test-results/django-cabinet.png", fullPage: true });
});
test("Django: lead status update persists and records history", async ({ page, request }) => {
  const headers = { Authorization: `Bearer ${token}` };
  const leads = await (await request.get(`${backend}/read/listLeads/`, { headers })).json();
  const lead = leads.find((x: { title: string }) => x.title === `Django UI ${run}`);
  expect(lead).toBeTruthy();
  await page.goto(`/app/leads?open=${lead.id}`);
  await page.getByTestId("lead-card").getByRole("button", { name: "Закрыть успешно", exact: true }).click();
  await expect.poll(async () => (await (await request.get(`${backend}/leads/${lead.id}/`, { headers })).json()).status).toBe("won");
  await page.reload();
  const detail = await (await request.get(`${backend}/read/getLead/?id=${lead.id}`, { headers })).json();
  expect(detail.events.some((x: { action: string; after?: { status: string } }) => x.action === "status" && x.after?.status === "won")).toBeTruthy();
});
test("Django: publish knowledge, keep snapshot immutable and rollback through UI", async ({ page, request }) => {
  const headers = { Authorization: `Bearer ${token}` };
  async function state() { return (await request.get(`${backend}/read/getQuestionnaire/`, { headers })).json(); }
  const before = await state();
  await page.goto("/app/knowledge");
  const name = page.locator('[id="f-company.name"]');
  await name.fill(`Published ${run}`);
  await expect.poll(async () => (await state()).fields["company.name"]).toBe(`Published ${run}`);
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Опубликовать", exact: true }).click();
  await expect.poll(async () => (await state()).published.version).toBe(before.draft.version);
  await name.fill(`Draft ${run}`);
  await expect.poll(async () => (await state()).fields["company.name"]).toBe(`Draft ${run}`);
  const exported = await (await request.get(`${backend}/export/`, { headers })).json();
  const published = exported.questionnaires.find((q: { version: number }) => q.version === before.draft.version);
  expect(published.snapshot.fields["company.name"]).toBe(`Published ${run}`);
  await page.getByRole("button", { name: "Откатить", exact: true }).click();
  await page.getByRole("menuitem").filter({ hasText: `v${before.published.version} ·` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Откатить", exact: true }).click();
  await expect.poll(async () => (await state()).published.version).toBe(before.draft.version + 1);
  expect((await state()).fields["company.name"]).toBe(before.fields["company.name"]);
});
test("Django: assistant either reports missing provider or saves a real lead", async ({ page, request }) => {
  await page.goto("/app/assistant");
  await page.getByTestId("start-text").click();
  async function say(text: string) {
    const n = await page.locator('[data-speaker="ai"]').count();
    await page.getByTestId("chat-input").fill(text); await page.getByTestId("chat-send").click();
    await expect(page.locator('[data-speaker="ai"]')).toHaveCount(n + 1);
    return await page.locator('[data-speaker="ai"]').last().innerText();
  }
  const firstReply = await say("Сколько стоит замена масла?");
  if (process.env.E2E_REAL_AI !== "1") {
    expect(firstReply).toContain("AI-ассистент не подключён: нет настроенного провайдера.");
    const response = await request.get(`${backend}/read/listLeads/`, { headers: { Authorization: `Bearer ${token}` } });
    expect((await response.json()).some((lead: { source: string; contactPhone: string }) => lead.source === "chat" && lead.contactPhone === "+996555000302")).toBeFalsy();
    return;
  }
  expect(firstReply).toMatch(/1\s?500/);
  await say("Хочу записаться на замену масла завтра");
  const reply = await say("Меня зовут Азамат, телефон +996 555 000 302");
  expect(reply).toMatch(/заявк[аи]|уточн/i);
  const r = await request.get(`${backend}/read/listLeads/`, { headers: { Authorization: `Bearer ${token}` } });
  const leads = await r.json();
  const lead = leads.find((x: { source: string; contactPhone: string }) => x.source === "chat" && x.contactPhone === "+996555000302");
  expect(lead).toBeTruthy();
  const dialog = await (await request.get(`${backend}/read/getConversation/?id=${lead.sourceId}`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect(dialog.messages.some((m: { author: string }) => m.author === "ai")).toBeTruthy();
  const unknown = await say("Сколько стоит ремонт космического корабля?");
  expect(unknown).toMatch(/уточн|администратор|подскажите.*услуг|нет.*информац/i);
  expect(unknown).not.toMatch(/\d[\d\s]*сом/);
});
test("Django: settings persist through UI and do not enable a phone line", async ({ page, request }) => {
  await page.goto("/app/settings/company");
  const form = page.locator("form").first();
  const name = form.locator("input").first();
  await name.fill(`Демо Мотор ${run}`);
  await form.getByRole("button", { name: "Сохранить", exact: true }).click();
  await page.reload(); await expect(name).toHaveValue(`Демо Мотор ${run}`);
  const r = await request.get(`${backend}/read/getCompany/`, { headers: { Authorization: `Bearer ${token}` } });
  expect((await r.json()).aiMode).toBe("off");
});
test("Django: manual contact persists after reload and independent API read", async ({ page, request }) => {
  const name = `Contact ${run}`;
  await page.goto("/app/contacts");
  await page.getByRole("button", { name: "Создать", exact: true }).first().click();
  await page.getByLabel("Имя", { exact: true }).fill(name);
  await page.getByRole("textbox", { name: "Телефон", exact: true }).fill("+996555000309");
  await page.getByLabel("Компания (необязательно)", { exact: true }).fill("E2E organization");
  await page.getByRole("checkbox", { name: "Telegram" }).check();
  await page.getByRole("dialog").getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  await page.getByPlaceholder("Имя, телефон или компания").fill("E2E organization");
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  await page.getByText(name, { exact: true }).first().click();
  await page.getByRole("button", { name: "E2E organization" }).click();
  const companyEdit = page.locator("input[value='E2E organization']:not([data-page-search])");
  await companyEdit.fill("Updated organization");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Updated organization" })).toBeVisible();
  await page.getByRole("checkbox", { name: "WhatsApp" }).click();
  await expect(page.getByRole("checkbox", { name: "WhatsApp" })).toBeChecked();
  await page.reload();
  const response = await request.get(`${backend}/read/listContacts/`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok()).toBeTruthy();
  expect((await response.json()).find((c: { name: string }) => c.name === name)).toMatchObject({ organization: "Updated organization", channels: ["phone", "telegram", "whatsapp"] });
});
test("Django: unpaid line shows a concrete error without enabling AI", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Включить", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Необходимо оплатить" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /AI:.*Выключен/ })).toBeVisible();
  await page.getByRole("button", { name: /AI:.*Выключен/ }).click();
  await page.getByRole("menuitem", { name: /Включён/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Необходимо оплатить" }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /AI:.*Выключен/ })).toBeVisible();
});
test("Django: staff changes only an assigned lead status; admin and owner edit CRM", async ({ browser, page, request }) => {
  async function member(role: "staff" | "admin") {
    const address = `e2e.${role}.${run}@example.com`;
    const invited = await request.post(`${backend}/commands/inviteMember/`, {
      headers: { Authorization: `Bearer ${token}` }, data: { args: [{ contact: address, role }] },
    });
    expect(invited.ok()).toBeTruthy();
    const inviteToken = (await invited.json()).inviteUrl.split("/invite/")[1];
    const accepted = await request.post(`${backend}/auth/accept-invite/`, { data: { token: inviteToken, password, name: `E2E ${role}` } });
    expect(accepted.status()).toBe(201);
    const ctx = await browser.newContext(); const memberPage = await ctx.newPage();
    await memberPage.goto("/login");
    await memberPage.getByLabel("Email", { exact: true }).fill(address);
    await memberPage.getByLabel("Пароль", { exact: true }).fill(password);
    await memberPage.getByRole("button", { name: "Войти", exact: true }).click();
    await expect(memberPage).toHaveURL(/\/app$/, { timeout: 20_000 });
    return { ctx, memberPage };
  }
  const staff = await member("staff");
  const admin = await member("admin");
  try {
    const staffToken = (await staff.ctx.cookies()).find((c) => c.name === "all_django_session")!.value;
    const staffSession = await (await request.get(`${backend}/auth/session/`, { headers: { Authorization: `Bearer ${staffToken}` } })).json();
    const lead = await (await request.post(`${backend}/commands/createLead/`, {
      headers: { Authorization: `Bearer ${token}` }, data: { args: [{ title: `Assigned ${run}`, type: "other", phone: "+996555000312" }] },
    })).json();
    const own = await (await request.post(`${backend}/commands/createLead/`, {
      headers: { Authorization: `Bearer ${token}` }, data: { args: [{ title: `Owner ${run}`, type: "other", phone: "+996555000313" }] },
    })).json();
    const headers = { Authorization: `Bearer ${token}` };
    expect((await request.post(`${backend}/commands/updateLead/`, { headers, data: { args: [lead.id, { assigneeId: staffSession.userId }] } })).ok()).toBeTruthy();
    await staff.memberPage.goto(`/app/leads?open=${lead.id}`);
    await expect(staff.memberPage.getByText(`Owner ${run}`, { exact: true })).toHaveCount(0);
    await expect(staff.memberPage.getByRole("button", { name: "Создать", exact: true })).toHaveCount(0);
    await expect(staff.memberPage.getByTestId("lead-card").getByText(`Assigned ${run}`, { exact: true })).toBeVisible();
    await expect(staff.memberPage.getByTestId("lead-card").getByRole("button", { name: `Assigned ${run}` })).toHaveCount(0);
    await staff.memberPage.getByTestId("lead-card").getByRole("button", { name: "Новая" }).click();
    await staff.memberPage.getByRole("menuitem", { name: "В работе" }).click();
    await expect(staff.memberPage.getByTestId("lead-card").getByRole("button", { name: "В работе" })).toBeVisible();
    await staff.memberPage.reload();
    await expect(staff.memberPage.getByTestId("lead-card").getByRole("button", { name: "В работе" })).toBeVisible();
    expect((await request.post(`${backend}/commands/updateLead/`, { headers: { Authorization: `Bearer ${staffToken}` }, data: { args: [lead.id, { status: "won", title: "Forbidden" }] } })).status()).toBe(403);
    expect((await request.post(`${backend}/commands/updateLead/`, { headers: { Authorization: `Bearer ${staffToken}` }, data: { args: [own.id, { status: "won" }] } })).status()).toBe(404);
    await staff.memberPage.goto("/app/contacts");
    await expect(staff.memberPage.getByRole("button", { name: "Создать", exact: true })).toHaveCount(0);
    await staff.memberPage.goto("/app/calendar");
    await expect(staff.memberPage.getByRole("button", { name: "Новая запись" })).toHaveCount(0);
    await admin.memberPage.goto("/app/calendar");
    await expect(admin.memberPage.getByRole("button", { name: "Новая запись" })).toBeVisible();
    await admin.memberPage.goto(`/app/leads?open=${lead.id}`);
    await expect(admin.memberPage.getByTestId("lead-card").getByRole("button", { name: `Assigned ${run}` })).toBeVisible();
    await page.goto(`/app/leads?open=${lead.id}`);
    await expect(page.getByTestId("lead-card").getByRole("button", { name: "В работе" })).toBeVisible();
  } finally { await staff.ctx.close(); await admin.ctx.close(); }
});
test("Django: invalid password does not create a session", async ({ browser }) => {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto("/login"); await page.getByLabel("Email", { exact: true }).fill(email); await page.getByLabel("Пароль", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByTestId("login-error")).toHaveText("Неверный email или пароль.");
  expect((await ctx.cookies()).some((c) => c.name === "all_django_session")).toBeFalsy();
  await ctx.close();
});

test("Django: accountant UI and API cannot access CRM", async ({ browser, request }) => {
  const invitedEmail = `e2e.accountant.${run}@example.com`;
  const invitation = await request.post(`${backend}/commands/inviteMember/`, {
    headers: { Authorization: `Bearer ${token}` }, data: { args: [{ contact: invitedEmail, role: "accountant" }] },
  });
  expect(invitation.ok()).toBeTruthy();
  const inviteToken = (await invitation.json()).inviteUrl.split("/invite/")[1];
  const accepted = await request.post(`${backend}/auth/accept-invite/`, { data: { token: inviteToken, password, name: "E2E Accountant" } });
  expect(accepted.status()).toBe(201);
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  try {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(invitedEmail);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/billing$/);
    await page.goto("/app/leads"); await expect(page).toHaveURL(/\/app\/billing$/);
    const accountantToken = (await ctx.cookies()).find((c) => c.name === "all_django_session")!.value;
    expect((await request.get(`${backend}/leads/`, { headers: { Authorization: `Bearer ${accountantToken}` } })).status()).toBe(403);
    expect((await ctx.request.get("/api/read/lead/00000000-0000-4000-8000-000000000000")).status()).toBe(403);
  } finally { await ctx.close(); }
});

test("Django: appointment request, validation, edit, confirmation and reload", async ({ page, request }) => {
  await page.goto("/app/calendar");
  await page.getByRole("button", { name: "Новая запись", exact: true }).click();
  const date = page.locator('input[type="date"]');
  const today = await date.inputValue();
  const next = new Date(`${today}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 2);
  await date.fill(next.toISOString().slice(0, 10));
  await page.locator('input[type="time"]').fill("18:00");
  await page.locator('form input:not([type])').fill(`E2E Запись ${run}`);
  await page.locator('form input[type="tel"]').fill("ошибка");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.locator('form [role="alert"]')).toContainText("Телефон должен быть");
  await page.locator('form input[type="tel"]').fill("+996555009482");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.getByText("Ожидает подтверждения")).toBeVisible();
  await page.getByRole("button", { name: "Изменить запись" }).click();
  await page.locator('form textarea').fill("Уточнить детали визита");
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(page.getByText("Ожидает подтверждения")).toBeVisible();
  await page.getByRole("button", { name: "Подтвердить время" }).click();
  await expect(page.getByText("Подтверждена")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Вперёд" }).click();
  await page.getByRole("button", { name: "Вперёд" }).click();
  await page.getByRole("button", { name: new RegExp(`E2E Запись ${run}`) }).click();
  await expect(page.getByText("Подтверждена")).toBeVisible();
  await expect(page.getByText("Уточнить детали визита")).toBeVisible();
  await page.getByRole("button", { name: "Отменить запись" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Вперёд" }).click();
  await page.getByRole("button", { name: "Вперёд" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`E2E Запись ${run}`) })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Мастер Азамат.*18:00/ })).toBeEnabled();
});

test("Django: a widget reply is visible as local, not delivered", async ({ page, request }) => {
  // Backend is the explicitly seeded DEBUG-only local CI environment.
  const fixture = await request.post(`${backend}/commands/simulateClientMessage/`, {
    headers: { Authorization: `Bearer ${token}` }, data: { args: [{ channel: "widget", body: `local fixture ${run}` }] },
  });
  expect(fixture.ok()).toBeTruthy();
  const { id } = await fixture.json();
  await page.goto(`/app/inbox?open=${id}`);
  await page.getByPlaceholder(/Ответ клиенту/).fill(`local reply ${run}`);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.getByText("Сохранено в кабинете, не отправлено клиенту.", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText(`local reply ${run}`, { exact: true })).toBeVisible();
  await expect(page.getByText("Сохранено в кабинете, не отправлено клиенту.", { exact: false })).toBeVisible();
});

test("Django: logout revokes the backend session and cabinet access", async ({ page, request, context }) => {
  await page.goto("/app");
  const profile = page.getByRole("button", { name: /Демо Собственник/ });
  await expect(profile).toBeVisible();
  await profile.click();
  await page.getByRole("menuitem", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await context.cookies()).some((c) => c.name === "all_django_session")).toBeFalsy();
  expect((await request.get(`${backend}/auth/session/`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
  await page.goto("/app"); await expect(page).toHaveURL(/\/login/);
});

test("Django: no fixture prices on either public entry point", async ({ page }) => {
  for (const path of ["/", "/pricing"]) {
    await page.goto(path);
    await expect(page.getByText("Публичные тарифы пока не опубликованы.", { exact: true })).toBeVisible();
  }
});
