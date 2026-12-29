export default function PanelLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Cargando panel de control">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-slate-800" />
          <div className="h-4 w-72 rounded bg-slate-800/70" />
        </div>
        <div className="h-9 w-28 rounded-lg bg-slate-800" />
      </div>

      {/* Hero Card Skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-[#101623] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="space-y-3">
            <div className="h-5 w-40 rounded bg-slate-800" />
            <div className="h-6 w-80 rounded bg-slate-800" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="h-16 w-52 rounded-xl bg-slate-900" />
              <div className="h-16 w-52 rounded-xl bg-slate-900" />
            </div>
          </div>
          <div className="h-11 w-48 rounded-xl bg-slate-800" />
        </div>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-900/90" />
          ))}
        </div>
      </div>

      {/* 4 KPI Cards Skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-slate-800 bg-[#101623] p-5"
          >
            <div className="h-3 w-28 rounded bg-slate-800" />
            <div className="mt-4 h-7 w-24 rounded bg-slate-800" />
            <div className="mt-3 h-3 w-40 rounded bg-slate-800/70" />
          </div>
        ))}
      </div>

      {/* Alerts Skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-[#101623] p-5">
        <div className="h-4 w-56 rounded bg-slate-800" />
        <div className="mt-4 h-16 rounded-xl bg-slate-900/90" />
      </div>

      {/* Timeline Skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-[#101623] p-5">
        <div className="h-4 w-48 rounded bg-slate-800" />
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-11 rounded-lg bg-slate-900/90" />
          ))}
        </div>
      </div>
    </div>
  );
}
