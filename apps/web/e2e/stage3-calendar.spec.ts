import { expect, test } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";
import { stage3SignIn } from "./stage3-fixture";

test("calendar offers real slots and persists booking, confirmation, move and cancellation", async ({ page }) => {
  await stage3SignIn(page, "CALENDAR");
  await page.goto("/app/calendar");
  await page.getByText("Расписание и запись клиента", { exact: true }).click();
  const booking = page.getByRole("region", { name: "Слоты и запись клиента" });
  const future = new Date(Date.now() + 3 * 86_400_000);
  const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bishkek", year: "numeric", month: "2-digit", day: "2-digit" }).format(future);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : future.toISOString().slice(0, 10);
  await booking.getByLabel("Дата записи").fill(day);
  await booking.getByLabel("Ресурс записи").selectOption({ label: "S3 Calendar Specialist" });
  await booking.getByLabel("Услуга записи").selectOption({ label: "S3 Calendar Service · 45 мин" });
  await booking.getByLabel("Клиент записи").selectOption({ label: "S3 Calendar Contact" });
  await booking.locator('[data-slot="free"]').nth(0).click();
  await booking.getByRole("button", { name: "Создать запись клиента" }).click();
  const row = booking.locator("[data-booking]").filter({ hasText: "S3 Calendar Contact" }).filter({ hasText: "Ожидает подтверждения" });
  await expect(row).toBeVisible();
  const id = await row.getAttribute("data-booking");
  expect(id).toBeTruthy();
  const live = () => booking.locator('[data-booking="' + id + '"]');
  await live().getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(live()).toContainText("Подтверждена");
  await live().getByRole("button", { name: "Перенести или изменить" }).click();
  await booking.locator('[data-slot="free"]').last().click();
  await booking.getByRole("button", { name: "Сохранить изменения записи" }).click();
  await expect(booking.getByRole("status")).toContainText("сохранены");
  await live().getByRole("button", { name: "История записи" }).click();
  await expect(booking.getByRole("list", { name: "История изменений" })).toContainText("moved");
  await live().getByRole("button", { name: "Отменить запись" }).click();
  await expect(live()).toContainText("Отменена");
  await page.reload();
  await page.getByText("Расписание и запись клиента", { exact: true }).click();
  await booking.getByLabel("Дата записи").fill(day);
  await expect(live()).toContainText("Отменена");
  await page.getByText("Расписание и запись клиента", { exact: true }).click();
  await expect(page.getByRole("button", { name: "S3 Calendar Specialist 08:00", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "S3 Calendar Specialist 06:00", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "S3 Calendar Specialist 20:45", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "S3 Calendar Specialist 21:30", exact: true })).toHaveCount(0);
  const scale = page.getByRole("radiogroup", { name: "Масштаб" });
  await scale.getByRole("radio", { name: "Неделя", exact: true }).click();
  await expect(scale.getByRole("radio", { name: "Неделя", exact: true })).toBeChecked();
  await scale.getByRole("radio", { name: "Месяц", exact: true }).click();
  await expect(page.getByLabel("Календарь на месяц")).toBeVisible();
});

test.describe("company-local calendar", () => {
  test.use({ timezoneId: "Pacific/Honolulu" });
  test("early and late appointments stay reachable through day, week, month, move and cancel", async ({ page, context, request, baseURL }) => {
    test.setTimeout(180_000);
    const e = process.env;
    const api = e.E2E_DJANGO_URL ?? e.DJANGO_API_URL;
    test.skip(e.STAGE3_SYNTHETIC_ONLY !== "1" || e.STAGE5_SYNTHETIC_ONLY !== "1", "Fresh established PostgreSQL suite only.");
    if (!api || !baseURL || ![baseURL, api].every(url => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) ||
        e.COMMUNICATIONS_OUTBOUND_ENABLED !== "0" || e.ALLOW_OUTBOUND_EMAIL !== "0") throw new Error("Requires a non-sending loopback suite.");

    const name = "График 06–23 " + Date.now();
    const contact = "Клиент смены";
    const service = "Осмотр смены";
    const resource = "Кабинет смены";
    const zone = "Asia/Bishkek";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(Date.now() + 2 * 86_400_000);
    const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]));
    const date = [year, month, day].join("-");
    // Use a separate ordinary owner in this database only. Do not change the
    // stage-three admin's 08–18 schedule, contacts, service or permissions.
    await stage5SignIn(page, "SUPPORT_CLIENT");
    await page.goto("/workspaces");
    await page.getByRole("button", { name: "Новая компания" }).click();
    await page.getByLabel("Название компании").fill(name);
    await page.getByLabel("Email компании").fill("calendar-hours@example.invalid");
    await page.getByLabel("Часовой пояс IANA").fill(zone);
    for (const weekday of ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"]) {
      await page.getByLabel(weekday, { exact: true }).fill("06:00-23:00");
    }
    await page.getByRole("button", { name: "Создать компанию" }).click();
    await expect(page).toHaveURL(/\/app\/settings\/company$/);
    await expect(page.getByLabel("Название компании")).toHaveValue(name);
    const cookies = await context.cookies();
    const company = cookies.find(c => c.name === "company")?.value;
    const session = cookies.find(c => c.name === "all_django_session")?.value;
    if (!company || !session) throw new Error("Missing scoped synthetic company session.");
    const headers = { Authorization: "Bearer " + session, "X-Company-ID": company };
    const workspace = await request.get(api + "/org/company/", { headers });
    expect(workspace.status()).toBe(200);
    expect((await workspace.json()).name).toEqual(name);
    const setup = async (path: string, data: object) => {
      const result = await request.post(api + path, { headers, data });
      expect([200, 201], path).toContain(result.status());
    };
    await setup("/commands/upsertServices/", { args: [[{ name: service, priceType: "exact", priceMin: 15000, durationMin: 30 }]] });
    await setup("/business/calendar/resources/", { name: resource, kind: "room" });
    await setup("/business/crm/contacts/", { name: contact, phone: "+12025550125" });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/app/calendar");
    const schedule = page.getByText("Расписание и запись клиента", { exact: true });
    const booking = page.getByRole("region", { name: "Слоты и запись клиента" });
    await schedule.click();
    await booking.getByLabel("Дата записи").fill(date);
    await booking.getByLabel("Ресурс записи").selectOption({ label: resource });
    await booking.getByLabel("Услуга записи").selectOption({ label: service + " · 30 мин" });
    await booking.getByLabel("Клиент записи").selectOption({ label: contact });
    const book = async (time: string) => {
      await booking.locator('[data-slot="free"]').filter({ hasText: time + "–" }).click();
      await booking.getByRole("button", { name: "Создать запись клиента" }).click();
      const row = booking.locator("[data-booking]").filter({ hasText: time + " · " + contact });
      await expect(row).toContainText("Ожидает подтверждения");
    };
    await book("06:30");
    await book("21:30");
    await schedule.click();
    const scale = page.getByRole("radiogroup", { name: "Масштаб" });
    const show = (view: string) => scale.getByRole("radio", { name: view, exact: true }).click();
    const forward = page.getByRole("button", { name: "Вперёд", exact: true });
    await forward.click();
    await forward.click();
    const appointment = (time: string) => page.getByRole("button", { name: new RegExp(time + ".*" + service) });

    const panel = page.getByRole("main").locator("aside").filter({ has: page.getByRole("heading", { name: service }) });
    const close = () => panel.getByRole("button", { name: "Закрыть", exact: true }).click();
    const compact = async () => expect(await page.getByRole("main").evaluate(el => Math.max(
      el.scrollWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth,
    ))).toBeLessThanOrEqual(1);
    const open = async (time: string) => {
      const card = appointment(time);
      await expect(card).toHaveCount(1);
      // The old grid still had both buttons in the DOM. The early one was
      // above its column; the late one fell below the ruler and lacked a row.
      const position = await card.evaluate(el => {
        const box = el.getBoundingClientRect();
        const column = el.parentElement!.getBoundingClientRect();
        return { inside: box.top >= column.top && box.bottom <= column.bottom + 1, height: box.height };
      });
      expect(position.inside, time).toBe(true);
      expect(position.height, time).toBeGreaterThan(15);
      await card.click({ timeout: 6000 });
      await expect(panel).toContainText(time);
      await expect(panel).toContainText(contact);
      await expect(panel).toContainText(resource);
    };
    const compare = async (times: string[]) => {
      for (const view of ["День", "Неделя"]) {
        await show(view);
        await compact();
        await expect(page.getByRole("button", { name: new RegExp("^\\d\\d:\\d\\d.*" + service) })).toHaveCount(times.length);
        for (const time of times) {
          await open(time);
          await close();
        }
      }
      await show("Месяц");
      const cell = page.getByLabel("Календарь на месяц").getByRole("button").filter({ hasText: "Записей: " + times.length });
      await expect(cell.locator("strong")).toHaveText(String(Number(day)));
      await compact();
      await cell.click();
      await expect(scale.getByRole("radio", { name: "День", exact: true })).toBeChecked();
      await expect(page.getByRole("button", { name: resource + " 06:00" })).toHaveCount(1);
      await expect(page.getByRole("button", { name: resource + " 22:45" })).toHaveCount(1);
    };
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await compare(["06:30", "21:30"]);
    }
    await open("06:30");
    await panel.getByRole("button", { name: "Изменить запись" }).click();
    const form = page.getByRole("form", { name: "Изменить запись" });
    await expect(form.getByLabel("Дата", { exact: true })).toHaveValue(date);
    await form.getByLabel("Начало", { exact: true }).fill("07:00");
    await form.getByRole("button", { name: "Сохранить изменения" }).click();
    await expect(panel).toContainText("07:00");
    await close();
    await expect(appointment("06:30")).toHaveCount(0);
    await page.setViewportSize({ width: 360, height: 800 });
    await show("Неделя");
    await open("21:30");
    await panel.getByRole("button", { name: "Отменить запись" }).click();
    await expect(panel).toHaveCount(0);
    await page.reload();
    await forward.click();
    await forward.click();
    await compare(["07:00"]);
    await schedule.click();
    await booking.getByLabel("Дата записи").fill(date);
    await expect(booking.locator("[data-booking]").filter({ hasText: "07:00 · " + contact })).toHaveCount(1);
    await expect(booking.locator("[data-booking]").filter({ hasText: "21:30 · " + contact })).toContainText("Отменена");
    await compact();
  });
});
