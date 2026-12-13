import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import CabinetError from "@/app/app/error";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

const button = vi.hoisted(() => vi.fn(({ children }: { children: ReactNode; type: string; onClick: () => void }) => children));
vi.mock("@all/ui", () => ({ Button: button }));

it.each([["ru", ru.common], ["ky", ky.common]] as const)("retries the failed cabinet read in %s instead of replaying a stale render", (locale, common) => {
  const boundary = { error: new Error("private failure"), reset: vi.fn(), retry: vi.fn() };
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{ common }} timeZone="UTC">
      <CabinetError {...boundary} />
    </NextIntlClientProvider>,
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain(common.cabinetLoadError);
  expect(html).toContain(common.retry);
  expect(html).not.toContain(boundary.error.message);
  expect(boundary.retry).not.toHaveBeenCalled();
  const action = button.mock.calls.at(-1)![0];
  expect(action.type).toBe("button");
  action.onClick();
  expect(boundary.retry).toHaveBeenCalledOnce();
  expect(boundary.reset).not.toHaveBeenCalled();
});
