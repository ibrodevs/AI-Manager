/** Generate the fixed, public acceptance site with an exact origin and installation ID. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export async function renderWidgetSite(frontend, widget, output) {
  const origin = new URL(frontend);
  if (origin.origin !== frontend || !/^[a-z0-9.-]+$/i.test(origin.hostname) ||
      (origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost","127.0.0.1"].includes(origin.hostname))))
    throw new Error("Use an exact HTTPS frontend origin, or local loopback HTTP.");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widget))
    throw new Error("Use the public widget installation UUID.");
  const template = await readFile(new URL("stage4-widget-site.html", import.meta.url), "utf8");
  const html = template.replaceAll("__FRONTEND_ORIGIN__", origin.origin).replaceAll("__PUBLIC_WIDGET_ID__", widget.toLowerCase());
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, html, "utf8");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values } = parseArgs({ options: {frontend: {type:"string"}, widget: {type:"string"}, out:{type:"string"}} });
  await renderWidgetSite(values.frontend, values.widget, values.out);
}
