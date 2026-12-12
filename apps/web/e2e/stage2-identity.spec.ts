import { createHmac } from "node:crypto";
import { expect, test, type BrowserContext } from "@playwright/test";

const owner = process.env.E2E_CORE_IDENTITY_EMAIL ?? "s2.identity@example.invalid";
const password = process.env.E2E_CORE_IDENTITY_PASSWORD ?? process.env.PROVISION_PASSWORD ?? "local-e2e-password-only";

function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const encoded = [...secret.trim().toUpperCase()].map((char) => {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("Invalid TOTP fixture");
    return index.toString(2).padStart(5, "0");
  }).join("");
  const input = Buffer.alloc(8); input.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", Buffer.from((encoded.match(/.{8}/g) ?? []).map((bits) => parseInt(bits, 2)))).update(input).digest();
  return ((digest.readUInt32BE(digest[19]! & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

const cookie = async (context: BrowserContext, name: string) => (await context.cookies()).find((item) => item.name === name);

test("Django: browser owner verifies 2FA, saves a profile, refreshes and revokes sessions", async ({ page, context }) => {
  await page.goto("/login");
  const signIn = page.getByRole("button", { name: "Войти", exact: true });
  const contact = page.getByLabel("Email", { exact: true });
  const passwordField = page.getByLabel("Пароль", { exact: true });
  await expect(async () => {
    await contact.clear();
    await contact.fill(owner);
    await passwordField.clear();
    await passwordField.fill(password);
    await expect(signIn).toBeEnabled({ timeout: 800 });
  }).toPass({ timeout: 15_000 });
  await signIn.click();
  const challenge = page.getByLabel("Код из приложения аутентификации");
  await expect(challenge).toBeVisible();
  expect(await cookie(context, "all_django_session")).toBeUndefined();
  expect(await cookie(context, "all_django_refresh")).toBeUndefined();

  const secret = await page.getByTestId("totp-setup-secret").textContent();
  expect(Boolean(secret)).toBe(true);
  const remaining = 30_000 - Date.now() % 30_000;
  if (remaining < 6500) await new Promise((resolve) => setTimeout(resolve, remaining + 250));
  await challenge.fill(totp(secret!));
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/(app|workspaces)$/, { timeout: 20_000 });
  const access = await cookie(context, "all_django_session");
  const refresh = await cookie(context, "all_django_refresh");
  expect(access?.httpOnly).toBe(true);
  expect(refresh?.httpOnly).toBe(true);

  await page.goto("/account");
  const name = page.getByLabel("Имя", { exact: true });
  const saveProfile = page.getByRole("button", { name: "Сохранить профиль" });
  await expect(async () => {
    await name.clear();
    await expect(saveProfile).toBeDisabled({ timeout: 800 });
    await name.fill("Синтетический собственник");
    await expect(saveProfile).toBeEnabled({ timeout: 800 });
  }).toPass({ timeout: 15_000 });
  await saveProfile.click();
  await expect(page.getByRole("status")).toContainText("Изменения сохранены.");
  await page.reload();
  await expect(name).toHaveValue("Синтетический собственник");
  await page.getByLabel(/Загрузите PNG или JPEG/).setInputFiles({
    name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNklUxhYGBgYmBgYGBgAAAF4wCGBW84KQAAAABJRU5ErkJggg==", "base64"),
  });
  await page.getByRole("button", { name: "Загрузить фото" }).click();
  const photo = page.getByRole("img", { name: "Фото профиля" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(2);
  await page.reload();
  await expect(photo).toBeVisible();
  await page.getByRole("button", { name: "Удалить фото" }).click();
  await expect(photo).toHaveCount(0);

  await page.getByRole("button", { name: "Обновить текущую сессию" }).click();
  await expect(page.getByRole("status")).toContainText("Сессия обновлена.");
  const newAccess = await cookie(context, "all_django_session");
  const newRefresh = await cookie(context, "all_django_refresh");
  expect(Boolean(newAccess && newAccess.value !== access?.value)).toBe(true);
  expect(Boolean(newRefresh && newRefresh.value !== refresh?.value)).toBe(true);
  // Simulate the browser dropping its expired short-lived access cookie.
  await context.clearCookies({ name: "all_django_session" });

  await page.reload();
  await expect(page.getByRole("heading", { name: "Личный профиль" })).toBeVisible();
  expect((await cookie(context, "all_django_session"))?.httpOnly).toBe(true);

  const current = await context.cookies();
  await page.getByRole("button", { name: "Выйти на всех устройствах" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await cookie(context, "all_django_session")).toBeUndefined();
  expect(await cookie(context, "all_django_refresh")).toBeUndefined();
  await context.addCookies(current);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});

test("Django: unconfigured verification channels do not report delivery", async ({ page }) => {
  const callback = await page.request.get("/api/identity/google/callback", { maxRedirects: 0 });
  expect(callback.status()).toBe(303);
  expect(new URL(callback.headers().location).pathname).toBe("/login");
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Регистрация" })).toBeVisible();
  const note = page.getByText("Для этого контакта канал подтверждения не подключён.");
  await expect(async () => {
    await page.getByLabel("Телефон или email").clear();
    await page.getByLabel("Телефон или email").fill("not-registered@example.invalid");
    await expect(note).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Получить код" })).toBeDisabled();
  await expect(page.getByText("Вход через Google пока не подключён.")).toBeVisible();
  await page.goto("/reset");
  await expect(async () => {
    await page.getByLabel("Телефон или email").clear();
    await page.getByLabel("Телефон или email").fill("+996555555505");
    await expect(note).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Получить код" })).toBeDisabled();
});
