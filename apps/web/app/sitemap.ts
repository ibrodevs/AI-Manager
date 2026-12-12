import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { SITE_PAGES } from "@/lib/marketing-constants";

export default function sitemap(): MetadataRoute.Sitemap {
  if (env.DEMO_ENVIRONMENT === "1") return [];
  return ["/", ...SITE_PAGES.map(([path]) => path).filter((path) => path !== "/blog")].map((path) => ({
    url: new URL(path, env.APP_URL).toString(),
  }));
}
