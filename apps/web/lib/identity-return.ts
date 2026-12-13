export const DEMO_IMPORT_PATH = "/app/demo-import";
export const DEMO_WORKSPACES_PATH = "/workspaces?continue=demo-import";
export const DEMO_ACCOUNT_PATH = "/account?continue=demo-import";

export const demoWorkspaceIntent = (value: unknown) => value === "demo-import";

/** Even after login a person must create/select their own company explicitly. */
export function identityDestination(value: unknown): string {
  const path = identityReturn(value);
  return path === DEMO_IMPORT_PATH ? DEMO_WORKSPACES_PATH : path;
}

/** Never redirect a credential form to a caller-controlled origin. */
export function identityReturn(value: unknown): string {
  if (typeof value !== "string") return "/app";
  return /^\/(?:app(?:\/(?:account|demo-import))?|account|workspaces|platform(?:\/(?:access|moderation|support|requests|plans|demo))?|invite\/(?:[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}[.])?[A-Za-z0-9_-]{10,256})$/.test(value) ? value : "/app";
}

export function identityLink(route: "/login" | "/register" | "/reset", value: unknown): string {
  const next = identityReturn(value);
  return next === "/app" ? route : `${route}?${new URLSearchParams({ next })}`;
}
