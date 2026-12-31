import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  fetchPanelSnapshot,
  getOperationalDateCST,
} from "@/lib/supabase/panel";
import { PanelDashboard } from "@/components/panel/PanelDashboard";
import { createDemoPanelSnapshot } from "@/data/demo/panelDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

export default async function PanelPage() {
  const operationalDate = getOperationalDateCST();
  const forceDemo = await isDemoSessionActive();

  // Estrategia Frontend First: la sesión demo (o Supabase vacío/no disponible)
  // muestra el Panel con datos simulados y estado local interactivo.
  let initialSnapshot;
  let demoMode = forceDemo;

  if (forceDemo) {
    initialSnapshot = createDemoPanelSnapshot(operationalDate, "live");
  } else {
    try {
      const supabase = await createSupabaseServerClient();
      initialSnapshot = await fetchPanelSnapshot(supabase, operationalDate);

      if (!initialSnapshot.episode) {
        initialSnapshot = createDemoPanelSnapshot(operationalDate, "live");
        demoMode = true;
      }
    } catch {
      initialSnapshot = createDemoPanelSnapshot(operationalDate, "live");
      demoMode = true;
    }
  }

  return (
    <PanelDashboard initialSnapshot={initialSnapshot} demoMode={demoMode} />
  );
}
