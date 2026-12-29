import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  fetchPanelSnapshot,
  getOperationalDateCST,
} from "@/lib/supabase/panel";
import { PanelDashboard } from "@/components/panel/PanelDashboard";

export const dynamic = "force-dynamic";

export default async function PanelPage() {
  const supabase = await createSupabaseServerClient();
  const operationalDate = getOperationalDateCST();
  const initialSnapshot = await fetchPanelSnapshot(supabase, operationalDate);

  return <PanelDashboard initialSnapshot={initialSnapshot} />;
}
