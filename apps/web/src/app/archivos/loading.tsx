export default function ArchivosLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Cargando archivos">
      <div className="flex justify-between">
        <div className="h-7 w-72 rounded-lg bg-slate-800" />
        <div className="h-9 w-28 rounded-lg bg-slate-800" />
      </div>
      <div className="h-28 rounded-2xl border border-slate-800 bg-[#101623]" />
      <div className="h-80 rounded-2xl border border-slate-800 bg-[#101623]" />
    </div>
  );
}
