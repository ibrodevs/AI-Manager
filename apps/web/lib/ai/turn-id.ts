/**
 * Keeps one turnId per user message until the server confirms it.
 * A retry of the same text after a network error reuses the id, so the server
 * replays the stored reply instead of calling the model or creating a lead again.
 */
export interface TurnTracker {
  pending: { message: string; turnId: string } | null;
  newId: () => string;
}

export function createTurnTracker(newId: () => string = () => crypto.randomUUID()): TurnTracker {
  return { pending: null, newId };
}

export function turnIdFor(tracker: TurnTracker, message: string): string {
  if (tracker.pending && tracker.pending.message === message) return tracker.pending.turnId;
  tracker.pending = { message, turnId: tracker.newId() };
  return tracker.pending.turnId;
}

/**
 * Sends one attempt. A transport error (thrown) or a non-ok result keeps the pending id;
 * only a confirmed success clears it, so the next attempt of the same text is a retry.
 */
export async function sendTurn<R extends { ok: boolean }>(
  tracker: TurnTracker,
  send: (input: { message: string; turnId: string }) => Promise<R>,
  message: string,
): Promise<R> {
  const turnId = turnIdFor(tracker, message);
  const result = await send({ message, turnId });
  if (result.ok && tracker.pending?.message === message && tracker.pending.turnId === turnId) {
    tracker.pending = null;
  }
  return result;
}
