"use client";

import type { AiMode } from "@all/types";
import { setAiMode } from "./actions";

// The header switch and dashboard banner can be clicked in the same render.
// Share one lock so a second click cannot issue a second mutation.
let changing = false;

export async function requestAiMode(mode: AiMode) {
  if (changing) return null;
  changing = true;
  try {
    return await setAiMode(mode);
  } finally {
    changing = false;
  }
}
