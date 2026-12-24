import type { CallTurn } from "@all/types";

const STEP = 4; // px между штрихами
type Lane = "ai" | "operator" | "caller";

/** Условная «громкость» штриха: в данных есть только время реплик, высота нужна, чтобы дорожка читалась как речь */
const loudness = (x: number, seq: number) => 0.22 + 0.78 * Math.abs(Math.sin(x * 0.46 + seq) * 0.55 + Math.sin(x * 0.14 + seq * 2) * 0.45);

export function trackPaths(turns: Pick<CallTurn, "seq" | "speaker" | "startMs" | "endMs">[], totalMs: number, width: number, height: number): Record<Lane, string> {
  const out: Record<Lane, string> = { ai: "", operator: "", caller: "" };
  if (totalMs <= 0 || width <= 0) return out;
  const mid = height / 2;
  const max = mid - 4;
  for (const t of turns) {
    const from = (t.startMs / totalMs) * width;
    const to = Math.min(width, (t.endMs / totalMs) * width);
    // У короткой реплики остаётся хотя бы один штрих: «да» на дорожке должно быть видно
    for (let x = Math.ceil(from / STEP) * STEP + 1, n = 0; x < to || n === 0; x += STEP, n++) {
      const at = Math.min(x, width - 1);
      const len = Math.max(1, loudness(at, t.seq) * max);
      out[t.speaker] += t.speaker === "caller" ? `M${at} ${mid + 3}v${len.toFixed(1)}` : `M${at} ${mid - 3}v${(-len).toFixed(1)}`;
    }
  }
  return out;
}
