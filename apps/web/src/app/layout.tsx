import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { StudioShell } from "@/components/layout/StudioShell";
import {
  DEMO_SESSION_COOKIE,
  DEMO_USER,
  isDemoSessionValue,
} from "@/lib/demo-auth";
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

  // Sesión demo (cookie de presentación): perfil ficticio para renderizar el shell.
  const cookieStore = await cookies();
  const demoSession = isDemoSessionValue(
    cookieStore.get(DEMO_SESSION_COOKIE)?.value,
  );
  if (!userProfile && demoSession) {
    userProfile = DEMO_USER;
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
          demoSession={demoSession}
        >
          {children}
        </StudioShell>
      </body>
    </html>
  );
}
