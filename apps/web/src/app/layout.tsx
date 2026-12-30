import type { Metadata } from "next";
import "./globals.css";
import { StudioShell } from "@/components/layout/StudioShell";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  fetchAuthenticatedProfile,
  fetchPendingApprovalsCount,
  formatOperationalDateLongCST,
  type AdminUserProfile,
} from "@/lib/supabase/panel";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  fetchOperationalSchedule,
  type OperationalScheduleConfig,
} from "@/lib/supabase/schedule";

export const metadata: Metadata = {
  title: "MICHINOTICIERO by Checa Nota México · Estudio de Producción",
  description:
    "Periodismo serio, personalidad felina. Estudio de producción editorial homologado con Brand Book 2.2 Master Edition, validación QA y aprobación humana obligatoria.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let userProfile: AdminUserProfile | null = null;
  let pendingApprovals = 0;
  let initialSchedule: OperationalScheduleConfig = {
    ...DEFAULT_OPERATIONAL_SCHEDULE,
  };

  try {
    const supabase = await createSupabaseServerClient();
    userProfile = await fetchAuthenticatedProfile(supabase);
    if (userProfile) {
      const [approvalsCount, loadedSchedule] = await Promise.all([
        fetchPendingApprovalsCount(supabase),
        fetchOperationalSchedule(supabase),
      ]);
      pendingApprovals = approvalsCount;
      initialSchedule = loadedSchedule;
    }
  } catch {
    // Allow unauthenticated /login or build-time checks to render cleanly
  }

  const initialDateLabel = formatOperationalDateLongCST();

  return (
    <html lang="es">
      <body>
        <StudioShell
          initialUser={userProfile}
          initialPendingApprovals={pendingApprovals}
          initialDateLabel={initialDateLabel}
          initialSchedule={initialSchedule}
        >
          {children}
        </StudioShell>
      </body>
    </html>
  );
}
