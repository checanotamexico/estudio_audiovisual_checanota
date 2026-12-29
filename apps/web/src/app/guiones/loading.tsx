export default function GuionesLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-label="Cargando escaleta y guiones"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-80 rounded-lg bg-slate-800" />
          <div className="h-4 w-96 rounded bg-slate-800/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
        </div>
      </div>

      {/* Summary Bar Skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-[#101623] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-3">
            <div className="h-10 w-36 rounded-xl bg-slate-900" />
            <div className="h-10 w-52 rounded-xl bg-slate-900" />
            <div className="h-10 w-28 rounded-xl bg-slate-900" />
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-52 rounded-xl bg-slate-800" />
            <div className="h-10 w-44 rounded-xl bg-slate-800" />
          </div>
        </div>
      </div>

      {/* Escaleta + Editor Split Skeleton */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-800 bg-[#101623] p-3.5"
            />
          ))}
        </div>
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#101623] p-5 lg:col-span-8">
          <div className="h-6 w-2/3 rounded bg-slate-800" />
          <div className="h-24 rounded-xl bg-slate-900" />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-16 rounded-lg bg-slate-900" />
            <div className="h-16 rounded-lg bg-slate-900" />
            <div className="h-16 rounded-lg bg-slate-900" />
          </div>
          <div className="h-56 rounded-xl bg-slate-900" />
          <div className="h-24 rounded-xl bg-slate-900" />
        </div>
      </div>
    </div>
  );
}
