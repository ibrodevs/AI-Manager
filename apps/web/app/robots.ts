import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  if (env.DEMO_ENVIRONMENT === "1") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: ["/"], disallow: ["/api/", "/app$", "/app/", "/account", "/platform/", "/workspaces", "/admin/", "/onboarding/", "/invite/", "/demo/", "/login", "/register", "/signup", "/reset"] },
    sitemap: new URL("/sitemap.xml", env.APP_URL).toString(),
  };
}
