import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const owner = process.env.E2E_CORE_OWNER_EMAIL ?? "s2.owner@example.invalid";
const staff = process.env.E2E_CORE_STAFF_EMAIL ?? "s2.staff@example.invalid";
const password = process.env.PROVISION_PASSWORD ?? "local-e2e-password-only";

function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.trim().toUpperCase()].map((c) => {
    const n = alphabet.indexOf(c);
    if (n < 0) throw new Error("Missing or invalid fixture secret");
    return n.toString(2).padStart(5, "0");
  }).join("");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))).update(counter).digest();
  return ((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

async function signIn(page: Page, email: string, secretPassword: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(secretPassword);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/workspaces$/, { timeout: 20_000 });
}

test("Django core: company and branch lifecycle, invitation, scoped access and revocation", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const company = `Компания E2E ${run}`;
  const branch = `Филиал E2E ${run}`;
  const separate = `Другая компания E2E ${run}`;
  const worker = await browser.newContext({ baseURL });
  const other = await worker.newPage();
  try {
    await signIn(page, owner, process.env.E2E_CORE_OWNER_PASSWORD ?? password);
    // A new account can verify its TOTP before acquiring company-owner rights.
    await page.goto("/account");
    const enrollment = page.getByRole("button", { name: "Включить двухфакторный вход" });
    const enrollmentPassword = page.getByLabel("Пароль для настройки двухфакторного входа");
    // Wait for the form's client state, not merely its server-rendered DOM.
    await expect(async () => {
      await enrollmentPassword.fill("");
      await enrollmentPassword.fill(process.env.E2E_CORE_OWNER_PASSWORD ?? password);
      await expect(enrollment).toBeEnabled({ timeout: 500 });
    }).toPass({ timeout: 12_000 });
    await enrollment.click();
    const seed = page.getByTestId("totp-setup-secret");
    await expect(seed).toBeVisible();
    const remaining = 30_000 - Date.now() % 30_000;
    if (remaining < 6500) await new Promise((resolve) => setTimeout(resolve, remaining + 250));
    await page.getByLabel("Код из приложения аутентификации").fill(totp((await seed.textContent())!));
    await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
    await expect(seed).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Двухфакторный вход подтверждён.");

    await page.goto("/workspaces");
    await page.getByRole("button", { name: "Новая компания" }).click();
    await page.getByLabel("Название компании").fill(company);
    await page.getByLabel("Email компании").fill("branch-owner@example.invalid");
    await page.getByLabel("Понедельник").fill("09:00-12:00, 13:00-18:00");
    await page.getByRole("button", { name: "Создать компанию" }).click();
    await expect(page).toHaveURL(/\/app\/settings\/company$/, { timeout: 20_000 });
    await page.reload();
    await expect(page.getByLabel("Название компании")).toHaveValue(company);
    await expect(page.getByLabel("Понедельник")).toHaveValue("09:00-12:00, 13:00-18:00");

    // A second ordinary workspace remains invisible to the seeded employee.
    await page.getByRole("link", { name: "Открыть список компаний" }).click();
    await page.getByRole("button", { name: "Новая компания" }).click();
    await page.getByLabel("Название компании").fill(separate);
    await page.getByRole("button", { name: "Создать компанию" }).click();
    await expect(page.getByLabel("Название компании")).toHaveValue(separate);
    await page.getByRole("link", { name: "Открыть список компаний" }).click();
    await page.locator("li").filter({ has: page.getByRole("heading", { name: company, exact: true }) }).getByRole("button", { name: "Открыть компанию" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/settings/company");
    await expect(page.getByLabel("Название компании")).toHaveValue(company);

    await page.getByRole("link", { name: "Филиалы", exact: true }).click();
    await page.getByRole("button", { name: "Новый филиал" }).click();
    await page.getByLabel("Название филиала").fill(branch);
    await page.getByLabel("Адрес филиала").fill("Тестовый адрес 42");
    await page.getByRole("button", { name: "Создать филиал" }).click();
    await expect(page.getByRole("heading", { name: branch, exact: true })).toBeVisible();
    await page.reload();
    const branchCard = page.locator("li").filter({ has: page.getByRole("heading", { name: branch, exact: true }) });
    await expect(branchCard).toContainText("Тестовый адрес 42");
    await branchCard.getByRole("button", { name: "Показатели филиала" }).click();
    await expect(branchCard.getByLabel("Показатели филиала")).toContainText("Записи");

    await page.goto("/app/team?view=invitations");
    await page.getByLabel("Email сотрудника").fill(staff);
    const assignments = page.getByRole("group", { name: "Филиалы сотрудника" });
    await assignments.getByRole("checkbox", { name: branch }).check();
    await page.getByRole("button", { name: "Создать приглашение" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Письмо не отправлялось." })).toBeVisible();
    const invite = await page.getByLabel("Ссылка для сотрудника").inputValue();

    await signIn(other, staff, process.env.E2E_CORE_STAFF_PASSWORD ?? password);
    await other.goto(invite);
    await other.getByRole("button", { name: "Принять приглашение" }).click();
    await expect(other).toHaveURL(/\/workspaces$/);
    const staffWorkspace = other.locator("li").filter({ has: other.getByRole("heading", { name: company, exact: true }) });
    await expect(staffWorkspace).toContainText("Сотрудник");
    await expect(other.getByRole("heading", { name: separate, exact: true })).toHaveCount(0);
    await staffWorkspace.getByRole("button", { name: "Открыть компанию" }).click();
    await expect(other).toHaveURL(/\/app\/leads$/);
    await other.reload();
    await expect(other.getByRole("heading", { name: "Заявки", exact: true })).toBeVisible();
    await other.goto("/app/team");
    await expect(other).toHaveURL(/\/app\/leads$/);
    await expect(other.getByRole("heading", { name: "Команда", exact: true })).toHaveCount(0);

    await page.goto("/app/team");
    const member = page.locator("li").filter({ hasText: staff });
    await member.getByRole("button", { name: "Управлять сотрудником" }).click();
    await expect(member.getByRole("group", { name: "Филиалы сотрудника" }).getByRole("checkbox", { name: branch })).toBeChecked();
    await member.getByLabel("Имя сотрудника в компании").fill("Проверенный сотрудник");
    await member.getByRole("button", { name: "Сохранить сотрудника" }).click();
    await expect(member.getByRole("heading", { name: "Проверенный сотрудник" })).toBeVisible();
    await member.getByRole("button", { name: "Удалить доступ", exact: true }).click();
    await member.getByRole("button", { name: "Подтвердить удаление доступа", exact: true }).click();
    await expect(page.locator("li").filter({ hasText: staff })).toContainText("Доступ удалён");
    await page.getByRole("link", { name: "История действий" }).click();
    await expect(page.getByRole("heading", { name: "Доступ сотрудника удалён" })).toBeVisible();

    await other.reload();
    await expect(other).toHaveURL(/\/workspaces$/);
    await expect(other.getByRole("heading", { name: company, exact: true })).toHaveCount(0);

    await page.goto("/app/settings/company");
    await page.getByLabel("Подтверждаю архивирование", { exact: true }).check();
    await page.getByRole("button", { name: "Архивировать компанию", exact: true }).click();
    await expect(page).toHaveURL(/\/workspaces$/);
    const archived = page.locator("li").filter({ has: page.getByRole("heading", { name: company, exact: true }) });
    await expect(archived).toContainText("В архиве");
    await archived.getByRole("button", { name: "Восстановить", exact: true }).click();
    await expect(archived.getByRole("button", { name: "Открыть компанию" })).toBeVisible();
    await archived.getByRole("button", { name: "Открыть компанию" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/settings/branches");
    await expect(page.getByRole("heading", { name: branch, exact: true })).toBeVisible();
  } finally {
    await worker.close();
  }
});
