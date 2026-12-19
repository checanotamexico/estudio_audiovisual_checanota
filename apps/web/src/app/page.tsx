const stats = [
  { label: "Episodio de hoy", value: "Pendiente" },
  { label: "Estado del flujo", value: "Sin iniciar" },
  { label: "QA", value: "No ejecutado" },
  { label: "Aprobación", value: "Pendiente" },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-orange-400">
            Estudio audiovisual automatizado
          </p>
          <h1 className="text-4xl font-bold tracking-tight">
            El Michinoticiero
          </h1>
          <p className="mt-3 max-w-2xl text-slate-400">
            Panel de control del noticiero diario. Ningún episodio se
            distribuirá sin QA aprobado y firma humana.
          </p>
        </header>

        <section
          aria-label="Estado del episodio"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {stats.map((stat) => (
            <article
              key={stat.label}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-xl"
            >
              <p className="text-sm text-slate-400">{stat.label}</p>
              <p className="mt-3 text-xl font-semibold text-white">
                {stat.value}
              </p>
            </article>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-xl font-semibold">Flujo operativo</h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-5">
            {["Investigar", "Guionizar", "Renderizar", "Validar", "Aprobar"].map(
              (step, index) => (
                <li
                  key={step}
                  className="rounded-xl border border-slate-700 px-4 py-3"
                >
                  <span className="text-sm text-orange-400">
                    0{index + 1}
                  </span>
                  <p className="mt-1 font-medium">{step}</p>
                </li>
              ),
            )}
          </ol>
        </section>

        <footer className="mt-8 text-sm text-slate-500">
          MVP v1.0 · Producción en 720p · Publicación protegida por firma
        </footer>
      </div>
    </main>
  );
}
