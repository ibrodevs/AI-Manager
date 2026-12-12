/** Never redirect a credential form to a caller-controlled origin. */
export function identityReturn(value: unknown): string {
  if (typeof value !== "string") return "/app";
  return /^\/(?:app(?:\/account)?|account|workspaces|platform(?:\/(?:access|moderation|support|requests|plans))?|invite\/(?:[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}[.])?[A-Za-z0-9_-]{10,256})$/.test(value) ? value : "/app";
}

export function identityLink(route: "/login" | "/register" | "/reset", value: unknown): string {
  const next = identityReturn(value);
  return next === "/app" ? route : `${route}?${new URLSearchParams({ next })}`;
}
