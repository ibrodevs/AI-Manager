import { expect, test, type Page } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

async function pickFirst(page: Page, label: string) {
  const select = page.getByLabel(label, { exact: true });
  await expect(select.locator("option").nth(1)).toBeAttached();
  const id = await select.locator("option").nth(1).getAttribute("value");
  await select.selectOption(id!);
}
async function pickPatient(page: Page, name: string) {
  await page.getByLabel("Найти пациента в контактах").fill(name);
  await page.getByRole("button", { name: "Найти пациента", exact: true }).click();
  const picker = page.getByLabel("Пациент", { exact: true });
  const found = picker.locator("option").filter({ hasText: name });
  await expect(found).toBeAttached();
  await picker.selectOption((await found.getAttribute("value"))!);
}

test("Django clinic: registry, ticket release, consent and confirmed handoff", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const specialty = `Специальность E2E ${run}`;
  const room = `Кабинет E2E ${run}`;
  const district = `Участок E2E ${run}`;
  const doctor = `Врач E2E ${run}`;
  // Fixture company uses Asia/Bishkek; the relative date has no dependency on browser timezone.
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 172_800_000).toISOString().slice(0, 10);
  await stage3SignIn(page, "CLINIC");
  await page.goto("/app/calendar");
  await page.getByRole("link", { name: "Талоны поликлиники" }).click();
  await expect(page).toHaveURL(/\/app\/clinic$/);
  await expect(page.getByRole("heading", { name: "Поликлиника", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Справочники", exact: true }).click();
  await page.getByLabel("Название специальности").fill(specialty);
  await page.getByRole("button", { name: "Добавить специальность" }).click();
  await expect(page.getByText(`${specialty} · Изменить`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Кабинеты", exact: true }).click();
  await page.getByLabel("Название кабинета").fill(room);
  await pickFirst(page, "Филиал");
  await page.getByRole("button", { name: "Добавить кабинет" }).click();
  await expect(page.getByText(`${room} · Изменить`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Участки", exact: true }).click();
  await page.getByLabel("Название участка").fill(district);
  await pickFirst(page, "Филиал");
  await page.getByRole("button", { name: "Добавить участок" }).click();
  await expect(page.getByText(`${district} · Изменить`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Врачи", exact: true }).click();
  await page.getByLabel("Имя врача").fill(doctor);
  await page.getByLabel("Специальность врача").selectOption({ label: specialty });
  await page.getByLabel("Кабинет врача").selectOption({ label: room });
  await page.getByLabel("Участок врача").selectOption({ label: district });
  for (const day of ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"]) {
    await page.getByLabel(day, { exact: true }).fill("09:00-18:00");
  }
  await page.getByRole("button", { name: "Добавить врача" }).click();
  await expect(page.getByText(`${doctor} · Изменить`, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Талоны", exact: true }).click();
  await page.getByLabel("Врач для талонов").selectOption({ label: doctor });
  await page.getByLabel("Время приёма (по одному на строку)", { exact: true }).fill(`${tomorrow}T10:00`);
  await page.getByRole("button", { name: "Выпустить талоны" }).click();
  const ticket = page.getByRole("list", { name: "Талоны поликлиники" }).getByRole("listitem").filter({ hasText: doctor });
  await expect(ticket).toContainText("Свободен");
  await ticket.getByRole("button", { name: "Забронировать", exact: true }).click();
  await pickPatient(page, "Синтетика Один");
  await ticket.getByRole("button", { name: "Выполнить: забронировать" }).click();
  await expect(ticket).toContainText("Забронирован");

  await page.getByRole("button", { name: "Лист ожидания", exact: true }).click();
  await pickPatient(page, "Синтетика Два");
  await page.getByLabel("Специальность ожидания").selectOption({ label: specialty });
  await page.getByLabel("Участок ожидания").selectOption({ label: district });
  await page.getByLabel("Начало периода ожидания").fill(`${tomorrow}T08:00`);
  await page.getByLabel("Конец периода ожидания").fill(`${end}T18:00`);
  await page.getByLabel("Пациент явно согласился на лист ожидания и связь по этому запросу").check();
  await page.getByRole("button", { name: "Добавить в лист ожидания" }).click();
  const queued = page.getByRole("list", { name: "Лист ожидания" }).getByRole("listitem").filter({ hasText: "Синтетика Два" });
  await expect(queued).toContainText("Место в выбранной очереди: 1");

  await page.getByRole("button", { name: "Талоны", exact: true }).click();
  await ticket.getByRole("button", { name: "Освободить талон", exact: true }).click();
  await ticket.getByRole("button", { name: "Выполнить: освободить талон" }).click();
  await expect(ticket).toContainText("Предложен из очереди");
  await page.getByRole("button", { name: "Лист ожидания", exact: true }).click();
  await expect(queued).toContainText("Внешняя доставка не подтверждена.");
  await queued.getByRole("button", { name: "Принять подтверждение пациента" }).click();
  await expect(queued).toContainText("Подтверждено");
  await page.reload();
  await expect(ticket).toContainText("Подтверждён");
  await expect(ticket).toContainText("Синтетика Два");
  await page.getByRole("button", { name: "История", exact: true }).click();
  await expect(page.getByText("Зафиксировано внутри кабинета; сообщение не отправлено.", { exact: false })).toBeVisible();

  const context = await browser.newContext({ baseURL });
  try {
    const neighbor = await context.newPage();
    await stage3SignIn(neighbor, "OTHER");
    await neighbor.goto("/app/clinic");
    await expect(neighbor.getByText(doctor, { exact: true })).toHaveCount(0);
    await expect(neighbor.getByText("Синтетика Два", { exact: true })).toHaveCount(0);
  } finally { await context.close(); }
});
