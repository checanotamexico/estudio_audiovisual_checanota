"use client";

/**
 * Store interactivo de la capa demo (Frontend First).
 * ----------------------------------------------------
 * Única fuente de verdad del estado de demostración: panel, noticias,
 * guiones, estudio, aprobación, distribución, personajes y archivos.
 * Se suscribe con `useSyncExternalStore` y persiste en localStorage.
 * Los archivos subidos guardan solo metadatos + mediaId (las blob: URLs
 * viven en `mediaRegistry` durante la sesión).
 */

import { useSyncExternalStore } from "react";
import type { PanelSnapshot } from "@/lib/supabase/panel";
import { createDemoPanelSnapshot } from "./panelDemo";
import type { NoticiasSnapshot } from "@/lib/supabase/noticias";
import {
  createDefaultAgents,
  type AgentPromptConfig,
} from "./agentsDemo";
import type { GuionDemoDocument } from "./guionesDemo";
import type {
  ApprovalDemoState,
  DemoAsset,
  DemoCharacter,
  DistributionDemoState,
  StudioDemoState,
} from "./productionDemo";
import { createDemoCharacters } from "./productionDemo";

const STORAGE_KEY = "checanota-demo-state-v1";

export interface DemoState {
  panels: Record<string, PanelSnapshot>;
  agents: AgentPromptConfig[];
  noticiasByDate: Record<string, NoticiasSnapshot>;
  guionesByDate: Record<string, GuionDemoDocument>;
  studioByDate: Record<string, StudioDemoState>;
  approvalByDate: Record<string, ApprovalDemoState>;
  distributionByDate: Record<string, DistributionDemoState>;
  characters: DemoCharacter[];
  assets: DemoAsset[];
}

function buildDefaultState(): DemoState {
  return {
    panels: {},
    agents: createDefaultAgents(),
    noticiasByDate: {},
    guionesByDate: {},
    studioByDate: {},
    approvalByDate: {},
    distributionByDate: {},
    characters: createDemoCharacters(),
    assets: [],
  };
}

/** Snapshot estable para SSR e hidratación. */
const SERVER_SNAPSHOT: DemoState = buildDefaultState();

function mergeAgents(raw: unknown): AgentPromptConfig[] {
  const defaults = createDefaultAgents();
  if (!Array.isArray(raw)) return defaults;
  const stored = raw as AgentPromptConfig[];
  return defaults.map((def) => {
    const saved = stored.find((a) => a && a.id === def.id);
    return saved ? { ...def, ...saved } : def;
  });
}

function readFromStorage(): DemoState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SERVER_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    const base = buildDefaultState();
    return {
      ...base,
      panels:
        parsed?.panels && typeof parsed.panels === "object"
          ? (parsed.panels as Record<string, PanelSnapshot>)
          : {},
      agents: mergeAgents(parsed?.agents),
      noticiasByDate:
        parsed?.noticiasByDate && typeof parsed.noticiasByDate === "object"
          ? (parsed.noticiasByDate as Record<string, NoticiasSnapshot>)
          : {},
      guionesByDate:
        parsed?.guionesByDate && typeof parsed.guionesByDate === "object"
          ? (parsed.guionesByDate as Record<string, GuionDemoDocument>)
          : {},
      studioByDate:
        parsed?.studioByDate && typeof parsed.studioByDate === "object"
          ? (parsed.studioByDate as Record<string, StudioDemoState>)
          : {},
      approvalByDate:
        parsed?.approvalByDate && typeof parsed.approvalByDate === "object"
          ? (parsed.approvalByDate as Record<string, ApprovalDemoState>)
          : {},
      distributionByDate:
        parsed?.distributionByDate &&
        typeof parsed.distributionByDate === "object"
          ? (parsed.distributionByDate as Record<string, DistributionDemoState>)
          : {},
      characters:
        Array.isArray(parsed?.characters) && parsed.characters.length > 0
          ? (parsed.characters as DemoCharacter[])
          : base.characters,
      // Los assets con blob: muerto se conservan como metadato; la UI avisa.
      assets: Array.isArray(parsed?.assets) ? (parsed.assets as DemoAsset[]) : [],
    };
  } catch {
    return SERVER_SNAPSHOT;
  }
}

let state: DemoState =
  typeof window === "undefined" ? SERVER_SNAPSHOT : readFromStorage();

const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      state = readFromStorage();
      emitChange();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSnapshot(): DemoState {
  return state;
}

/** Lectura no reactiva del estado (útil dentro de callbacks). */
export function getDemoState(): DemoState {
  return state;
}

function getServerSnapshot(): DemoState {
  return SERVER_SNAPSHOT;
}

function persist(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Cuota llena o no disponible: la demo sigue en memoria.
  }
}

function setState(next: DemoState): void {
  state = next;
  persist();
  emitChange();
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

export const demoActions = {
  savePanel(date: string, panel: PanelSnapshot): void {
    setState({ ...state, panels: { ...state.panels, [date]: panel } });
  },
  removePanel(date: string): void {
    const panels = { ...state.panels };
    delete panels[date];
    setState({ ...state, panels });
  },

  saveAgent(agent: AgentPromptConfig): void {
    const withTimestamp: AgentPromptConfig = {
      ...agent,
      updatedAt: new Date().toISOString(),
    };
    setState({
      ...state,
      agents: state.agents.map((a) =>
        a.id === withTimestamp.id ? withTimestamp : a,
      ),
    });
  },
  resetAgents(): void {
    setState({ ...state, agents: createDefaultAgents() });
  },

  saveNoticias(date: string, snapshot: NoticiasSnapshot): void {
    setState({
      ...state,
      noticiasByDate: { ...state.noticiasByDate, [date]: snapshot },
    });
  },

  saveGuion(date: string, doc: GuionDemoDocument): void {
    setState({
      ...state,
      guionesByDate: { ...state.guionesByDate, [date]: doc },
    });
  },

  saveStudio(date: string, studio: StudioDemoState): void {
    setState({
      ...state,
      studioByDate: { ...state.studioByDate, [date]: studio },
    });
  },

  saveApproval(date: string, approval: ApprovalDemoState): void {
    setState({
      ...state,
      approvalByDate: { ...state.approvalByDate, [date]: approval },
    });
  },

  saveDistribution(date: string, distribution: DistributionDemoState): void {
    setState({
      ...state,
      distributionByDate: { ...state.distributionByDate, [date]: distribution },
    });
  },

  saveCharacters(characters: DemoCharacter[]): void {
    setState({ ...state, characters });
  },

  addAssets(assets: DemoAsset[]): void {
    setState({ ...state, assets: [...assets, ...state.assets] });
  },
  removeAsset(id: string): void {
    setState({ ...state, assets: state.assets.filter((a) => a.id !== id) });
  },

  /** Marca el episodio del Panel como Publicado y completa la etapa final. */
  markEpisodePublished(date: string, publishedAt: string): void {
    // Si el operador pasó directo a Distribución, se crea el panel demo base.
    const basePanel =
      state.panels[date] ?? createDemoPanelSnapshot(date, "live");
    const next: PanelSnapshot = structuredClone(basePanel);
    if (next.episode) {
      next.episode.status = "published";
      next.episode.updated_at = publishedAt;
    }
    next.publicationState = "Publicado";
    next.productionState = "Ensamblado";
    const publishStep = next.stepper.find((s) => s.id === "step-0800");
    if (publishStep) {
      publishStep.status = "completed";
      publishStep.completedAt = publishedAt;
      publishStep.detail = "Publicado manualmente por plataforma";
    }
    const publishTl = next.timeline.find((t) => t.id === "tl-0800");
    if (publishTl) {
      publishTl.status = "completed";
      publishTl.actualTime = publishedAt;
      publishTl.detail = "Distribución manual confirmada con enlace público";
    }
    next.fetchedAt = publishedAt;
    setState({
      ...state,
      panels: { ...state.panels, [date]: next },
    });
  },

  resetAll(): void {
    setState(buildDefaultState());
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // noop
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useDemoState(): DemoState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useDemoPanel(date: string): PanelSnapshot | null {
  return useSyncExternalStore(
    subscribe,
    () => state.panels[date] ?? null,
    () => null,
  );
}

export function useDemoNoticias(date: string): NoticiasSnapshot | null {
  return useSyncExternalStore(
    subscribe,
    () => state.noticiasByDate[date] ?? null,
    () => null,
  );
}

export function useDemoGuion(date: string): GuionDemoDocument | null {
  return useSyncExternalStore(
    subscribe,
    () => state.guionesByDate[date] ?? null,
    () => null,
  );
}

export function useDemoStudio(date: string): StudioDemoState | null {
  return useSyncExternalStore(
    subscribe,
    () => state.studioByDate[date] ?? null,
    () => null,
  );
}

export function useDemoApproval(date: string): ApprovalDemoState | null {
  return useSyncExternalStore(
    subscribe,
    () => state.approvalByDate[date] ?? null,
    () => null,
  );
}

export function useDemoDistribution(
  date: string,
): DistributionDemoState | null {
  return useSyncExternalStore(
    subscribe,
    () => state.distributionByDate[date] ?? null,
    () => null,
  );
}

export function useDemoCharacters(): DemoCharacter[] {
  return useSyncExternalStore(
    subscribe,
    () => state.characters,
    () => SERVER_SNAPSHOT.characters,
  );
}

const EMPTY_ASSETS: DemoAsset[] = [];

export function useDemoAssets(): DemoAsset[] {
  return useSyncExternalStore(
    subscribe,
    () => state.assets,
    () => EMPTY_ASSETS,
  );
}

/** API de alto nivel compatible con el resto de componentes. */
export function useDemoStore() {
  const demoState = useDemoState();
  return {
    hydrated: true,
    ...demoState,
    getPanel: (date: string) => demoState.panels[date] ?? null,
    getNoticias: (date: string) => demoState.noticiasByDate[date] ?? null,
    getGuion: (date: string) => demoState.guionesByDate[date] ?? null,
    getStudio: (date: string) => demoState.studioByDate[date] ?? null,
    getApproval: (date: string) => demoState.approvalByDate[date] ?? null,
    getDistribution: (date: string) =>
      demoState.distributionByDate[date] ?? null,
    savePanel: demoActions.savePanel,
    removePanel: demoActions.removePanel,
    saveAgent: demoActions.saveAgent,
    resetAgents: demoActions.resetAgents,
    saveNoticias: demoActions.saveNoticias,
    saveGuion: demoActions.saveGuion,
    saveStudio: demoActions.saveStudio,
    saveApproval: demoActions.saveApproval,
    saveDistribution: demoActions.saveDistribution,
    saveCharacters: demoActions.saveCharacters,
    addAssets: demoActions.addAssets,
    removeAsset: demoActions.removeAsset,
    markEpisodePublished: demoActions.markEpisodePublished,
    resetAll: demoActions.resetAll,
  };
}
