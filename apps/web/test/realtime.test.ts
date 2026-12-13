import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { subscribeRealtime } from "@/lib/use-realtime";

// Only this unit controls the browser's EventSource. No test routes or replay.
let stream: Stream;
class Stream extends EventTarget {
  static OPEN = 1;
  readyState = 0;
  onerror?: () => void;
  onmessage?: (m: { data: string }) => void;
  constructor() { super(); stream = this; }
  open() { this.readyState = Stream.OPEN; this.dispatchEvent(new Event("open")); }
  close() { this.readyState = 2; }
}

const cleanup: (() => void)[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", { documentElement: { dataset: { rt: "sse" } } });
  vi.stubGlobal("EventSource", Stream);
});
afterEach(() => {
  for (const stop of cleanup.splice(0)) stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function interrupt() {
  const previous = stream;
  previous.onerror!();
  expect(previous.readyState).toBe(2);
  vi.advanceTimersByTime(3000);
  expect(stream).not.toBe(previous);
}

it("recovers only on a successful new connection, never on initial open, failure, or a message", () => {
  const refresh = vi.fn();
  const receive = vi.fn();
  cleanup.push(subscribeRealtime(receive, refresh));
  interrupt();
  stream.open();
  stream.onmessage!({ data: '{"type":"appointment.changed"}' });
  expect(receive).toHaveBeenCalledOnce();
  interrupt();
  interrupt();
  expect(refresh).not.toHaveBeenCalled();
  stream.open();
  stream.open(); // Not a second connection.
  expect(refresh).toHaveBeenCalledOnce();
  interrupt();
  stream.open();
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("shares the shell connection but stops recovery when the calendar unmounts", () => {
  const refresh = vi.fn();
  const shell = vi.fn();
  cleanup.push(subscribeRealtime(shell));
  stream.open();
  const shared = stream;
  const leave = subscribeRealtime(vi.fn(), refresh);
  cleanup.push(leave);
  expect(stream).toBe(shared);
  expect(refresh).not.toHaveBeenCalled();
  interrupt();
  stream.open();
  expect(refresh).toHaveBeenCalledOnce();
  interrupt();
  leave();
  stream.open();
  stream.onmessage!({ data: '{"type":"notification"}' });
  expect(shell).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
});
