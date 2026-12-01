import { Skeleton } from "@all/ui";

export default function CabinetLoading() {
  return (
    <div role="status" aria-label="Загрузка раздела" className="flex min-h-0 flex-1 flex-col" aria-busy="true">
      <div className="flex h-12 shrink-0 items-center border-b border-line px-4">
        <Skeleton className="h-5 w-36" />
      </div>
      <div className="flex flex-1 flex-col gap-3 overflow-hidden p-3">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr]">
          <Skeleton className="min-h-56" />
          <Skeleton className="min-h-56" />
        </div>
      </div>
    </div>
  );
}
