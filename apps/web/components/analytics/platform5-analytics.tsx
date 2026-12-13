import Link from "next/link";
import { BackgroundReports } from "./background-reports";
import { Button, PageHeader } from "@all/ui";
import { analyticsSearch, type AnalyticsReport, type AnalyticsSection, type AnalyticsDaily } from "@/lib/platform5-analytics";

const group = "min-w-0 rounded-xl border border-line p-3 md:p-4";
const input = "w-full min-w-0 rounded-[8px] border border-line bg-bg px-2 py-1.5 text-fg";
const kinds = [
  {key:"calls",name:"Звонки",stroke:"#527cd2"}, {key:"leads",name:"Заявки",stroke:"#29885d"}, {key:"chats",name:"Чаты",stroke:"#885abd"},
] as const;

function Trend({ days }: { days: AnalyticsDaily[] }) {
  const peak=Math.max(1,...days.flatMap(d=>kinds.map(k=>d[k.key])));
  const width=600,height=140;
  const drawing=(key:"calls"|"leads"|"chats")=>days.map((d,i)=>
    `${12+(width-24)*(days.length===1 ? 0.5 : i/(days.length-1))},${height-12-(height-24)*d[key]/peak}`).join(" ");
  return <section className={group}>
    <h2 className="mb-2 font-display text-lg">Динамика обращений</h2>
    <div className="flex flex-wrap gap-3 text-xs text-fg-muted">{kinds.map(x=><span key={x.key} className="flex items-center gap-1.5"><span className="inline-block size-2 rounded-full" style={{backgroundColor:x.stroke}}/>{x.name}</span>)}</div>
    <svg className="mt-2 block h-36 w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="График числа звонков, заявок и чатов по дням">
      <path d={`M 10 ${height-10} L ${width-10} ${height-10}`} stroke="currentColor" className="text-fg-muted" />
      {kinds.map(x=>days.length===1?
        <circle key={x.key} cx={width/2} cy={height-12-(height-24)*days[0]![x.key]/peak} r={4} fill={x.stroke}/>:
        <polyline key={x.key} points={drawing(x.key)} stroke={x.stroke} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke"/>)}
    </svg>
    <div className="flex justify-between gap-2 text-xs text-fg-muted"><time>{days[0]?.day}</time><time>{days.at(-1)?.day}</time></div>
  </section>;
}

function Metrics({ section }: { section: AnalyticsSection }) {
  const collapsed=section.key==="daily"||section.key==="hours"||section.key.startsWith("employee:");
  const table=section.rows.length?<div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm" aria-label={section.label}>
      <thead><tr className="text-xs text-fg-muted"><th scope="col" className="p-2 text-left">Показатель</th><th scope="col" className="p-2 text-left">Значение</th><th scope="col" className="p-2 text-left">Ед.</th></tr></thead>
      <tbody>{section.rows.map(row=><tr key={row.key} className="border-t border-line">
        <th scope="row" className="p-2 text-left font-medium"><span>{row.label}</span>{row.detail&&(row.value!==null||row.detail!==row.empty)&&<span className="mt-0.5 block text-xs font-normal text-fg-muted">{row.detail}</span>}</th>
        <td className="p-2 tabular-nums">{row.value===null?<span className="text-xs text-fg-muted" title={row.detail||undefined}>{row.empty}</span>:row.value}</td>
        <td className="p-2 text-xs text-fg-muted">{row.value===null?"":row.unit}</td>
      </tr>)}</tbody>
    </table>
  </div>:<p className="text-sm text-fg-muted">Нет записанных событий в выбранном периоде.</p>;
  if (collapsed) return <details className={group}><summary className="cursor-pointer font-display text-lg">{section.label}</summary>{table}</details>;
  return <section className={group}><h2 className="mb-2 font-display text-lg">{section.label}</h2>{table}</section>;
}

export function Platform5Analytics({ report, scope }: { report: AnalyticsReport; scope: string }) {
  const {filters}=report;
  const download=(fileType:"csv"|"xlsx")=>{
    const q=analyticsSearch(filters);q.set("fileType",fileType);
    return `/api/analytics-export?${q}`;
  };
  return <div className="flex min-h-0 flex-1 flex-col">
    <PageHeader title="Аналитика" />
    <div className="min-h-0 flex-1 overflow-auto px-3 py-3 md:px-6">
      <div className="mx-auto max-w-6xl space-y-3">
        <form action="/app/analytics" method="get" className={group} aria-label="Фильтры отчёта">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid min-w-0 gap-1 text-xs">Дата с<input className={input} type="date" name="from" defaultValue={filters.from} required /></label>
            <label className="grid min-w-0 gap-1 text-xs">Дата по<input className={input} type="date" name="to" defaultValue={filters.to} required /></label>
            <label className="grid min-w-0 gap-1 text-xs">Филиал<select className={input} name="branch" defaultValue={filters.branch??""}><option value="">Все филиалы</option>{report.branches.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label className="grid min-w-0 gap-1 text-xs">Сотрудник<select className={input} name="employee" defaultValue={filters.employee??""}><option value="">Все сотрудники</option>{report.employees.map(x=><option key={x.id} value={x.id}>{x.name}{x.active===false?" (доступ отозван)":""}</option>)}</select></label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary">Применить фильтры</Button>
            <Link href="/app/analytics" className="text-sm underline">Сбросить</Link>
            <span className="text-xs text-fg-muted">Часовой пояс: {report.timezone}</span>
          </div>
        </form>
        <div className="flex flex-wrap gap-3 text-sm" aria-label="Экспорт отчёта">
          <a href={download("csv")} className="underline" download>Скачать CSV</a>
          <a href={download("xlsx")} className="underline" download>Скачать XLSX</a>
        </div>
        <BackgroundReports key={scope + ":" + analyticsSearch(filters)} filters={filters} scope={scope} zone={report.timezone} />
        <Trend days={report.trend} />
        <div className="grid min-w-0 gap-3 lg:grid-cols-2">{report.sections.map(section=><Metrics key={section.key} section={section}/>)}</div>
        <section aria-label="Как рассчитан отчёт" className={group}><h2 className="font-display text-lg">Как рассчитан отчёт</h2>
          <ul className="list-inside list-disc space-y-1 text-xs text-fg-muted">{report.grains.map(text=><li key={text}>{text}</li>)}</ul>
        </section>
      </div>
    </div>
  </div>;
}
