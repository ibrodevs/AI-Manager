/** Build an ordinary, intentionally public acceptance website; consumes no secrets. */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { renderWidgetSite } from "../../apps/web/e2e/fixtures/render-stage4-widget.mjs";

const dest = new URL("../../stage4-widget-site/", import.meta.url);
await mkdir(dest, { recursive: true });
const contents = await readdir(dest, { withFileTypes: true });
if (contents.some(file => !file.isFile() || !["index.html","robots.txt"].includes(file.name)))
  throw new Error("Publish directory contains unrecognized files; refusing to publish.");
await renderWidgetSite(process.env.WIDGET_FRONTEND_ORIGIN, process.env.WIDGET_PUBLIC_ID, fileURLToPath(new URL("index.html", dest)));
await writeFile(new URL("robots.txt", dest), "User-agent: *\nDisallow: /\n", "utf8");
