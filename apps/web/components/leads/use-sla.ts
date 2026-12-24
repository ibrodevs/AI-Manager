"use client";
import * as React from "react";
import type { Lead } from "@all/types";
import { formatSpan } from "@/lib/format";
import { useNow } from "@/lib/use-now";

/**
 * Срок ответа. Тревожно только то, что никто не взял:
 * late — срок вышел, а ответственного нет; left — время на ответ ещё есть; age — заявку ведут, показываем, сколько уже идёт.
 */
export interface Sla { kind: "late" | "left" | "age"; label: string; ms: number }

export function slaOf(l: Pick<Lead, "status" | "assigneeId" | "dueAt" | "createdAt">, now: number): Sla | null {
  if (l.status === "won" || l.status === "lost") return null;
  if (l.assigneeId) {
    const ms = now - new Date(l.createdAt).getTime();
    return { kind: "age", label: formatSpan(ms), ms };
  }
  if (!l.dueAt) return null;
  const ms = new Date(l.dueAt).getTime() - now;
  return { kind: ms < 0 ? "late" : "left", label: formatSpan(ms), ms: Math.abs(ms) };
}

export function useSla() {
  const now = useNow();
  return React.useCallback((l: Lead) => slaOf(l, now), [now]);
}
