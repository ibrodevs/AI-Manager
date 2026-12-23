import { expect, test, type Page } from "@playwright/test";

/**
 * Кабинет поверх локального голосового стенда (AI-Manager-backend/scripts/voice-local.sh up).
 * Запуск: E2E_MODE=voice, VOICE_STAND_PASSWORD — тот же, что при запуске стенда; до этого нужен хотя бы один
 * звонок: scripts/voice-local.sh smoke full_call. Речь на стенде тестовая: тоны вместо голоса.
 */
const password = process.env.VOICE_STAND_PASSWORD ?? "";
test.skip(!password, "Нужен VOICE_STAND_PASSWORD");
test.use({
  permissions: ["microphone"],
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ["--autoplay-policy=no-user-gesture-required"],
  },
});

async function login(page: Page, role: "owner" | "admin" | "staff" | "accountant" = "owner") {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(`voice.a.${role}@example.com`);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.waitForURL("**/app**");
}
const openCallWithAudio = async (page: Page) => {
  const untranslated: string[] = [];
  page.on("console", (message) => { if (message.text().includes("MISSING_MESSAGE")) untranslated.push(message.text()); });
  await page.goto("/app/calls");
  const card = page.locator("[data-playback-status]").first();
  // До гидратации клик по строке никто не обрабатывает.
  await expect(async () => {
    await page.locator("tbody tr").filter({ hasText: "Заявка создана" }).first().click();
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  expect(untranslated).toEqual([]);
  return card;
};

test("статус линии понятен и не раскрывает реквизиты", async ({ page }) => {
  await login(page);
  await page.goto("/app/integrations");
  const panel = page.getByTestId("voice-status");
  await expect(panel.getByText("Тестовый режим", { exact: true })).toBeVisible();
  await expect(panel.locator('[data-component="sip"][data-state="ok"]')).toBeVisible();
  await expect(panel.locator('[data-component="tts"][data-state="test_mode"]')).toContainText("реальные звонки не обслуживаются");
  await panel.getByRole("button", { name: "Проверить" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  expect(await panel.innerText()).not.toMatch(/127\.0\.0\.1|ws:|http/);
});

test("карточка звонка играет настоящую запись, а истёкшая ссылка обновляется", async ({ page }) => {
  await login(page, "admin");
  // Все ссылки мёртвые, пока браузер не попробует открыть одну из них: так выглядит карточка, открытая полчаса назад.
  let dead = 0;
  page.on("request", (request) => { if (/X-Amz-Signature=0(&|$)/.test(request.url())) dead += 1; });
  await page.route("**/api/read/call-recording/**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (!dead) { body.url = body.url.replace(/X-Amz-Signature=\w+/, "X-Amz-Signature=0"); body.expiresAt = new Date(Date.now() - 1000).toISOString(); }
    await route.fulfill({ response, json: body });
  });
  const player = await openCallWithAudio(page);
  await expect(player).toHaveAttribute("data-playback-status", "ready", { timeout: 15_000 });
  expect(dead).toBeGreaterThan(0); // браузер пробовал старую ссылку, карточка сама взяла новую
  await player.getByRole("button", { name: "Воспроизвести", exact: true }).click();
  const position = player.getByRole("slider");
  await expect.poll(async () => Number(await position.getAttribute("aria-valuenow"))).toBeGreaterThan(300);
  await expect(page.getByText("Сколько стоит замена масла?").first()).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-playback-status]").first()).toHaveAttribute("data-playback-status", "ready", { timeout: 15_000 });
});

test("недоступное хранилище названо, а не молчит", async ({ page }) => {
  await login(page);
  await page.route("**/api/read/call-recording/**", (route) => route.fulfill({ json: { status: "unavailable", url: null } }));
  await openCallWithAudio(page);
  const note = page.getByTestId("recording-note");
  await expect(note).toContainText("не отвечает");
  await page.unroute("**/api/read/call-recording/**");
  await note.getByRole("button", { name: "Обновить" }).click();
  await expect(page.locator("[data-playback-status]").first()).toHaveAttribute("data-playback-status", "ready", { timeout: 15_000 });
});

test("сотрудник без назначенных звонков не видит ни звонков, ни статуса линии", async ({ page }) => {
  await login(page, "staff");
  await page.goto("/app/calls");
  await expect(page.locator("tbody tr")).toHaveCount(0);
  await page.goto("/app/integrations");
  await expect(page).toHaveURL(/\/app$/);
});

test("разговор из браузера идёт через LiveKit и появляется в CRM", async ({ page }) => {
  // Вместо микрофона — дорожка с тоном 720 Гц: на стенде это фраза «Сколько стоит замена масла?».
  // Дальше всё настоящее: WebRTC, LiveKit, воркер, Django.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const out = context.createMediaStreamDestination();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 720;
      gain.gain.value = 0;
      for (const at of [7, 12]) { gain.gain.setValueAtTime(0.4, context.currentTime + at); gain.gain.setValueAtTime(0, context.currentTime + at + 0.7); }
      oscillator.connect(gain).connect(out);
      oscillator.start();
      return out.stream;
    };
  });
  await login(page);
  await page.goto("/app/assistant");
  await page.getByRole("button", { name: "Как по телефону" }).click();
  const call = page.getByTestId("worker-call");
  await call.getByRole("button", { name: "Начать разговор" }).click();
  await expect(call).toHaveAttribute("data-state", "active", { timeout: 20_000 });
  await expect(call.getByText("Речевые провайдеры в тестовом режиме", { exact: false })).toBeVisible();
  // Голос ассистента действительно звучит в браузере.
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("audio").length)).toBeGreaterThan(0);
  await page.waitForTimeout(14_000);
  await call.getByRole("button", { name: "Завершить" }).click();
  await expect(call).toHaveAttribute("data-state", "ended");
  await page.waitForTimeout(2500);
  await call.getByRole("link", { name: "Открыть карточку звонка" }).click();
  await expect(page.getByText("Тестовый разговор из браузера").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Сколько стоит замена масла?").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/1\s?500 сом/).first()).toBeVisible();
});
