export default function AprobacionLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-label="Cargando Centro de Aprobación"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-80 rounded-lg bg-slate-800" />
          <div className="h-4 w-96 rounded bg-slate-800/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800" />
          <div className="h-9 w-28 rounded-lg bg-slate-800" />
        </div>
      </div>

      <div className="h-24 rounded-2xl border border-slate-800 bg-[#101623] p-5" />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="aspect-video rounded-2xl border border-slate-800 bg-[#101623]" />
          <div className="h-64 rounded-2xl border border-slate-800 bg-[#101623]" />
        </div>
        <div className="space-y-4 lg:col-span-4">
          <div className="h-72 rounded-2xl border border-slate-800 bg-[#101623]" />
          <div className="h-64 rounded-2xl border border-slate-800 bg-[#101623]" />
        </div>
      </div>

      <div className="h-44 rounded-2xl border border-slate-800 bg-[#101623]" />
    </div>
  );
}
