export default function NoticiasLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-label="Cargando bandeja editorial de noticias"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-72 rounded-lg bg-slate-800" />
          <div className="h-4 w-96 rounded bg-slate-800/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
        </div>
      </div>

      {/* Cutoff & Quota Banner Skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-[#101623] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-80 rounded-lg bg-slate-800" />
            <div className="h-3.5 w-96 rounded bg-slate-800/70" />
          </div>
          <div className="flex gap-3">
            <div className="h-14 w-44 rounded-xl bg-slate-900" />
            <div className="h-11 w-48 rounded-xl bg-slate-800" />
          </div>
        </div>
      </div>

      {/* Filters Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#101623] p-3.5">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-8 w-28 rounded-lg bg-slate-800/80" />
          ))}
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-40 rounded-lg bg-slate-800/80" />
          <div className="h-8 w-52 rounded-lg bg-slate-900" />
        </div>
      </div>

      {/* News Cards Skeleton */}
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-800 bg-[#101623] p-5"
          >
            <div className="flex gap-2">
              <div className="h-5 w-24 rounded bg-slate-800" />
              <div className="h-5 w-32 rounded bg-slate-800/80" />
            </div>
            <div className="mt-3 h-5 w-3/4 rounded bg-slate-800" />
            <div className="mt-2 h-4 w-full rounded bg-slate-800/60" />
            <div className="mt-3 h-3.5 w-56 rounded bg-slate-800/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
