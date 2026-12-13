import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function hash(input: unknown) {
  return typeof input === "string" && /^[a-f0-9]{40}$/i.test(input) ? input.toLowerCase() : null;
}

/** Public smoke verifies the configured API, never echoes unvalidated environment values. */
export async function GET() {
  const configured = env.DATA_SOURCE === "django" &&
    (process.env.NODE_ENV !== "production" || new URL(env.DJANGO_API_URL).protocol === "https:");
  const markers = [process.env.VERCEL_GIT_COMMIT_SHA, process.env.RENDER_GIT_COMMIT, process.env.RELEASE_COMMIT_SHA]
    .map(v => v?.trim()).filter((v): v is string => !!v);
  const validMarkers = new Set(markers.map(hash));
  const frontendCommit = validMarkers.size === 1 && !validMarkers.has(null) ? [...validMarkers][0] : null;
  const required = process.env.REQUIRE_RELEASE_IDENTITY === "1";
  const setting = process.env.EXPECTED_BACKEND_COMMIT?.trim();
  const expected = hash(setting);
  let backendReady = false, backendCommit: string | null = null;
  if (configured) {
    try {
      const response = await fetch(new URL("/ready/", env.DJANGO_API_URL), {
        headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const result = await response.json();
        backendReady = !!result && result.status === "ready" && result.checks?.database === "ok" && result.checks?.cache === "ok";
        backendCommit = hash(result?.backendCommit);
      }
    } catch { /* Never log private backend details. */ }
  }
  const pairStatus = setting && !expected ? "invalid" : expected
    ? !backendCommit ? "unverified" : backendCommit === expected ? "matched" : "mismatch"
    : "unverified";
  const ready = configured && backendReady && (!markers.length || !!frontendCommit)
    && (!setting || pairStatus === "matched") && (!required || (!!frontendCommit && pairStatus === "matched"));
  return Response.json({ status: ready ? "ready" : "degraded", backendReady, frontendCommit, backendCommit, pairStatus }, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
