import { describe, expect, it, vi } from "vitest";
import { createTurnTracker, sendTurn } from "../lib/ai/turn-id";

let counter = 0;
const turnOf = (call: unknown[] | undefined) => (call?.[0] as { turnId: string }).turnId;
const tracker = () => createTurnTracker(() => `turn-${++counter}`);

describe("AI turn retries keep one turnId per message", () => {
  it("retry after a network error reuses the same turnId", async () => {
    const t = tracker();
    const send = vi.fn()
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockResolvedValueOnce({ ok: true, data: { text: "ответ" } });
    await expect(sendTurn(t, send, "Сколько стоит замена масла?")).rejects.toThrow("network down");
    await sendTurn(t, send, "Сколько стоит замена масла?");
    expect(send).toHaveBeenCalledTimes(2);
    expect(turnOf(send.mock.calls[0])).toBe(turnOf(send.mock.calls[1]));
  });

  it("a server error (503) keeps the id for the retry", async () => {
    const t = tracker();
    const send = vi.fn()
      .mockResolvedValueOnce({ ok: false, error: "AI-ассистент временно недоступен." })
      .mockResolvedValueOnce({ ok: true, data: {} });
    await sendTurn(t, send, "Запишите меня");
    await sendTurn(t, send, "Запишите меня");
    expect(turnOf(send.mock.calls[1])).toBe(turnOf(send.mock.calls[0]));
  });

  it("a confirmed success starts a new turn for the same text later", async () => {
    const t = tracker();
    const send = vi.fn().mockResolvedValue({ ok: true, data: {} });
    await sendTurn(t, send, "Здравствуйте");
    await sendTurn(t, send, "Здравствуйте");
    expect(turnOf(send.mock.calls[0])).not.toBe(turnOf(send.mock.calls[1]));
  });

  it("a different message gets a new turnId even after a failure", async () => {
    const t = tracker();
    const send = vi.fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce({ ok: true, data: {} });
    await sendTurn(t, send, "Первое").catch(() => undefined);
    await sendTurn(t, send, "Второе");
    expect(turnOf(send.mock.calls[0])).not.toBe(turnOf(send.mock.calls[1]));
  });
});
