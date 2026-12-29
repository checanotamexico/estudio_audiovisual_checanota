export default function EstudioLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-label="Cargando Estudio de Producción, QA y Edición"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-72 rounded-lg bg-slate-800" />
          <div className="h-4 w-96 rounded bg-slate-800/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
          <div className="h-9 w-48 rounded-lg bg-slate-800" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-slate-800 bg-[#101623] p-4"
          />
        ))}
      </div>

      <div className="h-56 rounded-2xl border border-slate-800 bg-[#101623] p-5" />

      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-52 rounded-2xl border border-slate-800 bg-[#101623] p-4"
          />
        ))}
      </div>

      <div className="h-44 rounded-2xl border border-slate-800 bg-[#101623] p-5" />
    </div>
  );
}
