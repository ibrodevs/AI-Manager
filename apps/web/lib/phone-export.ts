import "server-only";
import { z } from "zod";
import type { PhoneRow } from "@/components/communications/phone-types";

export const exportCursor = z.string().max(512).regex(/^[A-Za-z0-9_-]+={0,2}$/);
const page = z.object({
  records: z.array(z.custom<PhoneRow>(row => !!row && typeof row === "object" && "id" in row && typeof row.id === "string")).max(1000),
  maxRecords: z.literal(1000),
  count: z.number().int().min(0).max(1000),
  hasMore: z.boolean(),
  nextCursor: exportCursor.nullable(),
});

/** The continuation belongs to the live view, never to the saved JSON document. */
export function readPhoneExport(value: unknown, previous?: string) {
  const parsed = page.safeParse(value);
  if (!parsed.success) return null;
  const { records, maxRecords, count, hasMore, nextCursor } = parsed.data;
  if (count !== records.length || hasMore !== !!nextCursor || (hasMore && count !== maxRecords)
      || nextCursor === previous) return null;
  return { file: { records, maxRecords }, nextCursor };
}
