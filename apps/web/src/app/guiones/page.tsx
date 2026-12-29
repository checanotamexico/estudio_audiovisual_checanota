import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchGuionesSnapshot } from "@/lib/supabase/guiones";
import { GuionesStudio } from "@/components/guiones/GuionesStudio";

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

  const supabase = await createSupabaseServerClient();
  const initialSnapshot = await fetchGuionesSnapshot(
    supabase,
    requestedDate,
    parsedVersion,
  );

  return <GuionesStudio initialSnapshot={initialSnapshot} />;
}
