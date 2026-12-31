import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchArchivosSnapshot } from "@/lib/supabase/archivos";
import { ArchivosExplorer } from "@/components/archivos/ArchivosExplorer";
import { ArchivosDemo } from "@/components/archivos/ArchivosDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

export default async function ArchivosPage() {
  if (await isDemoSessionActive()) {
    return <ArchivosDemo />;
  }

  let snapshot: Awaited<ReturnType<typeof fetchArchivosSnapshot>> | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    snapshot = await fetchArchivosSnapshot(supabase);
  } catch {
    snapshot = null;
  }

  if (!snapshot) return <ArchivosDemo />;
  return <ArchivosExplorer initialSnapshot={snapshot} />;
}
