import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchNoticiasSnapshot } from "@/lib/supabase/noticias";
import { NoticiasBoard } from "@/components/noticias/NoticiasBoard";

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

  const supabase = await createSupabaseServerClient();
  const initialSnapshot = await fetchNoticiasSnapshot(supabase, requestedDate);

  return <NoticiasBoard initialSnapshot={initialSnapshot} />;
}
