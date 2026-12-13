"use client";

type WorkspaceDestination = "/app" | "/workspaces" | "/app/settings/company" | "/app/demo-import";

/**
 * Deliberately discard the current document and its router/realtime state
 * after a tenant context or authorization change. Never follow a backend URL.
 */
export function navigateAfterWorkspaceChange(destination: WorkspaceDestination) {
  window.location.assign(destination);
}
