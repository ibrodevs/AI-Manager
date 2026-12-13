import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

const script = readFileSync(new URL("../public/all-widget/v1/loader.js", import.meta.url), "utf8");
const now = Date.UTC(2026, 0, 1);
afterEach(() => { vi.useRealTimers(); });

// Run the installed, dependency-free loader with a stored synthetic session.
// Only these unit tests control the clock/transport; the browser journey uses Django.
class ElementStub extends EventTarget {
  textContent = "";
  name = ""; type = ""; value = "";
  role = "";
  dataset = {};
  disabled = false;
  style = { setProperty() {} };
  append() {}
  replaceChildren() {}
  focus() {}
  attachShadow() { return this; }
  setAttribute(key: string, value: string) { if (key === "role") this.role = value; }
  removeAttribute() {}
  click() { if (!this.disabled) this.dispatchEvent(new Event("click")); }
}

async function widget(first: () => Response) {
  vi.useFakeTimers({ now });
  const nodes: ElementStub[] = [];
  const removeItem = vi.fn();
  const finish = vi.fn().mockImplementationOnce(first).mockImplementation(() => new Response(null, { status: 204 }));
  const fetch = vi.fn(async (url: string) => url.endsWith("/finish") ? finish() :
    Response.json(url.includes("/history") ? { messages: [], closed: false } : { available: true }));
  const document = Object.assign(new EventTarget(), {
    currentScript: { src: "https://widget.example.invalid/loader.js", dataset: { widget: "12345678-1234-1234-1234-123456789abc" } },
    visibilityState: "visible", body: new ElementStub(), querySelector: () => null,
    createElement: () => { const node = new ElementStub(); nodes.push(node); return node; },
  });
  runInNewContext(script, {
    window: { crypto }, location: { href: "https://site.example.invalid/" }, document, fetch,
    localStorage: { getItem: () => "a".repeat(64), removeItem },
    setTimeout, clearTimeout, Date, URL, AbortSignal, Headers, FormData,
  });
  const button = (name: string) => nodes.find(n => n.textContent === name)!;
  const launcher = button("Чат с компанией");
  launcher.click();
  await vi.advanceTimersByTimeAsync(0);
  const draft = nodes.find(n => n.name === "message")!;
  const upload = nodes.find(n => n.type === "file")!;
  draft.value = "Неотправленный текст";
  upload.value = "pending.txt";
  const pending = () => [draft.value, upload.value];
  return { pending, fetch, document, launcher, hide: button("×"), reset: button("Завершить сеанс"), removeItem, finish,
    status: nodes.find(n => n.role === "status")! };
}

it.each([
  ["7", 7], ["90", 90], [new Date(now + 18_000).toUTCString(), 18], ["invalid", 60], ["", 60],
] as const)("honours a readable 429 (%s) without invalidating the visitor or replaying finish", async (value, seconds) => {
  const w = await widget(() => new Response(null, { status: 429, headers: value ? { "Retry-After": value } : {} }));
  w.reset.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.status.textContent).toContain("Завершение сеанса не подтверждено.");
  expect(w.status.textContent).toContain("через " + seconds + " с.");
  const count = w.fetch.mock.calls.length;
  w.hide.click(); w.launcher.click();
  await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
  expect(w.reset.disabled).toBe(true);
  expect(w.fetch).toHaveBeenCalledTimes(count);
  await vi.advanceTimersByTimeAsync(1);
  expect(w.reset.disabled).toBe(false);
  expect(w.finish).toHaveBeenCalledTimes(1);
  expect(w.removeItem).not.toHaveBeenCalled();
  expect(w.pending()).toEqual(["Неотправленный текст", "pending.txt"]);
  w.reset.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.status.textContent).toBe("Сеанс завершён.");
  expect(w.removeItem).toHaveBeenCalledOnce();
  expect(w.pending()).toEqual(["", ""]);
});

it("clears both pending fields on confirmed session revocation", async () => {
  const w = await widget(() => new Response(null, { status: 401 }));
  w.reset.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.removeItem).toHaveBeenCalledOnce();
  expect(w.status.textContent).toContain("Сеанс истёк.");
  expect(w.pending()).toEqual(["", ""]);
});

it("keeps the session after an opaque preflight failure without inventing a rate-limit reason", async () => {
  const w = await widget(() => { throw new TypeError("Failed to fetch"); });
  w.reset.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.status.textContent).toContain("Нет ответа от сервера.");
  expect(w.status.textContent).not.toMatch(/Failed|Слишком много|Сеанс завершён/);
  expect(w.removeItem).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(15_000);
  expect(w.reset.disabled).toBe(false);
  expect(w.finish).toHaveBeenCalledTimes(1);
  expect(w.pending()).toEqual(["Неотправленный текст", "pending.txt"]);
});

it("does not poll when collapsed or backgrounded, or double-refresh a fresh panel", async () => {
  const w = await widget(() => new Response(null, { status: 200 }));
  expect(w.fetch).toHaveBeenCalledTimes(2);
  w.hide.click(); w.launcher.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.fetch).toHaveBeenCalledTimes(2);
  w.hide.click();
  await vi.advanceTimersByTimeAsync(60_000);
  w.document.visibilityState = "hidden";
  w.launcher.click();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(w.fetch).toHaveBeenCalledTimes(2);
  w.document.visibilityState = "visible";
  w.document.dispatchEvent(new Event("visibilitychange"));
  w.document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(0);
  expect(w.fetch).toHaveBeenCalledTimes(4);
  w.reset.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(w.removeItem).not.toHaveBeenCalled();
  expect(w.pending()).toEqual(["Неотправленный текст", "pending.txt"]);
  expect(w.status.textContent).toContain("Завершение сеанса не подтверждено.");
});
