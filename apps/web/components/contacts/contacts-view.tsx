"use client";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CalendarPlus, Merge, Phone, Plus } from "lucide-react";
import {
  Avatar, Button, Checkbox, ConfirmDialog, DataTable, EmptyState, ErrorState, FilterBar, Input, Field, PageHeader, SectionTitle, Sheet, Skeleton, SplitView, Tag, Textarea, Tooltip, buttonClass, cn, toast,
  type ColumnDef, type FilterDef, type SavedView, type Tone,
} from "@all/ui";
import type { CallOutcome, Contact, LeadStatus } from "@all/types";
import { fetchContact } from "@/lib/read";
import { createContact, eraseContact, mergeContacts, updateContact } from "@/lib/actions";
import { densityLabels, matchSearch, useListState } from "@/lib/use-list-state";
import { useHotkey } from "@/lib/use-hotkeys";
import { formatPhone } from "@/lib/format";
import { isComplaintTag } from "@/lib/text-patterns";
import { useFormat } from "@/lib/use-format";
import { CardNav } from "../calls/call-card";
import { OutcomePill } from "../calls/calls-view";
import { CreateLeadSheet } from "../leads/create-lead-sheet";
import { InlineText } from "../leads/lead-card";
import { LeadStatusPill } from "../leads/lead-status";

type Detail = NonNullable<Awaited<ReturnType<typeof fetchContact>>>;
type ContactChannel = NonNullable<Parameters<typeof updateContact>[1]["channels"]>[number];
const CONTACT_METHODS = ["phone", "telegram", "whatsapp", "instagram", "facebook", "widget"] as const satisfies readonly ContactChannel[];
const BRAND = { telegram: "Telegram", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook" } as const;

/** «Телефон, Telegram»: каналы словами, одинаково в списке, карточке и форме */
function useChannelName() {
  const t = useTranslations("contacts");
  return React.useCallback((c: string) => c === "phone" ? t("colPhone") : c === "widget" ? t("channelWidget") : BRAND[c as keyof typeof BRAND] ?? c, [t]);
}

/** VIP — чёрным, как и всё «наше», жалоба — маджентой, остальные метки серые */
const tagTone = (tag: string): Tone => /^vip$/i.test(tag) ? "accent" : isComplaintTag(tag) ? "danger" : "neutral";

export function ContactsView({ contacts: initial, canEdit, canErase, canMerge = true, canBook, open }: { contacts: Contact[]; canEdit: boolean; canErase: boolean; canMerge?: boolean; canBook: boolean; open?: string }) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const te = useTranslations("enums");
  const { formatDateTime, relativeTime } = useFormat();
  const channelName = useChannelName();
  const [contacts, setContacts] = React.useState(initial);
  const [createOpen, setCreateOpen] = React.useState(false);
  React.useEffect(() => setContacts(initial), [initial]);
  useHotkey("c", (e) => { if (canEdit) { e.preventDefault(); setCreateOpen(true); } });

  const views: SavedView[] = [
    { id: "all", label: t("views.all"), filters: {} },
    { id: "vip", label: t("views.vip"), filters: { tag: ["vip"] } },
    { id: "new", label: t("views.new"), filters: { fresh: ["yes"] } },
  ];
  const ls = useListState("contacts", views, { open });
  const tags = Array.from(new Set(contacts.flatMap((c) => c.tags)));
  const tagLabel = React.useCallback((x: string) => te.has(`leadTag.${x}`) ? te(`leadTag.${x}` as "leadTag.vip") : x, [te]);
  const defs: FilterDef[] = [
    { key: "tag", label: t("colTags"), options: tags.map((x) => ({ value: x, label: tagLabel(x) })) },
    { key: "channel", label: t("colChannels"), options: CONTACT_METHODS.map((value) => ({ value, label: channelName(value) })) },
  ];
  const filtered = React.useMemo(() => contacts.filter((c) => {
    const f = ls.filters;
    if (f.tag?.length && !f.tag.some((x) => c.tags.includes(x))) return false;
    if (f.channel?.length && !f.channel.some((x) => c.channels.includes(x))) return false;
    if (f.fresh?.length && Date.now() - new Date(c.createdAt).getTime() > 7 * 86400_000) return false;
    return matchSearch(ls.search, c.name, c.phone, c.organization);
  }).sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt)), [contacts, ls.filters, ls.search]);

  const hasOrg = contacts.some((c) => c.organization);
  const columns = React.useMemo<ColumnDef<Contact, unknown>[]>(() => [
    {
      id: "name", header: t("colName"), size: 280, accessorFn: (c) => c.name ?? "",
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-2">
          {/* Инициалы дают строке точку опоры: список читают сверху вниз, а не по буквам */}
          <Avatar name={row.original.name} className="size-[22px] text-[9px]" />
          <span className={cn("truncate text-sm", row.original.id === ls.openId ? "font-semibold" : "font-medium", !row.original.name && "text-fg-muted")}>{row.original.name || t("unnamed")}</span>
          {row.original.tags.map((x) => <Tag key={x} tone={tagTone(x)} className="h-5 px-2">{tagLabel(x)}</Tag>)}
        </span>
      ),
    },
    { id: "phone", header: t("colPhone"), size: 160, accessorFn: (c) => c.phone, cell: ({ row }) => <span className="font-mono text-xs">{formatPhone(row.original.phone)}</span> },
    // Колонка нужна не всем: у автосервиса или салона компаний среди клиентов может не быть вовсе
    ...(hasOrg ? [{ id: "organization", header: t("colOrganization"), size: 170, accessorFn: (c) => c.organization ?? "", meta: { hideBelow: 900 }, cell: ({ row }) => <span className="text-fg-secondary">{row.original.organization}</span> } satisfies ColumnDef<Contact, unknown>] : []),
    { id: "channels", header: t("colChannels"), size: 190, enableSorting: false, meta: { hideBelow: 820 }, cell: ({ row }) => <span className="text-fg-secondary">{sentence(row.original.channels.map(channelName))}</span> },
    { id: "last", header: t("colLast"), size: 150, accessorFn: (c) => c.lastSeenAt, meta: { hideBelow: 520 }, cell: ({ row }) => <Tooltip content={formatDateTime(row.original.lastSeenAt)}><span suppressHydrationWarning className="text-fg-secondary">{relativeTime(row.original.lastSeenAt)}</span></Tooltip> },
    { id: "count", header: t("colCount"), size: 110, meta: { align: "right", hideBelow: 600 }, accessorFn: (c) => c.interactionsCount },
  ], [t, formatDateTime, relativeTime, channelName, tagLabel, hasOrg, ls.openId]);
  const openIdx = filtered.findIndex((c) => c.id === ls.openId);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={t("title")} meta={filtered.length} action={canEdit && <Button variant="primary" icon={<Plus />} onClick={() => setCreateOpen(true)}>{t("createTitle")}</Button>} />
      <SplitView storageKey="contacts" defaultWidth={38} onClose={() => ls.setOpenId(undefined)}
        list={<>
          <FilterBar defs={defs} values={ls.filters} onChange={ls.changeFilters} search={ls.search} onSearch={ls.setSearch} searchPlaceholder={t("searchPlaceholder")}
            views={ls.views} activeView={ls.view} onView={ls.applyView} onSaveView={ls.saveView}
            labels={{ addFilter: tc("addFilter"), clear: tc("clearFilters"), any: tc("any"), saveView: tc("saveView") }} />
          <DataTable data={filtered} columns={columns} getRowId={(c) => c.id} activeId={ls.openId} onOpen={(c) => ls.setOpenId(c.id)} density={ls.density} onDensity={ls.setDensity} densityLabels={densityLabels(tc)} storageKey="contacts:table"
            columnsLabel={tc("columns")} empty={<EmptyState title={t("empty")} action={canEdit ? <Button size="sm" onClick={() => setCreateOpen(true)}>{t("createTitle")}</Button> : undefined} />} />
        </>}
        detail={ls.openId ? <ContactCard key={ls.openId} id={ls.openId} all={contacts} canEdit={canEdit} canErase={canErase} canMerge={canMerge} canBook={canBook} tagLabel={tagLabel} onClose={() => ls.setOpenId(undefined)}
          onNav={(d) => { const n = filtered[openIdx + d]; if (n) ls.setOpenId(n.id); }}
          onChanged={(c) => setContacts((list) => list.map((x) => (x.id === c.id ? c : x)))}
          onRemoved={(ids) => { setContacts((list) => list.filter((x) => !ids.includes(x.id))); }} /> : undefined}
      />
      {canEdit && <CreateContactSheet open={createOpen} onOpenChange={setCreateOpen} onCreated={(c) => { setContacts((l) => [c, ...l.filter((x) => x.id !== c.id)]); ls.applyView(views[0]!); ls.setSearch(""); ls.setOpenId(c.id); }} />}
    </div>
  );
}

/** «Сайт, телефон»: первое слово с заглавной, дальше строчные, кроме имён сервисов */
const sentence = (names: string[]) => names.map((n, i) => (i && !(Object.values(BRAND) as string[]).includes(n) ? n.toLowerCase() : n)).join(", ");

function ContactCard({ id, all, canEdit, canErase, canMerge, canBook, tagLabel, onClose, onNav, onChanged, onRemoved }: {
  id: string; all: Contact[]; canEdit: boolean; canErase: boolean; canMerge: boolean; canBook: boolean; tagLabel: (tag: string) => string;
  onClose: () => void; onNav: (d: 1 | -1) => void; onChanged: (c: Contact) => void; onRemoved: (ids: string[]) => void;
}) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const tl = useTranslations("leads");
  const te = useTranslations("enums");
  const { formatDateTime, formatDay } = useFormat();
  const channelName = useChannelName();
  const [d, setD] = React.useState<Detail | null | undefined>(undefined);
  const [error, setError] = React.useState(false);
  const [eraseOpen, setEraseOpen] = React.useState(false);
  const [leadOpen, setLeadOpen] = React.useState(false);
  const [tag, setTag] = React.useState("");
  const load = React.useCallback(() => { setError(false); fetchContact(id).then(setD).catch(() => setError(true)); }, [id]);
  React.useEffect(load, [load]);
  const defaults = React.useMemo(() => ({ phone: d?.contact.phone, name: d?.contact.name }), [d?.contact.phone, d?.contact.name]);
  if (error) return <ErrorState title={tc("errorTitle")} retry={load} retryLabel={tc("retry")} />;
  if (d === undefined) return <div className="flex flex-col gap-3 p-5"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-9" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  if (d === null) return <ErrorState title={tc("notFound")} />;
  const c = d.contact;
  // Предложение объединить дубли: совпадение последних 7 цифр телефона или имени
  const dupes = all.filter((x) => x.id !== c.id && ((c.name && x.name === c.name) || (c.phone && x.phone && x.phone.slice(-7) === c.phone.slice(-7))));
  const save = async (p: Parameters<typeof updateContact>[1]) => {
    const r = await updateContact(c.id, p);
    if (!r.ok) { toast.error(r.error); return; }
    setD({ ...d, contact: r.data! }); onChanged(r.data!); toast(tc("saved"));
  };
  // На телефоне кнопки крупнее и лежат под большим пальцем, внизу карточки
  const big = "flex-1 justify-center px-2 max-md:h-[50px] max-md:text-base max-md:[&_svg]:hidden";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3 px-5 pt-3 max-md:px-4">
        <CardNav onNav={onNav} onClose={onClose}><span className="truncate">{t("since", { date: formatDay(c.createdAt) })}</span></CardNav>
        <div className="flex items-center gap-3.5">
          <Avatar name={c.name} className="size-12 text-base" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[22px] font-bold leading-[27px] tracking-[-0.03em]">
              <InlineText value={c.name ?? ""} editable={canEdit} placeholder={t("unnamed")} onSave={(v) => save({ name: v })} className="truncate font-display text-[length:inherit] font-bold leading-[inherit] tracking-[inherit]" />
            </h2>
            <InlineText value={formatPhone(c.phone)} editable={canEdit} onSave={(v) => save({ phone: v })} className="font-mono text-[13px] leading-5 text-fg-muted" />
          </div>
        </div>
      </div>
      {(c.phone || canBook || canEdit) && (
        <div className="flex shrink-0 gap-1.5 border-b border-line px-5 pb-4 pt-3 max-md:order-last max-md:border-b-0 max-md:border-t max-md:px-4 max-md:pb-6">
          {c.phone && <a href={`tel:${c.phone}`} className={buttonClass({ size: "lg", variant: "primary", className: big })}><Phone aria-hidden />{t("call")}</a>}
          {canBook && <Link href={`/app/calendar?contact=${c.id}`} className={buttonClass({ size: "lg", className: big })}><CalendarPlus aria-hidden />{tl("book")}</Link>}
          {canEdit && <Button size="lg" className={big} onClick={() => setLeadOpen(true)}>{t("newLead")}</Button>}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4 max-md:px-4">
        {canMerge && dupes.length > 0 && (
          <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-warning-bg px-3.5 py-2.5 text-[13px] text-warning">
            <Merge className="size-4 shrink-0" aria-hidden /><span className="min-w-0 flex-1 text-pretty">{t("mergeHint")}: {dupes.map((x) => x.name || formatPhone(x.phone)).join(", ")}</span>
            <Button size="sm" onClick={async () => { const r = await mergeContacts(c.id, dupes.map((x) => x.id)); if (r.ok) { toast(t("merged")); onRemoved(dupes.map((x) => x.id)); load(); } else toast.error(r.error); }}>{t("merge")}</Button>
          </div>
        )}
        <section className="flex flex-col gap-3">
          <dl><dt className="text-xs leading-[17px] text-fg-muted">{t("colOrganization")}</dt>
            <dd><InlineText value={c.organization ?? ""} editable={canEdit} onSave={(v) => save({ organization: v })} className="text-sm font-medium" /></dd></dl>
          {canEdit ? <ChannelPicker value={c.channels} onChange={(next) => {
            const channels = next.filter((x): x is ContactChannel => (CONTACT_METHODS as readonly string[]).includes(x));
            if (channels.length) void save({ channels }); else toast.error(t("requiredFields"));
          }} channelName={channelName} />
            : <dl><dt className="text-xs leading-[17px] text-fg-muted">{t("colChannels")}</dt><dd className="text-sm font-medium">{c.channels.map(channelName).join(", ") || "—"}</dd></dl>}
          {(c.tags.length > 0 || canEdit) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {c.tags.map((x) => <Tag key={x} tone={tagTone(x)} onRemove={canEdit ? () => save({ tags: c.tags.filter((y) => y !== x) }) : undefined}>{tagLabel(x)}</Tag>)}
              {canEdit && <form onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { void save({ tags: [...c.tags, tag.trim()] }); setTag(""); } }}>
                <input type="text" value={tag} onChange={(e) => setTag(e.target.value)} placeholder={`+ ${t("addTag")}`} aria-label={t("addTag")}
                  className="h-[22px] w-24 max-md:h-[30px] max-md:w-28 rounded-full border border-dashed border-line-strong bg-transparent px-2.5 text-xs placeholder:text-fg-muted focus:border-solid focus:border-[var(--input-focus)] focus:outline-none" />
              </form>}
            </div>
          )}
          {canEdit ? <Textarea rows={2} defaultValue={c.notes} placeholder={t("notesPh")} aria-label={t("notes")} className="field-sizing-content resize-none" onBlur={(e) => { if (e.target.value !== (c.notes ?? "")) void save({ notes: e.target.value }); }} />
            : c.notes && <p className="whitespace-pre-line text-pretty text-[13px] leading-5">{c.notes}</p>}
        </section>
        <section className="flex flex-col gap-2">
          <SectionTitle>{t("timeline")}</SectionTitle>
          {d.timeline.length === 0 ? <p className="text-[13px] text-fg-muted">{t("timelineEmpty")}</p> : (
            <ol className="flex flex-col gap-2">
              {d.timeline.map((i) => (
                <li key={`${i.kind}_${i.id}`}>
                  <Link href={i.href ?? "#"} className="flex flex-col gap-0.5 rounded-[var(--radius-card)] border border-line px-3.5 py-2.5 text-[13px] transition-colors hover:border-line-strong hover:bg-hover">
                    <span className="flex min-h-[22px] items-center justify-between gap-2 text-xs text-fg-muted">
                      <span className="truncate"><span className="font-semibold text-fg">{formatDateTime(i.at)}</span> · {t(`kinds.${i.kind}`)}</span>
                      {i.kind === "call" && te.has(`callOutcome.${i.subtitle}`) && <OutcomePill outcome={i.subtitle as CallOutcome} calledBack />}
                      {i.kind === "lead" && te.has(`leadStatus.${i.subtitle}`) && <LeadStatusPill status={i.subtitle as LeadStatus} />}
                    </span>
                    <span className="line-clamp-2 text-pretty">{i.title}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        {canErase && (
          <footer className="-mx-5 -mb-4 mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-line px-5 py-2.5 max-md:-mx-4 max-md:px-4">
            <span className="text-[13px] text-fg-muted">{t("eraseHint")}</span>
            <Button size="sm" variant="danger" onClick={() => setEraseOpen(true)}>{t("erase")}</Button>
          </footer>
        )}
      </div>
      <ConfirmDialog open={eraseOpen} onOpenChange={setEraseOpen} danger title={t("eraseTitle")} description={t("eraseDesc")} confirmLabel={tc("delete")} cancelLabel={tc("cancel")}
        onConfirm={async () => { const r = await eraseContact(c.id); if (r.ok) { toast(t("erased")); onRemoved([c.id]); onClose(); } else toast.error(r.error); }} />
      {canEdit && <CreateLeadSheet open={leadOpen} onOpenChange={setLeadOpen} defaults={defaults} />}
    </div>
  );
}

/** Где с клиентом можно связаться */
function ChannelPicker({ value, onChange, disabled, channelName }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean; channelName: (c: string) => string }) {
  const t = useTranslations("contacts");
  return (
    <fieldset disabled={disabled} className="grid grid-cols-3 gap-x-3 gap-y-2">
      <legend className="pb-1.5 text-xs leading-[17px] text-fg-muted">{t("colChannels")}</legend>
      {CONTACT_METHODS.map((x) => (
        <label key={x} className="flex min-w-0 items-center gap-2 text-[13px]">
          <Checkbox checked={value.includes(x)} onChange={(e) => onChange(e.target.checked ? [...value, x] : value.filter((v) => v !== x))} /><span className="truncate">{channelName(x)}</span>
        </label>
      ))}
    </fieldset>
  );
}

function CreateContactSheet({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (c: Contact) => void }) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const channelName = useChannelName();
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [organization, setOrganization] = React.useState("");
  const [channels, setChannels] = React.useState<NonNullable<Parameters<typeof createContact>[0]["channels"]>>(["phone"]);
  const [error, setError] = React.useState<string>();
  const [pending, start] = React.useTransition();
  const busy = React.useRef(false);
  const submit = () => {
    if (busy.current) return;
    if (!name.trim() || !phone.trim() || !channels.length) { setError(t("requiredFields")); return; }
    busy.current = true;
    setError(undefined);
    start(async () => {
      try {
        const r = await createContact({ name, phone, organization, channels });
        if (!r.ok) { setError(r.error); return; }
        if (!r.data) { setError(t("saveFailed")); return; }
        onCreated(r.data); onOpenChange(false); setName(""); setPhone(""); setOrganization(""); setChannels(["phone"]); toast(tc("saved"));
      } catch { setError(t("saveFailed")); }
      finally { busy.current = false; }
    });
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("createTitle")} width={440}
      footer={<><Button onClick={() => onOpenChange(false)} disabled={pending}>{tc("cancel")}</Button><Button variant="primary" loading={pending} onClick={submit}>{tc("create")}</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-col gap-3">
        <Field label={t("colName")} htmlFor="contact-name"><Input id="contact-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoFocus disabled={pending} /></Field>
        <Field label={t("colPhone")} htmlFor="contact-phone"><Input id="contact-phone" type="tel" required maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 555 123 456" disabled={pending} /></Field>
        <Field label={t("organizationOptional")} htmlFor="contact-organization"><Input id="contact-organization" maxLength={160} value={organization} onChange={(e) => setOrganization(e.target.value)} disabled={pending} /></Field>
        <ChannelPicker value={channels} disabled={pending} onChange={(v) => setChannels(v as typeof channels)} channelName={channelName} />
        {error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-bg px-3 py-2 text-[13px] text-danger">{error}</p>}
      </form>
    </Sheet>
  );
}
