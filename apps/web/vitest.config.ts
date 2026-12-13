import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Next preserves JSX for its own compiler. Component tests run without that step.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)), "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)) } },
  test: { include: ["test/**/*.test.{ts,tsx}"] },
});
