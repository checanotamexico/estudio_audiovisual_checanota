"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  Clapperboard,
  FileText,
  FolderArchive,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Radio,
  Send,
  Settings,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  fetchPendingApprovalsCount,
  formatClockCST,
  formatOperationalDateLongCST,
  type AdminUserProfile,
} from "@/lib/supabase/panel";

type RealtimeStatus = "connecting" | "connected" | "disconnected";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  badgeKey?: "approvals";
}

const OPERATION_NAV: NavItem[] = [
  { label: "Panel", href: "/", icon: LayoutDashboard },
  { label: "Noticias", href: "/noticias", icon: Newspaper },
  { label: "Guiones", href: "/guiones", icon: FileText },
  { label: "Estudio", href: "/estudio", icon: Clapperboard },
];

const CONTROL_NAV: NavItem[] = [
  {
    label: "Aprobación",
    href: "/aprobacion",
    icon: CheckSquare,
    badgeKey: "approvals",
  },
  { label: "Distribución", href: "/distribucion", icon: Send },
  { label: "Personajes", href: "/personajes", icon: Users },
  { label: "Archivos", href: "/archivos", icon: FolderArchive },
  { label: "Configuración", href: "/configuracion", icon: Settings },
];

interface StudioShellProps {
  children: React.ReactNode;
  initialUser: AdminUserProfile | null;
  initialPendingApprovals: number;
  initialDateLabel: string;
}

export function StudioShell({
  children,
  initialUser,
  initialPendingApprovals,
  initialDateLabel,
}: StudioShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = pathname?.startsWith("/login") ?? false;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<number>(
    initialPendingApprovals,
  );
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("connecting");
  const [signingOut, setSigningOut] = useState(false);
  const [dateLabel, setDateLabel] = useState(initialDateLabel);
  const [clockLabel, setClockLabel] = useState<string>("");

  const supabase = useMemo(() => {
    if (isAuthPage || !initialUser) return null;
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, [isAuthPage, initialUser]);

  // Live CST operational clock
  useEffect(() => {
    if (isAuthPage) return;
    const syncClock = () => {
      const now = new Date();
      setDateLabel(formatOperationalDateLongCST(now));
      setClockLabel(formatClockCST(now));
    };
    syncClock();
    const timer = setInterval(syncClock, 1000);
    return () => clearInterval(timer);
  }, [isAuthPage]);

  // Supabase Realtime subscription for connection health & pending approvals badge
  useEffect(() => {
    if (!supabase || isAuthPage || !initialUser) return;
    let active = true;

    const refreshBadge = async () => {
      const nextCount = await fetchPendingApprovalsCount(supabase);
      if (active) setPendingApprovals(nextCount);
    };

    const channel = supabase
      .channel("studio-shell-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episodes" },
        () => {
          void refreshBadge();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "publication_signatures" },
        () => {
          void refreshBadge();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episode_approvals" },
        () => {
          void refreshBadge();
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
        } else if (
          status === "CLOSED" ||
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT"
        ) {
          setRealtimeStatus("disconnected");
        } else {
          setRealtimeStatus("connecting");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, isAuthPage, initialUser]);

  if (isAuthPage || !initialUser) {
    return <>{children}</>;
  }

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const client = supabase ?? createSupabaseBrowserClient();
      await client.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  const renderNavGroup = (title: string, items: NavItem[]) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
        {title}
      </div>
      {items.map((item) => {
        const Icon = item.icon;
        const active = isRouteActive(item.href);
        const showBadge =
          item.badgeKey === "approvals" && pendingApprovals > 0;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              active
                ? "border-amber-500/35 bg-amber-500/12 text-amber-300 shadow-[inset_0_1px_0_rgba(245,158,11,0.15)]"
                : "border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-800/50 hover:text-slate-100"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? "text-amber-400"
                    : "text-slate-500 group-hover:text-slate-300"
                }`}
              />
              <span>{item.label}</span>
            </span>
            {showBadge && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  active
                    ? "bg-amber-400 text-slate-950"
                    : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                }`}
                aria-label={`${pendingApprovals} pendientes de aprobación`}
              >
                {pendingApprovals}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  const realtimeIndicator =
    realtimeStatus === "connected"
      ? {
          label: "Realtime activo",
          dot: "bg-emerald-400",
          pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
          Icon: Wifi,
        }
      : realtimeStatus === "connecting"
        ? {
            label: "Conectando Realtime",
            dot: "bg-amber-400 animate-pulse",
            pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
            Icon: Wifi,
          }
        : {
            label: "Realtime desconectado",
            dot: "bg-rose-400",
            pill: "border-rose-500/30 bg-rose-500/10 text-rose-300",
            Icon: WifiOff,
          };

  const RealtimeIcon = realtimeIndicator.Icon;

  return (
    <div className="min-h-screen bg-[#090d14] text-slate-100">
      {/* Fixed Left Sidebar (Desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-800/90 bg-[#0d121c] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800/90 px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20">
              <Radio className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <div className="text-xs font-extrabold tracking-[0.12em] text-slate-100">
                EL MICHINOTICIERO
              </div>
              <div className="text-[11px] font-medium text-slate-400">
                Estudio de Producción
              </div>
            </div>
          </Link>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {renderNavGroup("Operación", OPERATION_NAV)}
          <div className="border-t border-slate-800/80 pt-3">
            {renderNavGroup("Control", CONTROL_NAV)}
          </div>
        </nav>

        <div className="border-t border-slate-800/90 p-3">
          <div className="rounded-lg border border-slate-800 bg-[#0a0f18] px-3 py-2 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-300">Ciclo diario</span>
              <span className="font-mono text-amber-300">03:00–08:00</span>
            </div>
            <p className="mt-0.5 text-[10px] text-slate-500">
              Zona horaria operativa: CST (México)
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-slate-800 bg-[#0d121c] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
                  <Radio className="h-4 w-4" />
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold tracking-[0.12em] text-slate-100">
                    EL MICHINOTICIERO
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Estudio de Producción
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              {renderNavGroup("Operación", OPERATION_NAV)}
              <div className="border-t border-slate-800/80 pt-3">
                {renderNavGroup("Control", CONTROL_NAV)}
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area offset by fixed sidebar */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0c111b]/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-200">{dateLabel}</span>
              <span className="hidden text-slate-600 sm:inline">·</span>
              <span className="font-mono text-amber-300">
                {clockLabel ? `${clockLabel} CST` : "CST"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Realtime Status Pill */}
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${realtimeIndicator.pill}`}
              title="Estado de suscripción en tiempo real con Supabase"
            >
              <span className={`h-2 w-2 rounded-full ${realtimeIndicator.dot}`} />
              <RealtimeIcon className="hidden h-3 w-3 sm:inline-block" />
              <span className="hidden sm:inline">{realtimeIndicator.label}</span>
            </div>

            {/* Authenticated Admin Profile */}
            <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#111827] py-1 pl-2 pr-1.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/20 font-mono text-xs font-bold text-amber-300 ring-1 ring-amber-500/35">
                {initialUser.initials}
              </div>
              <div className="hidden max-w-[160px] leading-tight md:block">
                <div className="truncate text-xs font-semibold text-slate-100">
                  {initialUser.fullName}
                </div>
                <div className="truncate text-[10px] capitalize text-slate-400">
                  {initialUser.role === "admin"
                    ? "Administrador"
                    : initialUser.role === "editor"
                      ? "Editor"
                      : "Consulta"}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {signingOut ? "Saliendo..." : "Salir"}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
