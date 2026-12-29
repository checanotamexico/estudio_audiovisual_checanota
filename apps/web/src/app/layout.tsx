import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { StudioShell } from "@/components/layout/StudioShell";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  fetchAuthenticatedProfile,
  fetchPendingApprovalsCount,
  formatOperationalDateLongCST,
  type AdminUserProfile,
} from "@/lib/supabase/panel";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "El Michinoticiero · Estudio de Producción",
  description:
    "Estudio de producción editorial en tiempo real, validación QA y aprobación criptográfica.",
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
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable}`}>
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
