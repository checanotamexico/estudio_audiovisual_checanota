export default function DistribucionLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-label="Cargando módulo de Distribución"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-72 rounded-lg bg-slate-800" />
          <div className="h-4 w-96 rounded bg-slate-800/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
          <div className="h-9 w-56 rounded-xl bg-slate-800" />
        </div>
      </div>

      <div className="h-24 rounded-2xl border border-slate-800 bg-[#101623]" />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-56 rounded-2xl border border-slate-800 bg-[#101623]" />
        <div className="h-56 rounded-2xl border border-slate-800 bg-[#101623]" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-52 rounded-2xl border border-slate-800 bg-[#101623]"
          />
        ))}
      </div>

      <div className="h-44 rounded-2xl border border-slate-800 bg-[#101623]" />
    </div>
  );
}
