export default function PersonajesLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Cargando personajes">
      <div className="flex justify-between">
        <div className="h-7 w-72 rounded-lg bg-slate-800" />
        <div className="h-9 w-36 rounded-xl bg-slate-800" />
      </div>
      <div className="h-14 rounded-2xl border border-slate-800 bg-[#101623]" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-56 rounded-2xl border border-slate-800 bg-[#101623]"
          />
        ))}
      </div>
    </div>
  );
}
