"use client";
import * as React from "react";

/** Текущее время, которое идёт само: на экране, открытом весь день, «11 мин» не застывает */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => { const id = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(id); }, [everyMs]);
  return now;
}
