"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { demoToken } from "@/lib/demonstration-routes";
import { button, DemoError, type DemoSession } from "./contract";
import { readDemo } from "./public-data";
import { DemoSummary } from "./view";

type Result = "loading" | "failed" | "unavailable" | DemoSession;

export function DemoResult() {
  const t = useTranslations("demoWeb");
  const token = useRef<string | null>(null);
  const [state, setState] = useState<Result>("loading");
  const [attempt, setAttempt] = useState(0);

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
      // Keep the reference only in memory across transient failures. Do not
      // fall back to this browser's own result after a bad shared link.
      const fragment = token.current;
      const request = fragment !== null
        ? demoToken.test(fragment)
          ? readDemo("session/result/shared", { resultToken: fragment })
          : Promise.reject(new DemoError("Invalid result reference", 404))
        : readDemo("session/result");
      void request.then(({ session }) => {
        if (!live || id !== generation) return;
        const remaining = Date.parse(session.expiresAt) - Date.now();
        if (!Number.isFinite(remaining) || remaining <= 0) { setState("unavailable"); return; }
        setState(session);
        hideAtExpiry = window.setTimeout(() => setState("unavailable"), remaining);
      }).catch(error => {
        if (live && id === generation) {
          setState(error instanceof DemoError && [404, 410].includes(error.status) ? "unavailable" : "failed");
        }
      });
    };
    refresh();
    // Hide the previous result immediately when a new fragment is opened.
    const onHash = () => { setState("loading"); refresh(); };
    window.addEventListener("hashchange", onHash);
    return () => {
      live = false;
      window.clearTimeout(hideAtExpiry);
      window.removeEventListener("hashchange", onHash);
    };
  }, [attempt]);
  return <div className="mt-8 grid min-w-0 grid-cols-1 gap-4">
    {state === "loading" ? <p role="status">{t("reading")}</p>
      : state === "unavailable" ? <p role="status">{t("unavailable")}</p>
      : state === "failed" ? <>
        <p role="alert">{t("error.resultOffline")}</p>
        <button type="button" className={button} onClick={() => { setState("loading"); setAttempt(n => n + 1); }}>{t("retry")}</button>
      </> : <DemoSummary session={state} />}
    <Link className="underline" href="/demo/web">{t("back")}</Link>
  </div>;
}
