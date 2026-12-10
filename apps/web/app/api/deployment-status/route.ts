import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Public smoke signal: checks the backend configured on this Vercel deployment. */
export async function GET() {
  const configured = env.DATA_SOURCE === "django" &&
    (process.env.NODE_ENV !== "production" || new URL(env.DJANGO_API_URL).protocol === "https:");
  let backendReady = false;
  if (configured) {
    try {
      const response = await fetch(new URL("/ready/", env.DJANGO_API_URL), {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const result: unknown = await response.json();
        backendReady = typeof result === "object" && result !== null &&
          "status" in result && result.status === "ready" &&
          "checks" in result && typeof result.checks === "object" && result.checks !== null &&
          "database" in result.checks && result.checks.database === "ok" &&
          "cache" in result.checks && result.checks.cache === "ok";
      }
    } catch { /* Return a degraded status without logging backend details. */ }
  }
  return Response.json({
    status: configured && backendReady ? "ready" : "degraded",
    backendReady,
    frontendCommit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  }, {
    status: configured && backendReady ? 200 : 503,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
