"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, ChevronRight, GitCompare, History, Loader2, Upload, HelpCircle, Table2 } from "lucide-react";
import {
  Button, ConfirmDialog, Input, Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger, PageHeader, Pill, Select, Sheet, Tooltip, buttonClass, cn, toast,
} from "@all/ui";
import { BLOCKS, blockProgress, completeness, missingRequired, type BlockDef, type FieldDef, type FieldValues } from "@all/dialog";
import type { Faq, Service, UnansweredQuestion, Weekday } from "@all/types";
import { answerUnanswered, publishQuestionnaire, rollbackQuestionnaire, setField } from "@/lib/actions";
import type { QuestionnaireState } from "@/lib/data/types";
import { priceIn } from "@/lib/text-patterns";
import { useFormat } from "@/lib/use-format";
import { useQuestionnaire } from "@/lib/use-questionnaire";
import { AiPreview } from "./ai-preview";
import { FieldEditor, LevelLegend } from "./field-editor";

type BlockKey = number | "unanswered";

export function KnowledgeView({ q, canEdit, canPublish, initialBlock, unansweredId }: { q: QuestionnaireState; canEdit: boolean; canPublish: boolean; initialBlock?: number; unansweredId?: string }) {
  const t = useTranslations("knowledge");
  const tc = useTranslations("common");
  const { relativeTime } = useFormat();
  const { blockTitle } = useQuestionnaire();
  const router = useRouter();
  const [fields, setFields] = React.useState<FieldValues>(q.fields);
  const [block, setBlock] = React.useState<BlockKey>(unansweredId ? "unanswered" : initialBlock ?? 1);
  const [saving, setSaving] = React.useState<"idle" | "saving" | "saved">("idle");
  const [changed, setChanged] = React.useState(new Set(q.changedSincePublish));
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [rollbackTo, setRollbackTo] = React.useState<number | null>(null);
  const [diffOpen, setDiffOpen] = React.useState(false);
  const [unanswered, setUnanswered] = React.useState(q.unanswered);
  const [focusKey, setFocusKey] = React.useState<string>();
  React.useEffect(() => { setFields(q.fields); setChanged(new Set(q.changedSincePublish)); setUnanswered(q.unanswered); }, [q]);

  const counts = { services: q.services.filter((s) => s.active).length, staff: q.staff.length, faq: q.faq.filter((f) => f.active).length };
  // Индекс полноты обновляется сразу при вводе
  const index = completeness(fields, counts);
  const missing = missingRequired(fields, counts);
  const contradictions = React.useMemo(() => findContradictions(q.services, q.faq), [q.services, q.faq]);
  const visibleBlocks = BLOCKS;

  // Автосохранение черновика на каждом поле (с задержкой 600 мс)
  const timers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const update = (key: string, value: unknown) => {
    setFields((f) => ({ ...f, [key]: value }));
    setChanged((s) => new Set(s).add(key));
    setSaving("saving");
    const prev = timers.current.get(key);
    if (prev) clearTimeout(prev);
    timers.current.set(key, setTimeout(async () => {
      const r = await setField(key, value === "" ? null : value);
      if (!r.ok) { toast.error(r.error); setSaving("idle"); return; }
      setSaving("saved");
    }, 600));
  };

  const goToField = (b: number, key?: string) => { setBlock(b); setFocusKey(key); };
  const current = typeof block === "number" ? BLOCKS.find((b) => b.id === block)! : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Публикация — главное действие раздела, она в верхней полосе; здесь — версии и сравнение */}
      <PageHeader title={t("title")}
        meta={<span className="flex items-center gap-2">{changed.size ? t("changes", { count: changed.size }) : t("noChanges")}
          <span className="flex items-center gap-1 empty:hidden" aria-live="polite">
            {saving === "saving" && <><Loader2 className="size-3 animate-spin" />{tc("saving")}</>}
            {saving === "saved" && <><Check className="size-3" />{tc("saved")}</>}
          </span></span>}
        action={
          <Tooltip content={canPublish ? (missing.length ? t("missingCount", { count: missing.length }) : "") : t("ownerPublishes")}>
            <span><Button variant="primary" icon={<Upload />} disabled={!canPublish} onClick={() => setPublishOpen(true)}>{t("publish")}</Button></span>
          </Tooltip>
        }>
        {q.published && <Pill tone="success">{t("published", { version: q.published.version })}</Pill>}
        <Pill>{t("draft", { version: q.draft.version })}</Pill>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" className="border-line" icon={<GitCompare />} onClick={() => setDiffOpen(true)} disabled={!changed.size}>{t("compare")}</Button>
          <Menu>
            <MenuTrigger disabled={!canPublish} className={buttonClass({ size: "sm", className: "border-line" })}><History aria-hidden />{t("rollback")}</MenuTrigger>
            <MenuContent>
              <MenuLabel>{t("versions")}</MenuLabel>
              {q.versions.map((v) => (
                <MenuItem key={v.version} onSelect={() => v.status !== "published" && setRollbackTo(v.version)}>
                  v{v.version} · {v.publishedAt ? relativeTime(v.publishedAt) : ""} {v.status === "published" ? `· ${t("current")}` : ""}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
      </PageHeader>
      {index < 50 && <div className="flex min-h-9 shrink-0 items-center gap-2 bg-warning-bg px-4 text-[13px] text-warning"><AlertTriangle className="size-4 shrink-0" aria-hidden />{t("aiOnlyLeads")}</div>}
      {!canEdit && <div className="flex min-h-9 shrink-0 items-center gap-2 bg-neutral px-4 text-[13px] text-fg-secondary">{t("noRightsEdit")}</div>}

      <div className="grid min-h-0 flex-1 grid-cols-1 border-t border-line lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_360px]">
        {/* Слева: блоки с прогрессом, индекс, вопросы без ответа */}
        <nav aria-label={t("blocks")} className="flex min-h-0 flex-col border-r border-line max-lg:hidden">
          <div className="px-4 pb-3 pt-3.5">
            <div className="flex items-baseline justify-between"><span className="text-[13px] text-fg-muted">{t("index")}</span><span className="font-display text-[28px] font-bold leading-8 tracking-[-0.04em] text-fg-strong">{index}%</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-active"><div className={cn("h-full rounded-full", index < 50 ? "bg-warning-solid" : "bg-accent")} style={{ width: `${index}%` }} /></div>
          </div>
          <button type="button" onClick={() => setBlock("unanswered")} aria-current={block === "unanswered" ? "true" : undefined} className={cn("mx-2 flex min-h-[34px] items-center gap-2 rounded-[var(--radius-ui)] px-2 text-[13px]", block === "unanswered" ? "bg-selected font-semibold" : "font-medium hover:bg-hover")}>
            <HelpCircle className="size-4 text-fg-muted" aria-hidden /><span className="flex-1 text-left">{t("unanswered")}</span>
            {unanswered.length > 0 && <span className="min-w-[22px] rounded-full bg-warning-bg px-1.5 text-center text-xs font-semibold leading-5 tabular-nums text-warning">{unanswered.length}</span>}
          </button>
          <ol className="min-h-0 flex-1 overflow-y-auto p-2">
            {visibleBlocks.map((b) => {
              const p = blockProgress(b, fields, counts);
              const needs = missing.some((m) => m.block === b.id);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => setBlock(b.id)} aria-current={block === b.id ? "true" : undefined} className={cn("flex h-8 w-full items-center gap-2 rounded-[var(--radius-ui)] px-2 text-[13px]", block === b.id ? "bg-selected font-semibold text-fg" : b.phase1a ? "text-fg-secondary hover:bg-hover" : "text-fg-muted hover:bg-hover")}>
                    <span className="w-4 text-right font-mono text-[11px] font-normal text-fg-muted">{b.id}</span>
                    <span className="flex-1 truncate text-left">{blockTitle(b)}</span>
                    {needs && <span className="size-1.5 rounded-full bg-warning-solid" role="img" aria-label={t("hasMissing")} />}
                    <Ring value={p} />
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Центр: форма блока */}
        <div className="min-h-0 overflow-y-auto">
          <div className="sticky top-0 z-10 flex h-[50px] items-center gap-2 border-b border-line bg-app px-4 lg:hidden">
            <Select value={String(block)} onChange={(e) => setBlock(e.target.value === "unanswered" ? "unanswered" : Number(e.target.value))} className="w-full">
              <option value="unanswered">{t("unanswered")} ({unanswered.length})</option>
              {BLOCKS.map((b) => <option key={b.id} value={b.id}>{b.id}. {blockTitle(b)}</option>)}
            </Select>
          </div>
          {block === "unanswered" ? (
            <UnansweredList items={unanswered} canEdit={canEdit} highlight={unansweredId} onAnswered={(id) => { setUnanswered((l) => l.filter((x) => x.id !== id)); router.refresh(); }} />
          ) : current ? (
            <BlockForm block={current} fields={fields} sources={q.fieldSources} onChange={update} canEdit={canEdit} counts={counts} focusKey={focusKey} q={q}
              contradictions={current.table === "faq" || current.table === "services" ? contradictions : []} />
          ) : null}
        </div>

        {/* Справа: как ответит AI */}
        <aside className="flex min-h-0 flex-col border-l border-line max-xl:hidden">
          <AiPreview onGoToField={(f) => {
            const b = BLOCKS.find((x) => x.fields.some((y) => y.key === f) || x.table === f || x.key === f.split(".")[0]);
            if (b) goToField(b.id, f);
          }} />
        </aside>
      </div>

      <PublishDialog open={publishOpen} onOpenChange={setPublishOpen} version={q.draft.version} missing={missing} onGo={(m) => { setPublishOpen(false); goToField(m.block, m.key); }}
        onPublished={() => { setChanged(new Set()); router.refresh(); }} />
      <ConfirmDialog open={rollbackTo != null} onOpenChange={(v) => !v && setRollbackTo(null)} title={t("rollbackTitle", { version: rollbackTo ?? 0 })} description={t("rollbackDesc", { version: rollbackTo ?? 0 })}
        confirmLabel={t("rollback")} cancelLabel={tc("cancel")}
        onConfirm={async () => { const r = await rollbackQuestionnaire(rollbackTo!); if (r.ok) { toast.success(t("rolledBack", { version: r.data! })); router.refresh(); } else toast.error(r.error); }} />
      <DiffSheet open={diffOpen} onOpenChange={setDiffOpen} keys={[...changed]} fields={fields} publishedVersion={q.published?.version ?? 0} />
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const r = 6, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0 -rotate-90" aria-label={`${Math.round(value * 100)}%`}>
      <circle cx="8" cy="8" r={r} fill="none" stroke="var(--bg-active)" strokeWidth="2" />
      <circle cx="8" cy="8" r={r} fill="none" stroke={value >= 1 ? "var(--success)" : "var(--accent)"} strokeWidth="2" strokeDasharray={c} strokeDashoffset={c * (1 - value)} strokeLinecap="round" />
    </svg>
  );
}

function BlockForm({ block, fields, sources, onChange, canEdit, counts, focusKey, q, contradictions }: {
  block: BlockDef; fields: FieldValues; sources: Record<string, string>; onChange: (k: string, v: unknown) => void; canEdit: boolean;
  counts: { services: number; staff: number; faq: number }; focusKey?: string; q: QuestionnaireState; contradictions: Contradiction[];
}) {
  const t = useTranslations("knowledge");
  const te = useTranslations("enums");
  const { blockTitle } = useQuestionnaire();
  React.useEffect(() => {
    if (!focusKey) return;
    const el = document.getElementById(`f-${focusKey}`);
    el?.scrollIntoView({ block: "center" });
    (el as HTMLElement | null)?.focus?.();
  }, [focusKey, block.id]);

  return (
    <div className="flex flex-col gap-5 px-4 py-4 xl:px-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display text-[22px] font-bold leading-7 tracking-[-0.03em]">{blockTitle(block)}</h2>
        <span className="text-[13px] text-fg-muted">{t("weight", { n: block.weight })}</span>
        {!block.phase1a && <Pill tone="neutral">{t("fullMvp")}</Pill>}
        {!block.table && <LevelLegend className="ml-auto max-sm:ml-0 max-sm:basis-full" />}
      </div>
      {contradictions.length > 0 && (
        <div className="rounded-[var(--radius-card)] bg-warning-bg px-3.5 py-2.5 text-[13px] text-warning">
          <div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-4" aria-hidden />{t("contradictions")}</div>
          {contradictions.map((c) => <p key={c.id}>{t("contradictionPriceAt", { name: c.name, price: c.price })}</p>)}
        </div>
      )}
      {block.table ? (
        <TableBlockSummary table={block.table} count={counts[block.table]} q={q} />
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
          {block.fields.map((f) => (
            <FieldEditor key={f.key} def={f} value={fields[f.key]} source={sources[f.key]} onChange={(v) => onChange(f.key, v)} disabled={!canEdit} levelLabel={te(`level.${f.level}`)} levelFull={te(`levelFull.${f.level}`)} highlight={focusKey === f.key} />
          ))}
        </div>
      )}
    </div>
  );
}

function TableBlockSummary({ table, count, q }: { table: "services" | "staff" | "faq"; count: number; q: QuestionnaireState }) {
  const t = useTranslations("knowledge");
  const tk = useTranslations("kbTables");
  const rows: string[] =
    table === "services" ? q.services.slice(0, 8).map((s) => s.name) :
    table === "staff" ? q.staff.slice(0, 8).map((s) => `${s.name} — ${s.specialties.join(", ")}`) :
    q.faq.slice(0, 8).map((f) => f.question);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-fg-muted">{t("tableBlockHint")}</p>
      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line">
        <div className="flex h-10 items-center justify-between border-b border-line px-4 text-xs text-fg-muted"><span>{tk(table)}</span><span className="tabular-nums">{t("rowsCount", { count })}</span></div>
        <ul>{rows.map((r) => <li key={r} className="flex min-h-9 items-center border-b border-line px-4 text-[13px] last:border-b-0"><span className="truncate">{r}</span></li>)}</ul>
      </div>
      <Link href={`/app/knowledge/${table}`} className={buttonClass({ variant: "primary", className: "w-fit" })}><Table2 aria-hidden />{t("openEditor")}</Link>
    </div>
  );
}

function UnansweredList({ items, canEdit, highlight, onAnswered }: { items: UnansweredQuestion[]; canEdit: boolean; highlight?: string; onAnswered: (id: string) => void }) {
  const t = useTranslations("knowledge");
  return (
    <div className="flex flex-col gap-3 px-4 py-4 xl:px-6">
      <h2 className="font-display text-[22px] font-bold leading-7 tracking-[-0.03em]">{t("unanswered")}</h2>
      <p className="text-[13px] text-fg-muted">{t("unansweredHint")}</p>
      <ul className="rounded-[var(--radius-panel)] border border-line">
        {items.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-fg-muted">{t("allAnswered")}</li>}
        {items.map((u) => <UnansweredRow key={u.id} u={u} canEdit={canEdit} open={u.id === highlight} onAnswered={onAnswered} />)}
      </ul>
    </div>
  );
}

function UnansweredRow({ u, canEdit, open: initialOpen, onAnswered }: { u: UnansweredQuestion; canEdit: boolean; open?: boolean; onAnswered: (id: string) => void }) {
  const t = useTranslations("knowledge");
  const { relativeTime } = useFormat();
  const [open, setOpen] = React.useState(!!initialOpen);
  const [answer, setAnswer] = React.useState("");
  const [pending, start] = React.useTransition();
  return (
    <li className="border-b border-line last:border-b-0">
      <div className="flex min-h-11 items-center gap-3 px-4">
        <span className="w-8 shrink-0 text-xs tabular-nums text-fg-muted">{t("times", { count: u.count })}</span>
        <span className="min-w-0 flex-1 text-sm font-medium">{u.text}</span>
        <span suppressHydrationWarning className="text-xs text-fg-muted max-sm:hidden">{relativeTime(u.lastSeenAt)}</span>
        <Button size="sm" disabled={!canEdit} onClick={() => setOpen((o) => !o)}>{t("answer")}</Button>
      </div>
      {open && (
        <form className="flex gap-2 px-4 pb-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await answerUnanswered(u.id, answer); if (r.ok) { toast.success(t("answered")); onAnswered(u.id); } else toast.error(r.error); }); }}>
          <Input autoFocus value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={t("answerPh")} />
          <Button variant="primary" loading={pending} disabled={answer.trim().length < 2}>{t("answer")}</Button>
        </form>
      )}
    </li>
  );
}

function PublishDialog({ open, onOpenChange, version, missing, onGo, onPublished }: { open: boolean; onOpenChange: (v: boolean) => void; version: number; missing: ReturnType<typeof missingRequired>; onGo: (m: ReturnType<typeof missingRequired>[number]) => void; onPublished: () => void }) {
  const t = useTranslations("knowledge");
  const tc = useTranslations("common");
  const { missingLabel } = useQuestionnaire();
  if (missing.length) {
    // Публикация без обязательных полей невозможна, список недостающих кликабелен
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title={t("missingTitle")} width={440}>
        <ul className="flex flex-col">
          {missing.map((m) => (
            <li key={m.key}><button onClick={() => onGo(m)} className="flex min-h-10 w-full items-center gap-2 border-b border-line text-left text-[13px] hover:bg-hover">
              <span className="w-6 font-mono text-xs text-fg-muted">{m.block}</span><span className="flex-1">{missingLabel(m)}</span><ChevronRight className="size-4 text-fg-faint" />
            </button></li>
          ))}
        </ul>
      </Sheet>
    );
  }
  return (
    <ConfirmDialog open={open} onOpenChange={onOpenChange} title={t("publishTitle", { version })} description={t("publishDesc")} confirmLabel={t("publish")} cancelLabel={tc("cancel")}
      onConfirm={async () => { const r = await publishQuestionnaire(); if (r.ok) { toast.success(t("published_ok", { version: r.data! })); onPublished(); } else toast.error(r.error); }} />
  );
}

function DiffSheet({ open, onOpenChange, keys, fields, publishedVersion }: { open: boolean; onOpenChange: (v: boolean) => void; keys: string[]; fields: FieldValues; publishedVersion: number }) {
  const t = useTranslations("knowledge");
  const texts = useQuestionnaire();
  const label = (k: string) => { const f = BLOCKS.flatMap((b) => b.fields).find((x) => x.key === k); return f ? texts.field(f).label : k; };
  const show = (v: unknown) => (v == null || v === "" ? "—" : typeof v === "string" ? v : JSON.stringify(v));
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("diffTitle", { version: publishedVersion })} width={560}>
      <ul className="flex flex-col gap-3">
        {keys.map((k) => (
          <li key={k} className="rounded-[var(--radius-card)] border border-line px-3.5 py-3">
            <p className="mb-1 text-[13px] font-semibold">{label(k)}</p>
            <p className="whitespace-pre-wrap text-[13px] text-success">+ {show(fields[k])}</p>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Противоречия: цена в FAQ отличается от прайса */
interface Contradiction { id: string; name: string; price: string }
function findContradictions(services: Service[], faq: Faq[]): Contradiction[] {
  const out: Contradiction[] = [];
  for (const f of faq) {
    const price = priceIn(f.shortAnswer);
    if (!price) continue;
    const amount = price.amount * 100;
    const sv = services.find((s) => f.question.toLowerCase().includes(s.name.toLowerCase().split(" ")[0]!.slice(0, 5)));
    if (sv && sv.priceMin != null && amount !== sv.priceMin && amount !== sv.priceMax) out.push({ id: f.id, name: sv.name, price: price.text });
  }
  return out;
}
