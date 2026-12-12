import { expect, test } from "@playwright/test";
import { stage5SignIn } from "./stage5-fixture";

test("Stage 5 platform: staff protections, company status/history, and immediate department revocation", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const supportContext = await browser.newContext();
  const targetContext = await browser.newContext();
  const support = await supportContext.newPage();
  const target = await targetContext.newPage();
  const relative = "/api/platform-management/control/";
  try {
    await Promise.all([
      stage5SignIn(page, "ACCESS_OWNER"),
      stage5SignIn(support, "ACCESS_STAFF"),
      stage5SignIn(target, "ACCESS_TARGET"),
    ]);
    await target.goto("/platform");
    await expect(target.getByRole("heading", { name: "Обзор платформы" })).toBeVisible();
    await support.goto("/platform/access");
    await expect(support.getByRole("heading", { name: "Компании и доступ" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/platform");
    await expect(page.getByRole("heading", { name: "Обзор платформы" })).toBeVisible();
    await expect(page.getByText("Все компании", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Компании и доступ" }).click();
    await expect(page.getByRole("heading", { name: "Компании и доступ" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByLabel("Название компании").fill("Stage 5 Control Lab");
    const search = page.getByRole("button", { name: "Найти компании" });
    await expect(search).toBeEnabled();
    const listResponse = page.waitForResponse(r => new URL(r.url()).pathname.replace(/\/$/, "") === relative + "companies" && r.ok());
    await search.click();
    const list = await (await listResponse).json();
    const id = list.result.items.find((item: { name: string }) => item.name === "Stage 5 Control Lab")?.id;
    expect(id).toBeTruthy();
    await page.getByRole("button", { name: "Stage 5 Control Lab", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Stage 5 Control Lab" })).toBeVisible();
    const denied = await support.evaluate(async ({ id, relative }) => {
      const result = await fetch(relative + "companies/" + id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "suspended", reason: "OPS-6789" }),
      });
      return result.status;
    }, { id, relative });
    expect(denied).toBe(403);
    const block = page.getByRole("button", { name: "Заблокировать компанию" });
    await expect(block).toBeDisabled();
    await page.getByLabel("Основание операции").fill("OPS-6789");
    try {
      await block.click();
      await expect(page.getByText("Статус: Заблокирована", { exact: false })).toBeVisible();
      await page.getByRole("button", { name: "Разблокировать компанию" }).click();
      await expect(page.getByText("Статус: Активна", { exact: false })).toBeVisible();
    } finally {
      await page.evaluate(async ({ id, relative }) => {
        const response = await fetch(relative + "companies/" + id, { cache: "no-store" });
        const payload = await response.json();
        if (payload?.result?.status === "suspended") {
          await fetch(relative + "companies/" + id, {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "active", reason: "OPS-6789" }),
          });
        }
      }, { id, relative });
    }
    await page.getByRole("button", { name: "Открыть разрешённую историю" }).click();
    await expect(page.getByText(/company\.status/).first()).toBeVisible();

    const targetEmail = process.env.E2E_S5_ACCESS_TARGET_EMAIL ?? "s5.access.target@example.invalid";
    await page.getByLabel("Поиск учётной записи").fill(targetEmail);
    const accountResponse = page.waitForResponse(r => new URL(r.url()).pathname.replace(/\/$/, "") === relative + "accounts" && r.ok());
    await page.getByRole("button", { name: "Найти учётные записи" }).click();
    const accounts = await (await accountResponse).json();
    const accountId = accounts.result.items.find((item: { username: string }) => item.username === targetEmail)?.id;
    expect(accountId).toBeTruthy();
    await page.getByRole("button", { name: targetEmail, exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "Инженер" })).toBeChecked();
    await page.getByRole("checkbox", { name: "Инженер" }).uncheck();
    try {
      await page.getByRole("button", { name: "Сохранить права" }).click();
      await expect(page.getByText("Права сохранены.", { exact: true })).toBeVisible();
      const after = await target.evaluate(async route => (await fetch(route + "me", { cache: "no-store" })).status, relative);
      expect(after).toBe(401);
      await page.getByRole("button", { name: "Открыть аудит" }).click();
      await expect(page.getByText(/account\.departments/).first()).toBeVisible();
    } finally {
      // Restore role for repeatable tests; the original token must remain revoked.
      await page.evaluate(async ({ accountId, relative }) => {
        await fetch(relative + "accounts/" + accountId + "/roles", {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roles: ["engineer"], reason: "OPS-6789" }),
        });
      }, { accountId, relative });
    }
  } finally {
    await targetContext.close();
    await supportContext.close();
  }
});
