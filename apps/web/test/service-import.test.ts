import { expect, it } from "vitest";
import { csvColumns, xlsxColumns, serviceFile, mapping, preview, importJob, importList, invalidInput, conflict } from "@/lib/service-import";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

const date = "2026-12-13T15:00:00Z";
const row = { row: 2, name: "Проверка", priceMin: 1250, durationMin: 75 };
const checked = { expiresAt: date, currency: "KGS", count: 1, items: [row], previewToken: "synthetic" };
const queued = { id: "a3c26596-acc6-57ae-ab71-ad72b9d8f8fb", status: "queued", currency: "KGS", count: 2,
  createdAt: date, expiresAt: date, completedAt: null, createdCount: 0, errorCode: "" };
const one = (entries: object) => preview.safeParse({ ...checked, items: [{ ...row, ...entries }] }).success;

it("keeps only column labels, never the raw document, notes or an anonymous data row", () => {
  const sheet = { text: "only on the server", format: "csv", status: "ready",
    rows: [[" Price ", "Name", "Notes"], ["10.25", "Service", "Private note"]] };
  expect(csvColumns.parse(sheet)).toEqual(["Price", "Name", "Notes"]);
  expect(csvColumns.safeParse({ ...sheet, rows: [["Title", "Price"]] }).success).toBe(false);
  expect(csvColumns.safeParse({ ...sheet, format: "xlsx" }).success).toBe(false);
  expect(csvColumns.safeParse({ ...sheet, rows: Array(302).fill(sheet.rows[0]) }).success).toBe(false);
  expect(csvColumns.safeParse({ ...sheet, rows: [Array(41).fill("Column"), ["1"]] }).success).toBe(false);
});

it("allows zero-based columns, including 0 and 39, but no repeats or defaulted guesses", () => {
  expect(mapping.safeParse({ name: "0", price: "39", duration: "" }).success).toBe(true);
  for (const price of ["", "2", "3", "-1", "00", "1e0", "40"]) {
    expect(mapping.safeParse({ name: "2", price, duration: "3" }).success).toBe(false);
  }
});

it("requires an exact preview in minor units, in source-row order, under a bounded token", () => {
  expect(preview.parse(checked).items[0]?.priceMin).toBe(1250);
  expect(one({ priceMin: 0, durationMin: null })).toBe(true);
  expect(one({ priceMin: 10_000_000_000, durationMin: 1440 })).toBe(true);
  for (const value of [{ priceMin: 12.5 }, { priceMin: -1 }, { durationMin: 0 }, { durationMin: 1441 }, { row: 1 }, { row: 302 }]) {
    expect(one(value)).toBe(false);
  }
  for (const entry of [{ previewToken: "" }, { previewToken: "x".repeat(513) }, { count: 2 },
    { count: 2, items: [row, row] }, { count: 0, items: [] }, { raw: "private" }]) {
    expect(preview.safeParse({ ...checked, ...entry }).success).toBe(false);
  }
});

it("never treats a partial import, stale pending file or missing job as an all-or-nothing success", () => {
  expect(importJob.parse(queued).createdCount).toBe(0);
  expect(importList.safeParse({}).success).toBe(false);
  expect(importList.safeParse({ items: Array(11).fill(queued) }).success).toBe(false);
  expect(importJob.safeParse({ ...queued, pending_file: "private" }).success).toBe(false);
  expect(importJob.safeParse({ ...queued, createdCount: 1 }).success).toBe(false);
  const ready = { ...queued, status: "ready", completedAt: date, createdCount: 2 };
  expect(importJob.parse(ready).createdCount).toBe(2);
  expect(importJob.safeParse({ ...ready, createdCount: 1 }).success).toBe(false);
  expect(importJob.safeParse({ ...ready, errorCode: "duplicate_name" }).success).toBe(false);
});

it("renders a localized reason for each confirmed error, including expiry before worker pickup", () => {
  const terminal = {
    failed: ["duplicate_name", "catalogue_limit", "catalogue_conflict", "currency_changed", "preview_invalid"],
    cancelled: ["cancelled", "access_changed"], expired: ["expired"],
  };
  for (const [status, reasons] of Object.entries(terminal)) {
    for (const errorCode of reasons) expect(importJob.safeParse({ ...queued, status, errorCode }).success).toBe(true);
  }
  for (const reason of [...Object.values(terminal).flat(), ...invalidInput.options, ...conflict.options, "service_preview_expired"]) {
    for (const locale of [ru, ky]) expect(locale.serviceImport.reason).toHaveProperty(reason);
  }
});

it("enforces the per-file XLSX cap before transfer without increasing the shared upload budget", () => {
  expect(serviceFile({ name: "prices.XLSX", size: 1_048_576 })).toEqual({ ok: true, data: "xlsx" });
  expect(serviceFile({ name: "prices.xlsx", size: 1_048_577 })).toEqual({ ok: false, reason: "xlsx_limit" });
  expect(serviceFile({ name: "prices.csv", size: 160_003 })).toEqual({ ok: true, data: "csv" });
  for (const name of ["prices.csv", "prices.xlsm", "prices.xls", "prices.xlsx.zip"]) {
    expect(serviceFile({ name, size: 160_004 }).ok).toBe(false);
  }
  for (const locale of [ru, ky]) expect(locale.serviceImport.reason.xlsx_limit).toContain("1 МиБ");
});

it("accepts only a dedicated ordinal header projection for an XLSX, not worksheet content", () => {
  const result = { columns: [" Price ", "Service", "Price"], count: 3 };
  expect(xlsxColumns.parse(result)).toEqual(["Price", "Service", "Price"]);
  for (const item of [{ count: 2 }, { text: "private" }, { rows: [["private"]] }, { columns: ["A", "B", " "] }]) {
    expect(xlsxColumns.safeParse({ ...result, ...item }).success).toBe(false);
  }
});
