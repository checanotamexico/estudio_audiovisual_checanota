import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchArchivosSnapshot } from "@/lib/supabase/archivos";
import { ArchivosExplorer } from "@/components/archivos/ArchivosExplorer";

export const dynamic = "force-dynamic";

export default async function ArchivosPage() {
  const supabase = await createSupabaseServerClient();
  const initialSnapshot = await fetchArchivosSnapshot(supabase);

  return <ArchivosExplorer initialSnapshot={initialSnapshot} />;
}
