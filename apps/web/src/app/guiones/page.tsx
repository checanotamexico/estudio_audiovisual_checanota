import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchGuionesSnapshot } from "@/lib/supabase/guiones";
import { GuionesStudio } from "@/components/guiones/GuionesStudio";
import { createDemoGuionesSnapshot } from "@/data/demo/guionesDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

interface GuionesPageProps {
  searchParams: Promise<{ date?: string; version?: string }>;
}

export default async function GuionesPage({ searchParams }: GuionesPageProps) {
  const params = await searchParams;
  const requestedDate =
    typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getOperationalDateCST();

  const parsedVersion =
    typeof params.version === "string" && /^\d+$/.test(params.version)
      ? Number(params.version)
      : null;

  const forceDemo = await isDemoSessionActive();

  // Frontend First: la sesión demo, Supabase no disponible o un episodio sin
  // guion activan el estudio con datos simulados y edición 100% local.
  let initialSnapshot;
  let demoMode = forceDemo;

  if (forceDemo) {
    initialSnapshot = createDemoGuionesSnapshot(requestedDate);
  } else {
    try {
      const supabase = await createSupabaseServerClient();
      initialSnapshot = await fetchGuionesSnapshot(
        supabase,
        requestedDate,
        parsedVersion,
      );
      if (!initialSnapshot.episode || initialSnapshot.capsules.length === 0) {
        initialSnapshot = createDemoGuionesSnapshot(requestedDate);
        demoMode = true;
      }
    } catch {
      initialSnapshot = createDemoGuionesSnapshot(requestedDate);
      demoMode = true;
    }
  }

  return (
    <GuionesStudio initialSnapshot={initialSnapshot} demoMode={demoMode} />
  );
}
