"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  Clapperboard,
  DollarSign,
  FileText,
  FolderArchive,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Send,
  Settings,
  Sparkles,
  Sun,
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
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  SCHEDULE_UPDATED_EVENT,
  fetchOperationalSchedule,
  formatTime12hCST,
  type OperationalScheduleConfig,
} from "@/lib/supabase/schedule";
import { BrandMark } from "@/components/brand/BrandMark";
import { AiTransparencyNotice } from "@/components/brand/AiTransparencyNotice";
import {
  BRAND_VERSION,
  GOVERNANCE_DECISIONS,
  type EditorialMode,
} from "@/lib/brand/tokens";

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
  { label: "Costos", href: "/costs", icon: DollarSign },
  { label: "Configuración", href: "/configuracion", icon: Settings },
];

interface StudioShellProps {
  children: React.ReactNode;
  initialUser: AdminUserProfile | null;
  initialPendingApprovals: number;
  initialDateLabel: string;
  initialSchedule?: OperationalScheduleConfig;
  demoSession?: boolean;
}

export function StudioShell({
  children,
  initialUser,
  initialPendingApprovals,
  initialDateLabel,
  initialSchedule,
  demoSession = false,
}: StudioShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = pathname?.startsWith("/login") ?? false;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editorialMode, setEditorialMode] = useState<EditorialMode>("estandar");
  const [pendingApprovals, setPendingApprovals] = useState<number>(
    initialPendingApprovals,
  );
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("connecting");
  const [signingOut, setSigningOut] = useState(false);
  const [dateLabel, setDateLabel] = useState(initialDateLabel);
  const [clockLabel, setClockLabel] = useState<string>("");
  const [schedule, setSchedule] = useState<OperationalScheduleConfig>(
    initialSchedule ?? DEFAULT_OPERATIONAL_SCHEDULE,
  );

  const isSober = editorialMode === "sobrio";

  const supabase = useMemo(() => {
    if (isAuthPage || !initialUser) return null;
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, [isAuthPage, initialUser]);

  // Sync editorial mode attribute for CSS tokens
  useEffect(() => {
    document.documentElement.dataset.editorialMode = editorialMode;
  }, [editorialMode]);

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
    if (!supabase || isAuthPage || !initialUser || demoSession) return;
    let active = true;

    const refreshBadge = async () => {
      const nextCount = await fetchPendingApprovalsCount(supabase);
      if (active) setPendingApprovals(nextCount);
    };

    const refreshSchedule = async () => {
      const nextSchedule = await fetchOperationalSchedule(supabase);
      if (active) setSchedule(nextSchedule);
    };

    const onLocalScheduleUpdated = (event: Event) => {
      const custom = event as CustomEvent<OperationalScheduleConfig>;
      if (custom.detail) {
        setSchedule(custom.detail);
      } else {
        void refreshSchedule();
      }
    };
    window.addEventListener(SCHEDULE_UPDATED_EVENT, onLocalScheduleUpdated);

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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "operational_schedule" },
        () => {
          void refreshSchedule();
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
      window.removeEventListener(
        SCHEDULE_UPDATED_EVENT,
        onLocalScheduleUpdated,
      );
      void supabase.removeChannel(channel);
    };
  }, [supabase, isAuthPage, initialUser, demoSession]);

  if (isAuthPage || !initialUser) {
    return <>{children}</>;
  }

  const handleSignOut = async () => {
    if (signingOut) return;
    // La sesión demo se limpia con su ruta dedicada (cookie).
    if (demoSession) {
      setSigningOut(true);
      // Navegación completa intencional: la ruta del servidor limpia la cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/api/demo/exit";
      return;
    }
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
      <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F7F4EE]/55">
        {title}
      </div>
      {items.map((item) => {
        const Icon = item.icon;
        const active = isRouteActive(item.href);
        const showBadge =
          item.badgeKey === "approvals" && pendingApprovals > 0;

        const activeClasses = isSober
          ? "border-[#F7F4EE]/25 bg-[#2D3748] text-[#F7F4EE]"
          : "border-[#FF6B2B] bg-[#FF6B2B] text-[#132238] font-bold";

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              active
                ? activeClasses
                : "border-transparent text-[#F7F4EE]/80 hover:border-[#F7F4EE]/15 hover:bg-[#F7F4EE]/10 hover:text-[#F7F4EE]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? isSober
                      ? "text-[#F7F4EE]"
                      : "text-[#132238]"
                    : "text-[#F7F4EE]/60 group-hover:text-[#F7F4EE]"
                }`}
              />
              <span>{item.label}</span>
            </span>
            {showBadge && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  active
                    ? isSober
                      ? "bg-[#F7F4EE] text-[#132238]"
                      : "bg-[#132238] text-[#F7F4EE]"
                    : isSober
                      ? "bg-[#2D3748] text-[#F7F4EE] ring-1 ring-[#F7F4EE]/30"
                      : "bg-[#FF6B2B] text-[#132238]"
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
          dot: "bg-[#157A52]",
          pill: "border-[#1E9E6A]/35 bg-[#1E9E6A]/12 text-[#157A52]",
          Icon: Wifi,
        }
      : realtimeStatus === "connecting"
        ? {
            label: "Conectando Realtime",
            dot: isSober
              ? "bg-[#2D3748] animate-pulse"
              : "bg-[#C2410C] animate-pulse",
            pill: isSober
              ? "border-[#2D3748]/30 bg-[#2D3748]/10 text-[#2D3748]"
              : "border-[#C2410C]/30 bg-[#FF6B2B]/12 text-[#C2410C]",
            Icon: Wifi,
          }
        : {
            label: "Realtime desconectado",
            dot: "bg-[#2D3748]",
            pill: "border-[#2D3748]/40 bg-[#2D3748]/15 text-[#132238]",
            Icon: WifiOff,
          };

  const RealtimeIcon = realtimeIndicator.Icon;

  return (
    <div
      data-editorial-mode={editorialMode}
      className="min-h-screen bg-[#F7F4EE] text-[#2D3748]"
    >
      {/* Fixed Left Sidebar (Desktop) · Azul Noche #132238 */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-68 flex-col border-r border-[#132238]/20 bg-[#132238] text-[#F7F4EE] lg:flex">
        <div className="flex min-h-20 items-center border-b border-[#F7F4EE]/12 px-4 py-3">
          <Link href="/" className="w-full">
            <BrandMark
              variant="isotipo"
              surface="negativo"
              width={40}
              subtitle="Estudio de Producción"
              editorialMode={editorialMode}
            />
          </Link>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {renderNavGroup("Operación", OPERATION_NAV)}
          <div className="border-t border-[#F7F4EE]/12 pt-3">
            {renderNavGroup("Control", CONTROL_NAV)}
          </div>
        </nav>

        <div className="space-y-2 border-t border-[#F7F4EE]/12 p-3">
          <div className="rounded-lg border border-[#F7F4EE]/15 bg-[#0e1a2b] px-3 py-2 text-[11px] text-[#F7F4EE]/80">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#F7F4EE]">Ciclo diario</span>
              <span
                className={`font-mono font-bold ${
                  isSober ? "text-[#F7F4EE]" : "text-[#FF6B2B]"
                }`}
              >
                {schedule.researchTime}–{schedule.publishTime}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-[#F7F4EE]/65">
              Objetivo {formatTime12hCST(schedule.publishTime)} CST · D01
              Aprobación humana obligatoria
            </p>
          </div>
          <div className="flex items-center justify-between px-1 font-mono text-[10px] text-[#F7F4EE]/60">
            <span>Brand Book {BRAND_VERSION}</span>
            <span>D07: {GOVERNANCE_DECISIONS.D07.status}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#132238]/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 flex-col border-r border-[#F7F4EE]/15 bg-[#132238] text-[#F7F4EE] shadow-2xl">
            <div className="flex min-h-20 items-center justify-between border-b border-[#F7F4EE]/12 px-4 py-3">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-0 flex-1"
              >
                <BrandMark
                  variant="isotipo"
                  surface="negativo"
                  width={38}
                  subtitle="Estudio de Producción"
                  editorialMode={editorialMode}
                />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-md p-1.5 text-[#F7F4EE]/75 hover:bg-[#F7F4EE]/10 hover:text-[#F7F4EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              {renderNavGroup("Operación", OPERATION_NAV)}
              <div className="border-t border-[#F7F4EE]/12 pt-3">
                {renderNavGroup("Control", CONTROL_NAV)}
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area offset by fixed sidebar · Crema Papel #F7F4EE */}
      <div className="flex min-h-screen flex-col lg:pl-68">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#132238]/12 bg-[#F7F4EE]/95 px-4 py-2 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="rounded-lg border border-[#132238]/20 bg-[#132238] p-2 text-[#F7F4EE] hover:bg-[#2D3748] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#132238]">{dateLabel}</span>
              <span className="hidden text-[#2D3748]/40 sm:inline">·</span>
              <span
                className={`font-mono font-bold ${
                  isSober ? "text-[#2D3748]" : "text-[#C2410C]"
                }`}
              >
                {clockLabel ? `${clockLabel} CST` : "CST"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Selector Modo Estándar / Modo Sobrio (Brand Book 2.2 pp. 11-12) */}
            <button
              type="button"
              onClick={() =>
                setEditorialMode((prev) =>
                  prev === "estandar" ? "sobrio" : "estandar",
                )
              }
              aria-pressed={isSober}
              data-testid="editorial-mode-toggle"
              title="Alternar entre modo editorial estándar y modo sobrio para tragedias o alertas graves"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                isSober
                  ? "border-[#2D3748] bg-[#2D3748] text-[#F7F4EE]"
                  : "border-[#132238]/20 bg-white text-[#132238] hover:border-[#FF6B2B]"
              }`}
            >
              {isSober ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[#C2410C]" />
              )}
              <span>{isSober ? "Modo sobrio" : "Modo estándar"}</span>
            </button>

            {/* Realtime Status Pill (o indicador de Modo Demo) */}
            {demoSession ? (
              <div
                className="inline-flex items-center gap-2 rounded-full border border-[#FF6B2B]/45 bg-[#FF6B2B]/12 px-2.5 py-1 text-[11px] font-bold text-[#C2410C]"
                title="Sesión de demostración: toda la operación usa datos locales en este navegador"
              >
                <span className="h-2 w-2 rounded-full bg-[#FF6B2B]" />
                <Sparkles className="hidden h-3 w-3 sm:inline-block" />
                <span>Demo · datos locales</span>
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${realtimeIndicator.pill}`}
                title="Estado de suscripción en tiempo real con Supabase"
              >
                <span className={`h-2 w-2 rounded-full ${realtimeIndicator.dot}`} />
                <RealtimeIcon className="hidden h-3 w-3 sm:inline-block" />
                <span className="hidden sm:inline">{realtimeIndicator.label}</span>
              </div>
            )}

            {/* Authenticated Admin Profile */}
            <div className="flex items-center gap-2.5 rounded-lg border border-[#132238]/15 bg-white py-1 pl-2 pr-1.5 shadow-xs">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                  isSober
                    ? "bg-[#2D3748] text-[#F7F4EE]"
                    : "bg-[#132238] text-[#F7F4EE]"
                }`}
              >
                {initialUser.initials}
              </div>
              <div className="hidden max-w-[160px] leading-tight md:block">
                <div className="truncate text-xs font-semibold text-[#132238]">
                  {initialUser.fullName}
                </div>
                <div className="truncate text-[10px] capitalize text-[#2D3748]">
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
                className="inline-flex items-center gap-1 rounded-md border border-[#132238]/20 bg-[#F7F4EE] px-2 py-1.5 text-[11px] font-semibold text-[#132238] transition hover:bg-[#132238] hover:text-[#F7F4EE] disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {signingOut ? "Saliendo..." : "Salir"}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Banner activo en Modo Sobrio */}
        {isSober && (
          <div
            role="status"
            className="border-b border-[#2D3748]/25 bg-[#2D3748] px-4 py-2 text-xs text-[#F7F4EE] sm:px-6"
          >
            <strong className="font-display uppercase tracking-[0.08em]">
              Protocolo Modo Sobrio activo:
            </strong>{" "}
            Contención visual y sonora absoluta. Sin acentos naranja, sin humor
            ni frase firma; conducción exclusiva de Gatalina Ríos (CAT-01) con
            pleca BB-08.
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>

        {/* Pie institucional con declaración autorizada de transparencia de IA (D03) */}
        <footer className="mx-auto w-full max-w-7xl px-4 pb-6 sm:px-6">
          <AiTransparencyNotice compact surface="crema" />
        </footer>
      </div>
    </div>
  );
}
