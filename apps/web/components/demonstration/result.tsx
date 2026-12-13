"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { demoToken } from "@/lib/demonstration-routes";
import { demoFetch, type DemoSession } from "./contract";
import { DemoSummary } from "./view";

export function DemoResult() {
  const token = useRef<string | null>(null);
  const [state, setState] = useState<{ loading: true } | { loading: false; result: DemoSession | null }>({ loading: true });
  useEffect(() => {
    let live = true;
    let generation = 0;
    let hideAtExpiry: number | undefined;
    const refresh = () => {
      const id = ++generation;
      window.clearTimeout(hideAtExpiry);
      const hash = window.location.hash;
      if (hash) {
        token.current = hash.slice(1);
        window.history.replaceState(window.history.state, "", window.location.pathname);
      }
      const fragment = token.current;
      const request = fragment
        ? demoToken.test(fragment)
          ? demoFetch<{ session: DemoSession }>("session/result/shared", "POST", { resultToken: fragment })
          : Promise.reject(new Error("Invalid result reference"))
        : demoFetch<{ session: DemoSession }>("session/result");
      void request.then(({ session }) => {
        if (!live || id !== generation) return;
        const remaining = Date.parse(session.expiresAt) - Date.now();
        if (!Number.isFinite(remaining) || remaining <= 0) { setState({ loading: false, result: null }); return; }
        setState({ loading: false, result: session });
        hideAtExpiry = window.setTimeout(() => setState({ loading: false, result: null }), remaining);
      }).catch(() => { if (live && id === generation) setState({ loading: false, result: null }); });
    };
    refresh();
    // A second link may navigate to a fragment on this page without remounting.
    window.addEventListener("hashchange", refresh);
    return () => {
      live = false;
      window.clearTimeout(hideAtExpiry);
      window.removeEventListener("hashchange", refresh);
    };
  }, []);
  return <div className="mt-8 grid gap-4">
    {state.loading ? <p role="status">Открываем результат…</p> : state.result
      ? <DemoSummary session={state.result} /> : <p role="status">Результат недоступен: ссылка отозвана, просрочена или не была подготовлена.</p>}
    <Link className="underline" href="/demo/web">К веб-демо</Link>
  </div>;
}
