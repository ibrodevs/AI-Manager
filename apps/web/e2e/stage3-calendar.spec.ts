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

test("booking editor refreshes on reopen and a stale confirmation needs a new decision", async ({ browser, page, baseURL }) => {
  const env = process.env;
  const api = env.E2E_DJANGO_URL ?? env.DJANGO_API_URL;
  test.skip(env.STAGE3_SYNTHETIC_ONLY !== "1", "Fresh synthetic PostgreSQL suite only.");
  if (!baseURL || !api || ![baseURL, api].every(url => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) ||
      env.COMMUNICATIONS_OUTBOUND_ENABLED !== "0" || env.ALLOW_OUTBOUND_EMAIL !== "0") throw new Error("Requires a non-sending loopback suite.");

  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bishkek", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(Date.now() + 5 * 86_400_000);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const date = [year, month, day].join("-");
  const toggle = (p: typeof page) => p.getByText("Расписание и запись клиента", { exact: true }).click();
  const open = async (p: typeof page) => {
    await stage3SignIn(p, "CALENDAR");
    await p.goto("/app/calendar");
    await toggle(p);
    const panel = p.getByRole("region", { name: "Слоты и запись клиента" });
    await panel.getByLabel("Дата записи").fill(date);
    await panel.getByLabel("Филиал записи").selectOption({ label: "Главный филиал" });
    await panel.getByLabel("Ресурс записи").selectOption({ label: "S3 Calendar Specialist" });
    await panel.getByLabel("Услуга записи").selectOption({ label: "S3 Calendar Service · 45 мин" });
    await panel.getByLabel("Клиент записи").selectOption({ label: "S3 Calendar Contact" });
    return panel;
  };
  const second = await browser.newContext({ baseURL });
  try {
    const writer = await open(await second.newPage());
    const choose = (panel: typeof writer, time: string) => panel.locator('[data-slot="free"]').filter({ hasText: time + "–" }).click();
    await choose(writer, "08:00");
    await writer.getByRole("button", { name: "Создать запись клиента" }).click();
    const created = writer.locator("[data-booking]").filter({ hasText: "S3 Calendar Contact" });
    await expect(created).toContainText("Ожидает подтверждения");
    const id = await created.getAttribute("data-booking");
    expect(id).toBeTruthy();
    const move = async (time: string) => {
      await created.getByRole("button", { name: "Перенести или изменить" }).click();
      await choose(writer, time);
      await writer.getByRole("button", { name: "Сохранить изменения записи" }).click();
      await expect(created).toHaveAttribute("data-booking", id!);
      await expect(created).toContainText(time);
    };

    await page.setViewportSize({ width: 360, height: 800 });
    const panel = await open(page);
    const row = panel.locator('[data-booking="' + id + '"]');
    await expect(row).toContainText("08:00");
    await choose(panel, "12:00");
    await panel.getByLabel("Заметка к записи").fill("Черновик");
    const checkDraft = async () => {
      await expect(panel.getByLabel("Дата записи")).toHaveValue(date);
      await expect(panel.getByLabel("Клиент записи").locator("option:checked")).toHaveText("S3 Calendar Contact");
      await expect(panel.getByLabel("Заметка к записи")).toHaveValue("Черновик");
      await expect(panel.locator('[data-slot="free"][aria-pressed="true"]')).toContainText("12:00");
    };
    await toggle(page);
    await move("17:15");
    await toggle(page);
    await expect(row).toContainText("17:15");
    await expect(panel.locator('[data-slot="free"]').filter({ hasText: "08:00–" })).toHaveCount(1);
    await expect(panel.locator('[data-slot="busy"]').filter({ hasText: "17:15–" })).toHaveCount(1);
    await checkDraft();

    // Changed after the last read. The open editor shows the operator's old
    // decision, not the newer appointment in the separate calendar grid.
    await move("08:00");
    await expect(row).toContainText("17:15");
    const confirm = row.getByRole("button", { name: "Подтвердить запись" });
    await confirm.click();
    // This alert is only shown on Django 409 booking_changed.
    const conflict = panel.getByRole("alert").filter({ hasText: "Запись изменилась. Статус не изменён." });
    await expect(conflict).toBeVisible();
    await expect(row).toContainText("08:00");
    await expect(row).toContainText("Ожидает подтверждения");
    await checkDraft();
    await row.getByRole("button", { name: "История записи" }).click();
    const history = panel.getByRole("list", { name: "История изменений" });
    await expect(history.getByRole("listitem").filter({ hasText: "moved" })).toHaveCount(2);
    await expect(history).not.toContainText("booked");
    await confirm.click();
    await expect(conflict).toHaveCount(0);
    await expect(row).toContainText("Подтверждена");
    await expect(row).toContainText("08:00");
    await checkDraft();
  } finally {
    await second.close();
  }
});

test("calendar card and day board review the displayed appointment before changing status", async ({ browser, page, baseURL }) => {
  const env = process.env;
  const api = env.E2E_DJANGO_URL ?? env.DJANGO_API_URL;
  test.skip(env.STAGE3_SYNTHETIC_ONLY !== "1", "Fresh synthetic PostgreSQL suite only.");
  if (!baseURL || !api || ![baseURL, api].every(url => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) ||
      env.COMMUNICATIONS_OUTBOUND_ENABLED !== "0" || env.ALLOW_OUTBOUND_EMAIL !== "0") throw new Error("Requires a non-sending loopback suite.");

  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bishkek", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(Date.now() + 2 * 86_400_000);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const other = await browser.newContext({ baseURL });
  try {
    const writer = await other.newPage();
    await stage3SignIn(writer, "CALENDAR");
    await writer.goto("/app/calendar");
    const toggle = writer.getByText("Расписание и запись клиента", { exact: true });
    await toggle.click();
    const editor = writer.getByRole("region", { name: "Слоты и запись клиента" });
    await editor.getByLabel("Дата записи").fill([year, month, day].join("-"));
    await editor.getByLabel("Ресурс записи").selectOption({ label: "S3 Calendar Specialist" });
    await editor.getByLabel("Услуга записи").selectOption({ label: "S3 Calendar Service · 45 мин" });
    await editor.getByLabel("Клиент записи").selectOption({ label: "S3 Calendar Contact" });
    const choose = (time: string) => editor.locator('[data-slot="free"]').filter({ hasText: time + "–" }).click();
    await choose("08:00");
    await editor.getByRole("button", { name: "Создать запись клиента" }).click();
    const row = editor.locator("[data-booking]").filter({ hasText: "S3 Calendar Contact" });
    await expect(row).toContainText("Ожидает подтверждения");
    const id = await row.getAttribute("data-booking");
    expect(id).toBeTruthy();
    const move = async (time: string) => {
      await row.getByRole("button", { name: "Перенести или изменить" }).click();
      await choose(time);
      await editor.getByRole("button", { name: "Сохранить изменения записи" }).click();
      await expect(row).toHaveAttribute("data-booking", id!);
      await expect(row).toContainText(time);
    };

    // Only the observer's event stream is unavailable. No read or write
    // response is replaced: the next decision must reach real Django.
    await page.setViewportSize({ width: 360, height: 800 });
    await stage3SignIn(page, "CALENDAR");
    await page.route("**/api/realtime", route => route.abort("internetdisconnected"));
    await page.goto("/app/calendar");
    const filter = page.getByLabel("Услуга календаря");
    await filter.selectOption({ label: "S3 Calendar Service" });
    const next = page.getByRole("button", { name: "Вперёд", exact: true });
    await next.click();
    await next.click();
    await page.getByRole("button", { name: /^08:00.*S3 Calendar Service/ }).click();
    const panel = page.getByRole("main").locator("aside").filter({ has: page.getByRole("heading", { name: "S3 Calendar Service" }) });
    await expect(panel).toContainText("08:00");
    await move("17:15");
    await expect(panel).toContainText("08:00");
    const confirm = panel.getByRole("button", { name: "Подтвердить время" });
    await confirm.click();
    const conflict = page.getByRole("alert").filter({ hasText: "Запись изменилась. Статус не изменён." });
    await expect(conflict).toBeVisible();
    await expect(panel).toContainText("17:15");
    await expect(panel).toContainText("Ожидает подтверждения");
    await expect(filter.locator("option:checked")).toHaveText("S3 Calendar Service");
    await confirm.click();
    await expect(conflict).toHaveCount(0);
    await expect(panel).toContainText("Подтверждена");
    await panel.getByRole("button", { name: "Закрыть", exact: true }).click();
    await toggle.click();
    await toggle.click();
    await expect(row).toContainText("Подтверждена");

    await page.getByRole("radio", { name: "Доска дня" }).click();
    const card = page.locator("li[draggable]").filter({ hasText: "S3 Calendar Contact" });
    await expect(card).toContainText("17:15");
    await move("08:00");
    await expect(card).toContainText("17:15");
    await card.getByRole("button", { name: "Не пришёл" }).click();
    await expect(conflict).toBeVisible();
    await expect(card).toContainText("08:00");
    await expect(filter.locator("option:checked")).toHaveText("S3 Calendar Service");
    await card.click();
    await expect(panel).toContainText("Подтверждена");
    await expect(panel).toContainText("08:00");
    await panel.getByRole("button", { name: "Отменить запись" }).click();
    await expect(card).toHaveCount(0);
    await toggle.click();
    await toggle.click();
    await expect(row).toHaveAttribute("data-booking", id!);
    await expect(row).toContainText("Отменена");
    await row.getByRole("button", { name: "История записи" }).click();
    const history = editor.getByRole("list", { name: "История изменений" });
    await expect(history.getByRole("listitem").filter({ hasText: "booked" })).toHaveCount(1);
    await expect(history).not.toContainText("no_show");
  } finally {
    await other.close();
  }
});
