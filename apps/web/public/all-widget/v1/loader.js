(() => {
  "use strict";
  const script = document.currentScript;
  const install = script?.dataset.widget;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!script || !install || !uuid.test(install) || !window.crypto?.getRandomValues) return;
  const provider = new URL(script.src, location.href).origin;
  if (!provider.startsWith("https://") && !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(provider)) return;
  if (document.querySelector(`all-support-widget[data-install="${install}"]`)) return;

  const tokenKey = "all-widget-v1:" + provider + ":" + install;
  const prefix = new URL(`/api/public-widget/v1/${install}`, provider);
  const validatedToken = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
  const getStoredToken = () => {
    try { const value = localStorage.getItem(tokenKey); return validatedToken(value) ? value : ""; }
    catch { return ""; }
  };
  const remember = (value) => {
    try { if (value) localStorage.setItem(tokenKey, value); else localStorage.removeItem(tokenKey); }
    catch { /* Private-browser storage policy can make the chat ephemeral. */ }
  };
  const newNonce = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("");
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const btn = (label, cls = "action") => { const el = make("button", cls, label); el.type = "button"; return el; };
  const field = (name, control) => { const label = make("label", "field"); label.append(make("span", null, name), control); return label; };

  const host = document.createElement("all-support-widget");
  host.dataset.install = install;
  const root = host.attachShadow({ mode: "open" });
  const css = make("link"); css.rel = "stylesheet"; css.href = new URL("/all-widget/v1/widget.css", provider).href;
  root.append(css);
  const launcher = btn("Чат с компанией", "launch");
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "all-widget-chat");
  const panel = make("section", "panel");
  panel.id = "all-widget-chat";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "all-widget-title");
  const header = make("header");
  const identity = make("div", "identity");
  const logo = make("img", "logo");
  logo.alt = ""; logo.hidden = true;
  const information = make("div");
  const title = make("h2", null, "Чат"); title.id = "all-widget-title";
  const availability = make("p", "availability", "Проверяем доступность");
  const hide = btn("Закрыть панель чата", "hide"); hide.textContent = "×"; hide.setAttribute("aria-label", "Закрыть панель чата");
  information.append(title, availability); identity.append(logo, information); header.append(identity, hide);
  const intro = make("p", "intro");
  const fallback = make("p", "fallback"); fallback.hidden = true;
  const status = make("p", "status"); status.setAttribute("role", "status");
  const log = make("div", "history"); log.setAttribute("role", "log"); log.setAttribute("aria-label", "История переписки");
  const initial = make("form", "initial"); initial.hidden = true;
  const name = make("input"); name.name = "name"; name.maxLength = 80; name.autocomplete = "given-name";
  const consent = make("input"); consent.type = "checkbox"; consent.required = true;
  const terms = make("label", "terms");
  terms.append(consent, make("span", null, "Согласен на обработку данных, которые я отправляю для ответа компании."));
  const privacy = make("a", "terms-link", "Политика конфиденциальности"); privacy.hidden = true;
  privacy.target = "_blank"; privacy.rel = "noopener noreferrer";
  const begin = btn("Начать чат"); begin.type = "submit";
  initial.append(field("Имя (необязательно)", name), terms, privacy, begin);
  const composer = make("form", "composer"); composer.hidden = true;
  const draft = make("textarea"); draft.name = "message"; draft.maxLength = 2_000; draft.rows = 2;
  const upload = make("input"); upload.type = "file"; upload.accept = "image/png,image/jpeg,text/plain,.txt";
  const send = btn("Отправить"); send.type = "submit";
  const reset = btn("Завершить сеанс", "secondary");
  const controls = make("div", "controls"); controls.append(send, reset);
  composer.append(field("Сообщение посетителя", draft), field("Прикрепить файл до 1 МБ", upload), controls);
  panel.append(header, intro, fallback, status, log, initial, composer);
  root.append(launcher, panel);
  (document.body ?? document.documentElement).append(host);

  let token = getStoredToken(), nonce = "", next = null, polling = false, busy = false;
  let config = null, recentMetadata = 0, threadClosed = false, retry = null;
  const pollDelay = () => threadClosed ? 10_000 : 7_500;
  const visible = () => !panel.hidden && document.visibilityState === "visible";
  let timer, resumeTimer, lastRead = 0, backoff = 0, notice = "", finishing = false;
  const known = new Map();
  function tell(text) { status.textContent = notice || text || ""; status.hidden = !status.textContent; }
  function apply() {
    initial.hidden = !config || !!token;
    composer.hidden = !config || !token;
    draft.disabled = threadClosed;
    upload.disabled = threadClosed;
    send.disabled = threadClosed || busy || finishing || !!notice;
    reset.disabled = busy || finishing || !!notice;
  }
  function sessionLoss() {
    clearTimeout(timer); clearTimeout(resumeTimer);
    lastRead = backoff = 0; notice = "";
    token = ""; remember(""); nonce = ""; known.clear(); log.replaceChildren(); next = null;
    // Hiding or archiving a chat is not a session boundary. A 204 or revocation is.
    draft.value = ""; upload.value = "";
    threadClosed = false; retry = null; apply();
    tell("Сеанс истёк. Начните новый чат.");
  }
  function apiAddress(path) {
    const [resource, query] = path.split("?", 2);
    // Next normalizes trailing slashes by redirect; cross-origin preflights
    // must reach their handler without redirects.
    return prefix.href + (resource ? "/" + resource.replace(/\/$/, "") : "") + (query ? "?" + query : "");
  }
  function pause(path, response) {
    // A denied preflight is opaque to the page. Don't assume that a network
    // error was a 429, and never retry the visitor's POST automatically.
    const value = response?.headers.get("Retry-After")?.trim();
    const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
    const wait = Number.isFinite(delay) && delay >= 0 ? Math.max(1000, delay) : response ? 60_000 : 15_000;
    backoff = Math.max(backoff, Date.now() + wait);
    const finish = path === "finish/";
    const reason = response ? "Слишком много запросов." : "Нет ответа от сервера.";
    notice = (finish ? "Завершение сеанса не подтверждено. " : "") + reason +
      " Повторите через " + Math.ceil((backoff - Date.now()) / 1000) + " с.";
    clearTimeout(timer); clearTimeout(resumeTimer);
    apply(); tell(notice);
    function resume() {
      const left = backoff - Date.now();
      if (left > 0) { resumeTimer = setTimeout(resume, Math.min(left, 2_147_000_000)); return; }
      notice = ""; apply();
      tell(finish ? "Чтобы завершить сеанс, нажмите «Завершить сеанс» ещё раз." : "Можно повторить.");
      if (!finish) void refresh();
    }
    resume();
    return Error(notice);
  }
  async function call(path, option = {}) {
    if (notice) throw Error(notice);
    const session = token;
    const headers = new Headers();
    if (option.auth) headers.set("Authorization", "Widget " + token);
    if (option.body && !(option.body instanceof FormData)) headers.set("Content-Type", "application/json");
    const res = await fetch(apiAddress(path), {
      method: option.body ? "POST" : "GET", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error",
      headers, body: option.body instanceof FormData ? option.body : option.body ? JSON.stringify(option.body) : undefined,
      signal: AbortSignal.timeout(12_000),
    }).catch(() => {
      if (option.auth && session !== token) throw Error("Сеанс изменился.");
      throw pause(path);
    });
    if (option.auth && session !== token) throw Error("Сеанс изменился.");
    if (res.status === 401 && option.auth) {
      sessionLoss();
      throw Error("Сеанс истёк. Начните новый чат.");
    }
    if (res.status === 429) throw pause(path, res);
    if (path === "finish/" && res.status !== 204) throw Error("Завершение сеанса не подтверждено. Повторите позже.");
    if (!res.ok) {
      const details = await res.json().catch(() => ({}));
      const err = Error(typeof details.detail === "string" && details.detail.length <= 400 ? details.detail : "Чат временно недоступен.");
      err.status = res.status;
      throw err;
    }
    if (option.bytes) return res.blob();
    return res.status === 204 ? undefined : res.json();
  }
  function configurationFailure() {
    config = null; recentMetadata = Date.now();
    availability.textContent = "Доступность не подтверждена";
    fallback.hidden = true;
    tell("Виджет недоступен. Проверьте соединение или обратитесь к компании другим способом.");
    apply();
  }
  async function getMetadata() {
    config = await call("");
    recentMetadata = Date.now();
    launcher.textContent = config.name || "Чат с компанией";
    title.textContent = config.name || "Чат";
    intro.textContent = config.greeting || "";
    availability.textContent = config.available ? "Оператор доступен" : "Оператор сейчас не в сети";
    fallback.textContent = config.fallbackText || "Оставьте сообщение: оно появится в очереди компании без обещания немедленного ответа.";
    fallback.hidden = config.available;
    const color = /^#[a-f0-9]{6}$/i.test(config.primaryColor) ? config.primaryColor : "#2458ae";
    host.style.setProperty("--all-brand", color);
    const red = parseInt(color.slice(1, 3), 16), green = parseInt(color.slice(3, 5), 16), blue = parseInt(color.slice(5, 7), 16);
    host.style.setProperty("--all-brand-text", (red * 299 + green * 587 + blue * 114) / 1000 >= 155 ? "#171717" : "#fff");
    try {
      const url = new URL(config.privacyUrl);
      privacy.hidden = url.protocol !== "https:";
      if (!privacy.hidden) privacy.href = url.href;
    } catch { privacy.hidden = true; privacy.removeAttribute("href"); }
    if (config.hasLogo && logo.hidden) {
      try {
        const blob = await call("logo/", { bytes: true });
        const object = URL.createObjectURL(blob);
        logo.addEventListener("load", () => URL.revokeObjectURL(object), { once: true });
        logo.src = object; logo.hidden = false;
      } catch { logo.hidden = true; }
    } else if (!config.hasLogo) {
      logo.hidden = true;
      logo.removeAttribute("src");
    }
    apply();
  }
  function attachment(file) {
    if (!file || !uuid.test(file.id) || typeof file.name !== "string") return null;
    const button = btn("Скачать: " + file.name.slice(0, 120), "file-button");
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const bytes = await call(`files/${file.id}/`, { auth: true, bytes: true });
        const href = URL.createObjectURL(bytes);
        const link = make("a"); link.href = href; link.download = file.name.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 120);
        root.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(href), 30_000);
      } catch (err) { tell(err.message || "Файл недоступен."); }
      finally { button.disabled = false; }
    });
    return button;
  }
  function message(item) {
    if (!item || !uuid.test(item.id) || !["in", "out"].includes(item.direction)) return;
    if (known.has(item.id)) return;
    const row = make("article", item.direction === "in" ? "bubble visitor" : "bubble operator");
    const author = make("span", "sender", item.direction === "in" ? "Вы" : "Оператор");
    const text = make("p", null, typeof item.body === "string" ? item.body : "");
    row.append(author, text);
    if (Array.isArray(item.attachments)) for (const f of item.attachments) { const file = attachment(f); if (file) row.append(file); }
    if (item.direction === "out" && item.status !== "delivered") {
      const confirm = btn("Подтвердить прочтение", "secondary receipt");
      confirm.addEventListener("click", async () => {
        // Explicit visitor acknowledgement. Polling never produces a receipt.
        if (panel.hidden || document.visibilityState !== "visible" || !row.isConnected) return;
        confirm.disabled = true;
        try {
          await call("receipt/", { auth: true, body: { ids: [item.id] } });
          confirm.replaceWith(make("span", "seen", "Прочтение подтверждено"));
        } catch (err) { tell(err.message || "Не удалось подтвердить прочтение."); confirm.disabled = false; }
      });
      row.append(confirm);
    } else if (item.direction === "out" && item.status === "delivered") {
      row.append(make("span", "seen", "Прочтение подтверждено"));
    }
    known.set(item.id, row);
    log.append(row);
    if (known.size > 500) { const first = known.keys().next().value; known.get(first)?.remove(); known.delete(first); }
  }
  async function history() {
    const session = token;
    try {
      for (let i = 0; i < 6 && visible() && !finishing; i++) {
        const q = next ? `?after=${encodeURIComponent(next)}` : "";
        const res = await call("history/" + q, { auth: true });
        if (session !== token || finishing) return;
        if (!Array.isArray(res.messages)) throw Error("История временно недоступна.");
        const oldCount = known.size;
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight <= 90;
        for (const row of res.messages) message(row);
        if (atEnd && known.size !== oldCount) log.scrollTop = log.scrollHeight;
        if (threadClosed && !res.closed) tell("");
        threadClosed = !!res.closed;
        if (threadClosed) tell("Диалог закрыт. Можно завершить сеанс и начать новый чат.");
        apply();
        const last = res.messages.at(-1)?.id;
        if (uuid.test(last || "")) next = last;
        if (res.messages.length < 50 || !last) break;
      }
    } catch (err) {
      if (session !== token || finishing) return;
      if (err.status === 404 && next) {
        // A tenant retention action can remove a previous page cursor.
        next = null; known.clear(); log.replaceChildren();
      }
      tell(err.message || "История временно недоступна.");
    }
  }
  // History and its cross-origin preflight both consume the anonymous budget.
  // Serialize metadata and history; reopening a fresh panel needs neither.
  async function refresh(force = false) {
    if (force) lastRead = 0;
    if (polling || finishing || notice || !visible()) return;
    clearTimeout(timer);
    polling = true;
    try {
      if (!config || Date.now() - recentMetadata >= 45_000) await getMetadata();
      if (token && visible() && !finishing && Date.now() - lastRead >= pollDelay()) {
        lastRead = Date.now();
        await history();
      }
    } catch { configurationFailure(); }
    finally {
      polling = false;
      if (visible() && !finishing && !notice) {
        const delay = token && config ? Math.max(0, pollDelay() - (Date.now() - lastRead)) : 45_000;
        timer = setTimeout(() => void refresh(), delay);
      }
    }
  }
  function open() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    hide.focus();
    void refresh();
  }
  function close() {
    clearTimeout(timer);
    panel.hidden = true; launcher.setAttribute("aria-expanded", "false"); launcher.focus();
  }
  document.addEventListener("visibilitychange", () => {
    if (visible()) void refresh();
    else clearTimeout(timer);
  });
  hide.addEventListener("click", close);
  launcher.addEventListener("click", () => { if (panel.hidden) void open(); else close(); });
  panel.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  initial.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!consent.checked || !config || begin.disabled) return;
    begin.disabled = true; tell("");
    nonce ||= newNonce();
    try {
      const result = await call("session/", { body: { name: name.value.trim(), consent: true, nonce } });
      if (!validatedToken(result.token)) throw Error("Не удалось начать чат.");
      token = result.token; remember(token); nonce = "";
      initial.reset(); apply();
      draft.focus();
      // A newly created session starts empty. The first send refreshes it
      // immediately, while restored sessions still load on open.
      lastRead = Date.now();
      await refresh();
    } catch (err) { tell(err.message || "Не удалось начать чат."); }
    finally { begin.disabled = false; }
  });
  composer.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = draft.value.trim(), file = upload.files?.[0];
    if (!token || busy || threadClosed || finishing || notice || (!body && !file)) return;
    if (file && file.size > 1024 * 1024) { tell("Файл больше 1 МБ."); return; }
    const signature = JSON.stringify([body, file?.name, file?.size, file?.lastModified]);
    if (!retry || retry.signature !== signature) retry = { signature, id: crypto.randomUUID() };
    busy = true; apply(); tell("");
    try {
      if (file) {
        const form = new FormData(); form.set("body", body); form.set("clientEventId", retry.id); form.set("file", file);
        await call("messages/", { auth: true, body: form });
      } else {
        await call("messages/", { auth: true, body: { body, clientEventId: retry.id } });
      }
      retry = null; draft.value = ""; upload.value = ""; tell("Сообщение сохранено в чате.");
      await refresh(true);
    } catch (err) { tell(err.message || "Не удалось сохранить сообщение."); }
    finally { busy = false; apply(); }
  });
  reset.addEventListener("click", async () => {
    if (!token || busy || finishing || notice) return;
    finishing = true; clearTimeout(timer); apply();
    try { await call("finish/", { auth: true, body: {} }); sessionLoss(); tell("Сеанс завершён."); }
    catch (err) { tell(err.message || "Не удалось завершить сеанс. Повторите позже."); }
    finally { finishing = false; apply(); }
  });
})();
