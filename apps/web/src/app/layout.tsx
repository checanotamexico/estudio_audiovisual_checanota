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

  try {
    const supabase = await createSupabaseServerClient();
    userProfile = await fetchAuthenticatedProfile(supabase);
    if (userProfile) {
      pendingApprovals = await fetchPendingApprovalsCount(supabase);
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
        >
          {children}
        </StudioShell>
      </body>
    </html>
  );
}
