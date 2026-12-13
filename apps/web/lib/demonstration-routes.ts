/** Browser paths are explicit; this is not a generic Django proxy. */
export type DemoAccess = "public" | "session" | "platform" | "tenant" | "shared";
export function demonstrationRoute(method: string, path: readonly string[]): DemoAccess | null {
  if (!path.every(part => /^[a-z][a-z0-9_-]{0,39}$/.test(part))) return null;
  const key = path.join("/");
  const exact: Record<string, DemoAccess> = {
    "GET templates": "public", "POST sessions": "public",
    "GET session": "session", "POST session/actions": "session", "GET session/result": "session", "POST session/result/shared": "shared",
    "GET admin/templates": "platform", "POST admin/review": "platform", "POST admin/review/lookup": "platform",
    "POST transfer": "tenant", "POST transfer/preview": "tenant",
  };
  if (Object.hasOwn(exact, method + " " + key)) return exact[method + " " + key]!;
  if ((method === "GET" || method === "PATCH") && path.length === 3 && path[0] === "admin" &&
    path[1] === "templates" && /^[a-z][a-z0-9_-]{1,39}$/.test(path[2]!)) return "platform";
  return null;
}

export const demoToken = /^[A-Za-z0-9_-]{43}$/;
export const demoCode = /^[A-Za-z0-9_-]{32}$/;
export const cookieLifetime = (expiresAt: string, now = Date.now()) => {
  const seconds = Math.ceil((Date.parse(expiresAt) - now) / 1000);
  return Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, 1800)) : 0;
};
