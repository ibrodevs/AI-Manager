import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/** Synthetic users are provisioned with seed_communications_fixture on an isolated DB only.
 * No Django session injection, route mocks, email, external SMS or third-party login. */
export type Stage4Role = "PHONE" | "SYNC" | "CHANNELS" | "WIDGET" | "WIDGET_STAFF" | "INBOX" | "INBOX_STAFF" | "INBOX_STAFF2" | "OTHER" | "NOTIFICATIONS" | "CLINIC";
const owners = new Set<Stage4Role>(["PHONE","SYNC","CHANNELS","WIDGET","NOTIFICATIONS"]);
const used = new Map<string, number>();
function authenticator(seed: string, interval: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  if (!/^[A-Z2-7]{16,}$/.test(seed)) throw new Error("Invalid synthetic authenticator configuration");
  const bits = [...seed].map(c => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) || []).map(s => parseInt(s, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(interval));
  const digest = createHmac("sha1", key).update(counter).digest();
  return ((digest.readUInt32BE(digest[19]! & 15) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}
export async function stage4SignIn(page: Page, role: Stage4Role) {
  const email = process.env[`E2E_S4_${role}_EMAIL`] || `s4.${role.toLowerCase().replaceAll("_", ".")}@example.invalid`;
  const pass = process.env[`E2E_S4_${role}_PASSWORD`] || process.env.PROVISION_PASSWORD;
  if (!pass || !email.endsWith("@example.invalid")) throw new Error("A reserved synthetic fixture is required.");
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "Войти", exact: true });
  await expect(async () => {
    await page.getByLabel("Email", { exact: true }).fill("");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Пароль", { exact: true }).fill("");
    await page.getByLabel("Пароль", { exact: true }).fill(pass);
    await expect(submit).toBeEnabled({ timeout: 800 });
  }).toPass({ timeout: 20000 });
  await submit.click();
  if (owners.has(role)) {
    const otp = page.getByLabel("Код из приложения аутентификации");
    await expect(otp).toBeVisible({ timeout: 18000 });
    const secret = process.env[`E2E_S4_${role}_TOTP`];
    if (!secret) throw new Error("Synthetic owner authenticator is not configured.");
    let interval = Math.floor(Date.now() / 30000);
    const left = 30000 - Date.now() % 30000;
    if (used.get(role) === interval || left < 7000) {
      await new Promise(resolve => setTimeout(resolve, left + 350));
      interval = Math.floor(Date.now() / 30000);
    }
    await otp.fill(authenticator(secret, interval)); used.set(role, interval); await submit.click();
  }
  await expect(page).toHaveURL(/\/(?:app(?:\/[^?]*)?|workspaces|onboarding(?:\/\d+)?)(?:\?.*)?$/, { timeout: 25000 });
}
