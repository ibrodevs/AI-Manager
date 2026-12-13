import { expect,test } from "@playwright/test";
import { stage3SignIn } from "./stage3-fixture";

test("stage 3: ordinary mobile CRM and calendar routes keep navigation and controls inside the viewport", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await stage3SignIn(page,"OTHER");
  for (const [path,label] of [["/app/contacts","Контакты"],["/app/leads","Заявки"],["/app/calendar","Календарь"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading",{name:label,exact:true}).first()).toBeVisible();
    // Tables can be scrolled inside their own region; the entire document should not overflow.
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  }
});

test("stage 3: 360px search button has a spoken name and opens the command palette", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stage3SignIn(page, "OTHER");
  await page.goto("/app/contacts");
  const search = page.locator("header").getByRole("button", { name: "Поиск", exact: true });
  await expect(search).toBeVisible();
  const dialog = page.getByRole("dialog");
  await search.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();

  // The shortcut must restore its actual origin, not always the header button.
  const contacts = page.getByRole("navigation", { name: "Нижняя навигация" }).getByRole("link", { name: "Контакты" });
  await contacts.focus();
  await page.keyboard.press("Control+k");
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(contacts).toBeFocused();
});

test.describe("mobile calendar navigation", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 800 } });

  test("stage 3: tap More from Contacts to open the calendar without a duplicate link", async ({ page }) => {
    await stage3SignIn(page, "OTHER");
    await page.goto("/app/contacts");
    await expect(page.getByRole("heading", { name: "Контакты", exact: true })).toBeVisible();
    const bottom = page.getByRole("navigation", { name: "Нижняя навигация" });
    await expect(bottom.getByRole("link")).toHaveText(["Обзор", "Заявки", "Контакты", "Чаты"]);
    await bottom.getByRole("button", { name: "Ещё", exact: true }).tap();
    const calendar = page.getByRole("menuitem", { name: "Календарь", exact: true });
    await expect(calendar).toHaveCount(1);
    await calendar.tap();
    await expect(page).toHaveURL(/\/app\/calendar$/);
    await expect(page.getByRole("heading", { name: "Календарь", exact: true })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(bottom).toBeHidden();
    const sidebar = page.getByRole("navigation", { name: "Основная навигация" });
    await expect(sidebar.getByRole("link", { name: "Календарь", exact: true })).toHaveAttribute("aria-current", "page");
  });
});
