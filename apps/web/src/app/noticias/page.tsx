import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchNoticiasSnapshot } from "@/lib/supabase/noticias";
import { NoticiasBoard } from "@/components/noticias/NoticiasBoard";
import { createDemoNoticiasSnapshot } from "@/data/demo/noticiasDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

interface NoticiasPageProps {
  searchParams: Promise<{ date?: string }>;
}

export default async function NoticiasPage({ searchParams }: NoticiasPageProps) {
  const params = await searchParams;
  const requestedDate =
    typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getOperationalDateCST();

  const forceDemo = await isDemoSessionActive();

  // Frontend First: la sesión demo, Supabase no disponible o el episodio aún
  // sin noticias activan la bandeja simulada con acciones manuales locales.
  let initialSnapshot;
  let demoMode = forceDemo;

  if (forceDemo) {
    initialSnapshot = createDemoNoticiasSnapshot(requestedDate);
  } else {
    try {
      const supabase = await createSupabaseServerClient();
      initialSnapshot = await fetchNoticiasSnapshot(supabase, requestedDate);
      if (!initialSnapshot.episode || initialSnapshot.items.length === 0) {
        initialSnapshot = createDemoNoticiasSnapshot(requestedDate);
        demoMode = true;
      }
    } catch {
      initialSnapshot = createDemoNoticiasSnapshot(requestedDate);
      demoMode = true;
    }
  }

  return (
    <NoticiasBoard initialSnapshot={initialSnapshot} demoMode={demoMode} />
  );
}
