/**
 * Capa de datos demo · Panel de Control
 * --------------------------------------
 * Datos simulados 100% tipados contra `PanelSnapshot` y máquina de estados
 * manual para que el Panel sea completamente operable sin workers ni
 * Supabase. Las funciones de transición son puras: reciben el snapshot
 * actual y devuelven uno nuevo (el estado real lo guarda el store/localStorage).
 */

import type {
  ApprovalSummary,
  CapsuleRow,
  CostBreakdown,
  DailyStepperMilestone,
  DistributionRow,
  EpisodeRow,
  OperationalTimelineRow,
  PanelSnapshot,
  QaSummary,
  StepStatus,
} from "@/lib/supabase/panel";
import { DEFAULT_OPERATIONAL_SCHEDULE } from "@/lib/supabase/schedule";

export const DEMO_EPISODE_ID = "11111111-1111-4111-8111-111111111111";
export const DEMO_MASTER_HASH =
  "a3f9c2e17b4d4f6a8c0e2b9d1f3a5c7e9b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a";
export const DEMO_BUDGET_USD = 15;

export const PANEL_STAGE_IDS = [
  "step-0300",
  "step-0430",
  "step-0500",
  "step-0630",
  "step-0630-0745",
  "step-0800",
] as const;

export type PanelStageId = (typeof PANEL_STAGE_IDS)[number];

const STAGE_TO_TIMELINE: Record<PanelStageId, string> = {
  "step-0300": "tl-0300",
  "step-0430": "tl-0430",
  "step-0500": "tl-0500",
  "step-0630": "tl-0630",
  "step-0630-0745": "tl-0745",
  "step-0800": "tl-0800",
};

const nowIso = (): string => new Date().toISOString();
const minutesAgoIso = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

// ---------------------------------------------------------------------------
// Constructores base
// ---------------------------------------------------------------------------

function buildStepper(): DailyStepperMilestone[] {
  const s = DEFAULT_OPERATIONAL_SCHEDULE;
  return [
    {
      id: "step-0300",
      scheduledLabel: s.researchTime,
      title: "Investigación",
      completedAt: null,
      status: "pending",
      detail: `Programado a las ${s.researchTime} CST`,
    },
    {
      id: "step-0430",
      scheduledLabel: s.editorialCutoffTime,
      title: "Corte editorial",
      completedAt: null,
      status: "pending",
      detail: "Selección humana o avance retenido",
    },
    {
      id: "step-0500",
      scheduledLabel: s.renderStartTime,
      title: "Guion y Render",
      completedAt: null,
      status: "pending",
      detail: "Generación de cápsulas y ensamble",
    },
    {
      id: "step-0630",
      scheduledLabel: s.readyDeadlineTime,
      title: "QA Técnico",
      completedAt: null,
      status: "pending",
      detail: "Validación automática de audio y video",
    },
    {
      id: "step-0630-0745",
      scheduledLabel: `${s.readyDeadlineTime}–${s.publishTime}`,
      title: "Firma",
      completedAt: null,
      status: "pending",
      detail: "Revisión editorial y firma SHA-256",
    },
    {
      id: "step-0800",
      scheduledLabel: s.publishTime,
      title: "Publicar",
      completedAt: null,
      status: "pending",
      detail: "Distribución multicanal",
    },
  ];
}

function buildTimeline(): OperationalTimelineRow[] {
  const s = DEFAULT_OPERATIONAL_SCHEDULE;
  return [
    {
      id: "tl-0300",
      scheduledTime: `${s.researchTime} CST`,
      actualTime: null,
      service: "Worker de Investigación",
      stage: "Recolección y verificación de fuentes",
      status: "pending",
      detail: "En espera del inicio del ciclo nocturno",
    },
    {
      id: "tl-0430",
      scheduledTime: `${s.editorialCutoffTime} CST`,
      actualTime: null,
      service: "Corte Editorial",
      stage: "Selección de noticias del día",
      status: "pending",
      detail: "Pendiente de ventana de selección",
    },
    {
      id: "tl-0500",
      scheduledTime: `${s.renderStartTime} CST`,
      actualTime: null,
      service: "Motor de Guion + Render",
      stage: "Guion, voces y renderizado de cápsulas",
      status: "pending",
      detail: "En espera de selección editorial",
    },
    {
      id: "tl-0630",
      scheduledTime: `${s.readyDeadlineTime} CST`,
      actualTime: null,
      service: "Validador QA",
      stage: "Auditoría técnica de maestro",
      status: "pending",
      detail: "En espera de archivo maestro",
    },
    {
      id: "tl-0745",
      scheduledTime: `${s.readyDeadlineTime}–${s.publishTime} CST`,
      actualTime: null,
      service: "Centro de Aprobación",
      stage: "Firma SHA-256 por administrador",
      status: "pending",
      detail: "Requiere maestro aprobado por QA",
    },
    {
      id: "tl-0800",
      scheduledTime: `${s.publishTime} CST`,
      actualTime: null,
      service: "Distribuidor",
      stage: "Publicación Web, YouTube y paquetes sociales",
      status: "pending",
      detail: "Bloqueado hasta firma criptográfica vigente",
    },
  ];
}

function buildEpisode(date: string, status: EpisodeRow["status"]): EpisodeRow {
  return {
    id: DEMO_EPISODE_ID,
    episode_date: date,
    status,
    title: "MICHINOTICIERO · Emisión estelar",
    master_sha256: null,
    created_at: minutesAgoIso(300),
    updated_at: minutesAgoIso(20),
    editorial_selection_mode: "pending",
    editorial_hold: false,
    editorial_hold_reason: null,
    editorial_cutoff_at: null,
    editorial_selected_by: null,
    editorial_selected_at: null,
    panel_version: "panel-v3-demo",
    panel_revision: 1,
  };
}

function buildCapsules(): CapsuleRow[] {
  const data: Array<[string, string, number, string]> = [
    ["Cápsula 01 · Apertura y resumen", "Gatalina Ríos (CAT-01)", 28, "Informativo"],
    ["Cápsula 02 · Nota principal", "Gatalina Ríos (CAT-01)", 46, "Reportaje"],
    ["Cápsula 03 · Bloque internacional", "Don Gato (CAT-02)", 38, "Contexto"],
    ["Cápsula 04 · Ciencia y tecnología", "Gatalina Ríos (CAT-01)", 34, "Explicativo"],
    ["Cápsula 05 · Deportes", "Compa Gato (CAT-03)", 31, "Ligero"],
    ["Cápsula 06 · Cierre y frase del día", "Gatalina Ríos (CAT-01)", 24, "Opinión"],
  ];
  return data.map(([title, character, duration, tone], i) => ({
    id: `demo-capsule-${i + 1}`,
    segmentNumber: i + 1,
    title,
    primaryCharacter: character,
    durationSeconds: duration,
    tone,
    qaStatus: "pending",
    qaReason: null,
  }));
}

function emptyApproval(): ApprovalSummary {
  return {
    latestDecision: null,
    approvedAt: null,
    approvedByName: null,
    notes: null,
    isSigned: false,
    signedAt: null,
    signedByName: null,
    signedHash: null,
    hashMatchesMaster: false,
  };
}

function emptyQa(): QaSummary {
  return { id: null, passed: false, blockingFailures: [], checkedAt: null };
}

function baseCosts(): CostBreakdown {
  return {
    totalUsd: 0,
    budgetLimitUsd: DEMO_BUDGET_USD,
    geminiUsd: 0,
    elevenLabsUsd: 0,
    renderUsd: 0,
    otherUsd: 0,
    entriesCount: 0,
  };
}

function buildBaseSnapshot(date: string): PanelSnapshot {
  return {
    operationalDate: date,
    fetchedAt: nowIso(),
    schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE },
    episode: null,
    activeVersion: null,
    capsules: [],
    capsulesReadyCount: 0,
    capsulesTotalCount: 0,
    qaBlockedCount: 0,
    qa: emptyQa(),
    approval: emptyApproval(),
    costs: baseCosts(),
    distributions: [],
    productionState: "En espera",
    publicationState: "Sin ciclo activo",
    stepper: buildStepper(),
    timeline: buildTimeline(),
    newsCollectedAt: null,
    newsCount: 0,
    scriptCreatedAt: null,
    pendingApprovalsCount: 0,
  };
}

// ---------------------------------------------------------------------------
// Snapshot semilla para la demo
// ---------------------------------------------------------------------------

/**
 * Crea el snapshot del Panel para la demo.
 * - "live": ciclo avanzado a mitad del flujo (Investigación y Corte listos,
 *   Guion/Render en curso) para que el panel se vea vivo desde el primer click.
 * - "fresh": episodio recién creado, listo para avanzar etapa por etapa.
 */
export function createDemoPanelSnapshot(
  date: string,
  mode: "live" | "fresh" = "live",
): PanelSnapshot {
  if (mode === "fresh") {
    const snap = buildBaseSnapshot(date);
    snap.episode = { ...buildEpisode(date, "draft"), created_at: nowIso(), updated_at: nowIso() };
    snap.productionState = "En investigación";
    snap.publicationState = "Pendiente de aprobación";
    snap.stepper = setStageStatuses(snap.stepper, {
      "step-0300": "active",
    });
    snap.timeline = setTimelineStatuses(snap.timeline, {
      "tl-0300": "active",
    });
    snap.timeline[0].detail = "Episodio creado manualmente · investigación pendiente";
    return snap;
  }

  // Modo "live": ciclo nocturno parcialmente ejecutado (simulado).
  const snap = buildBaseSnapshot(date);
  snap.episode = {
    ...buildEpisode(date, "rendering"),
    editorial_selection_mode: "human",
    editorial_selected_at: minutesAgoIso(175),
    editorial_selected_by: "Editor Nocturno (simulado)",
    editorial_cutoff_at: minutesAgoIso(180),
  };
  snap.newsCount = 8;
  snap.newsCollectedAt = minutesAgoIso(260);
  snap.scriptCreatedAt = minutesAgoIso(95);
  snap.capsules = buildCapsules();
  snap.capsulesTotalCount = 6;
  snap.capsulesReadyCount = 0;
  snap.activeVersion = {
    versionId: "demo-version-3",
    revision: 3,
    versionHash: null,
    renderJobId: "demo-render-job-003",
    renderStatus: "processing",
    renderCreatedAt: minutesAgoIso(18),
    renderFinishedAt: null,
    renderError: null,
    storageKey: null,
    durationSeconds: null,
  };
  snap.costs = {
    totalUsd: 2.74,
    budgetLimitUsd: DEMO_BUDGET_USD,
    geminiUsd: 0.46,
    elevenLabsUsd: 0.82,
    renderUsd: 1.31,
    otherUsd: 0.15,
    entriesCount: 14,
  };
  snap.productionState = "Renderizando";
  snap.publicationState = "Pendiente de aprobación";

  snap.stepper = setStageStatuses(
    snap.stepper,
    {
      "step-0300": "completed",
      "step-0430": "completed",
      "step-0500": "active",
    },
    {
      "step-0300": {
        completedAt: minutesAgoIso(258),
        detail: "8 noticias recolectadas y verificadas",
      },
      "step-0430": {
        completedAt: minutesAgoIso(176),
        detail: "Selección humana · 6 notas al guion",
      },
      "step-0500": {
        detail: "Guion v3 aprobado · render de cápsulas en curso (4/6)",
      },
    },
  );

  snap.timeline = setTimelineStatuses(
    snap.timeline,
    {
      "tl-0300": "completed",
      "tl-0430": "completed",
      "tl-0500": "active",
    },
    {
      "tl-0300": {
        actualTime: minutesAgoIso(258),
        detail: "8 fuentes primarias verificadas · 2 descartadas",
      },
      "tl-0430": {
        actualTime: minutesAgoIso(176),
        detail: "Editor seleccionó 6 notas · modo estándar",
      },
      "tl-0500": {
        detail: "TTS y render FFmpeg en progreso · cápsula 5 de 6",
      },
    },
  );

  return snap;
}

// ---------------------------------------------------------------------------
// Helpers de actualización de stepper / timeline
// ---------------------------------------------------------------------------

type StatusMap = Record<string, StepStatus>;
type DetailMap = Record<string, { completedAt?: string | null; detail?: string }>;

function setStageStatuses(
  stepper: DailyStepperMilestone[],
  statuses: StatusMap,
  extras: DetailMap = {},
): DailyStepperMilestone[] {
  return stepper.map((m) => {
    const status = statuses[m.id] ?? m.status;
    const extra = extras[m.id];
    return {
      ...m,
      status,
      completedAt:
        extra?.completedAt !== undefined
          ? extra.completedAt
          : status === "completed"
            ? m.completedAt ?? nowIso()
            : m.completedAt,
      detail: extra?.detail ?? m.detail,
    };
  });
}

type TimelineDetailMap = Record<
  string,
  { actualTime?: string | null; detail?: string }
>;

function setTimelineStatuses(
  timeline: OperationalTimelineRow[],
  statuses: StatusMap,
  extras: TimelineDetailMap = {},
): OperationalTimelineRow[] {
  return timeline.map((row) => {
    const status = statuses[row.id] ?? row.status;
    const extra = extras[row.id];
    return {
      ...row,
      status,
      actualTime:
        extra?.actualTime !== undefined
          ? extra.actualTime
          : status === "completed"
            ? row.actualTime ?? nowIso()
            : row.actualTime,
      detail: extra?.detail ?? row.detail,
    };
  });
}

function markStageCompleted(
  snap: PanelSnapshot,
  stageId: PanelStageId,
  detail: string,
): void {
  const milestone = snap.stepper.find((m) => m.id === stageId);
  if (milestone) {
    milestone.status = "completed";
    milestone.completedAt = nowIso();
    milestone.detail = detail;
  }
  const tlId = STAGE_TO_TIMELINE[stageId];
  const row = snap.timeline.find((r) => r.id === tlId);
  if (row) {
    row.status = "completed";
    row.actualTime = nowIso();
    row.detail = detail;
  }
}

function bumpCosts(
  costs: CostBreakdown,
  patch: Partial<Pick<CostBreakdown, "geminiUsd" | "elevenLabsUsd" | "renderUsd" | "otherUsd">>,
  entries: number,
): void {
  costs.geminiUsd = round4(costs.geminiUsd + (patch.geminiUsd ?? 0));
  costs.elevenLabsUsd = round4(costs.elevenLabsUsd + (patch.elevenLabsUsd ?? 0));
  costs.renderUsd = round4(costs.renderUsd + (patch.renderUsd ?? 0));
  costs.otherUsd = round4(costs.otherUsd + (patch.otherUsd ?? 0));
  costs.totalUsd = round4(
    costs.geminiUsd + costs.elevenLabsUsd + costs.renderUsd + costs.otherUsd,
  );
  costs.entriesCount += entries;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// ---------------------------------------------------------------------------
// Efectos de dominio por etapa
// ---------------------------------------------------------------------------

function ensureEpisode(snap: PanelSnapshot): EpisodeRow {
  if (!snap.episode) {
    snap.episode = buildEpisode(snap.operationalDate, "draft");
  }
  return snap.episode;
}

function applyResearch(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  ep.status = "researching";
  ep.updated_at = nowIso();
  if (snap.newsCount < 8) snap.newsCount = 8;
  snap.newsCollectedAt = nowIso();
  markStageCompleted(
    snap,
    "step-0300",
    `${snap.newsCount} noticias recolectadas y verificadas manualmente`,
  );
  const row = snap.timeline.find((r) => r.id === "tl-0300");
  if (row) row.service = "Operador + Investigación IA (simulado)";
}

function applyEditorialCut(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  ep.editorial_selection_mode = "human";
  ep.editorial_selected_at = nowIso();
  ep.editorial_selected_by = "Operador Demo";
  ep.editorial_cutoff_at = nowIso();
  ep.editorial_hold = false;
  ep.editorial_hold_reason = null;
  ep.updated_at = nowIso();
  markStageCompleted(
    snap,
    "step-0430",
    "Selección humana manual · 6 notas aprobadas para guion",
  );
}

function applyScriptAndRender(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  snap.scriptCreatedAt = nowIso();
  ep.status = "rendering";
  ep.updated_at = nowIso();
  ep.master_sha256 = DEMO_MASTER_HASH;

  if (snap.capsules.length === 0) snap.capsules = buildCapsules();
  snap.capsulesTotalCount = snap.capsules.length;
  for (const c of snap.capsules) {
    if (c.qaStatus !== "qa_approved") {
      c.qaStatus = "pending";
      c.qaReason = null;
    }
  }
  snap.capsulesReadyCount = snap.capsules.filter(
    (c) => c.qaStatus === "qa_approved",
  ).length;

  snap.activeVersion = {
    versionId: snap.activeVersion?.versionId ?? "demo-version-manual",
    revision: (snap.activeVersion?.revision ?? 1) + 1,
    versionHash: DEMO_MASTER_HASH,
    renderJobId: snap.activeVersion?.renderJobId ?? "demo-render-manual",
    renderStatus: "succeeded",
    renderCreatedAt: snap.activeVersion?.renderCreatedAt ?? minutesAgoIso(12),
    renderFinishedAt: nowIso(),
    renderError: null,
    storageKey: `episodios/${snap.operationalDate}/master-demo.mp4`,
    durationSeconds: 201,
  };

  bumpCosts(
    snap.costs,
    { geminiUsd: 0.38, elevenLabsUsd: 0.94, renderUsd: 1.62, otherUsd: 0.08 },
    9,
  );

  snap.productionState = "Renderizando";
  markStageCompleted(
    snap,
    "step-0500",
    "Guion editable, TTS y render completados · maestro ensamblado",
  );
}

function applyQaPass(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  for (const c of snap.capsules) {
    c.qaStatus = "qa_approved";
    c.qaReason = null;
  }
  snap.capsulesTotalCount = snap.capsules.length || 6;
  snap.capsulesReadyCount = snap.capsulesTotalCount;
  snap.qa = {
    id: "demo-qa-run",
    passed: true,
    blockingFailures: [],
    checkedAt: nowIso(),
  };
  snap.qaBlockedCount = 0;
  ep.status = "qa_passed";
  ep.updated_at = nowIso();
  snap.productionState = "Ensamblado";
  bumpCosts(snap.costs, { otherUsd: 0.05 }, 1);
  markStageCompleted(
    snap,
    "step-0630",
    "QA técnico aprobado · 720p30, audio -14 LUFS, 0 bloqueos",
  );
}

function applySignature(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  const signedAt = nowIso();
  snap.approval = {
    latestDecision: "approved",
    approvedAt: signedAt,
    approvedByName: "Operador Demo",
    notes: "Aprobación manual registrada desde el Panel (modo demo).",
    isSigned: true,
    signedAt,
    signedByName: "Operador Demo",
    signedHash: DEMO_MASTER_HASH,
    hashMatchesMaster: true,
  };
  ep.status = "approved";
  ep.master_sha256 = DEMO_MASTER_HASH;
  ep.updated_at = signedAt;
  snap.publicationState = "Aprobado para publicar";
  snap.pendingApprovalsCount = 0;
  markStageCompleted(
    snap,
    "step-0630-0745",
    "Firma humana SHA-256 verificada · listo para publicar",
  );
}

function applyPublish(snap: PanelSnapshot): void {
  const ep = ensureEpisode(snap);
  ep.status = "published";
  ep.updated_at = nowIso();
  snap.publicationState = "Publicado";
  const publishedAt = nowIso();
  const channels: Array<[string, string]> = [
    ["youtube", "YouTube · Canal Checa Nota"],
    ["web", "Web · Michinoticiero"],
    ["social", "Redes · Paquete social"],
  ];
  const rows: DistributionRow[] = channels.map(([channel, label]) => ({
    id: `demo-dist-${channel}`,
    channel: label,
    status: "published",
    remote_post_id: `demo-${channel}-${snap.operationalDate}`,
    last_error: null,
    updated_at: publishedAt,
  }));
  snap.distributions = rows;
  markStageCompleted(
    snap,
    "step-0800",
    "Publicado manualmente · YouTube, Web y redes",
  );
}

function applyStageCompletion(snap: PanelSnapshot, stageId: PanelStageId): void {
  switch (stageId) {
    case "step-0300":
      applyResearch(snap);
      break;
    case "step-0430":
      applyEditorialCut(snap);
      break;
    case "step-0500":
      applyScriptAndRender(snap);
      break;
    case "step-0630":
      applyQaPass(snap);
      break;
    case "step-0630-0745":
      applySignature(snap);
      break;
    case "step-0800":
      applyPublish(snap);
      break;
  }
}

// ---------------------------------------------------------------------------
// API pública de transiciones (puras)
// ---------------------------------------------------------------------------

/**
 * Ejecuta una etapa concreta del stepper. Si el operador salta a una etapa
 * avanzada, las etapas previas pendientes se completan en cadena.
 */
export function runStageNow(
  snapshot: PanelSnapshot,
  stageId: string,
): PanelSnapshot {
  const targetIndex = PANEL_STAGE_IDS.findIndex((id) => id === stageId);
  if (targetIndex === -1) return snapshot;

  const targetId = PANEL_STAGE_IDS[targetIndex];
  const alreadyDone = snapshot.stepper.find((m) => m.id === targetId)?.status === "completed";
  if (alreadyDone) return snapshot;

  const next: PanelSnapshot = structuredClone(snapshot);
  for (let i = 0; i <= targetIndex; i += 1) {
    const id = PANEL_STAGE_IDS[i];
    const milestone = next.stepper.find((m) => m.id === id);
    if (milestone && milestone.status !== "completed") {
      applyStageCompletion(next, id);
    }
  }
  next.fetchedAt = nowIso();
  return next;
}

/** Avanza a la primera etapa no completada (botón principal del Panel). */
export function advanceToNextStage(snapshot: PanelSnapshot): PanelSnapshot {
  const nextId = PANEL_STAGE_IDS.find((id) => {
    const m = snapshot.stepper.find((x) => x.id === id);
    return m && m.status !== "completed";
  });
  if (!nextId) return snapshot;
  return runStageNow(snapshot, nextId);
}

export function isCycleComplete(snapshot: PanelSnapshot): boolean {
  return PANEL_STAGE_IDS.every((id) => {
    const m = snapshot.stepper.find((x) => x.id === id);
    return m?.status === "completed";
  });
}

/** Simula un bloqueo de QA (para enseñar el centro de alertas) o lo limpia. */
export function setQaBlocked(
  snapshot: PanelSnapshot,
  blocked: boolean,
): PanelSnapshot {
  const next: PanelSnapshot = structuredClone(snapshot);
  ensureEpisode(next);

  if (blocked) {
    const capsule = next.capsules.find((c) => c.segmentNumber === 2);
    if (capsule) {
      capsule.qaStatus = "qa_blocked";
      capsule.qaReason =
        "Silencio > 3s detectado en la pista de voz (00:47) · requiere re-render";
    }
    next.qa = {
      id: "demo-qa-blocked",
      passed: false,
      checkedAt: nowIso(),
      blockingFailures: [
        {
          code: "silence_over_3_seconds",
          message:
            "Silencio detectado mayor a 3 segundos en pista de audio · Cápsula #2",
          capsuleNumber: 2,
          timestampSeconds: 47,
        },
      ],
    };
    next.qaBlockedCount = 1;
    if (next.episode) next.episode.status = "qa_failed";
    next.productionState = "QA bloqueado";
    const qaMilestone = next.stepper.find((m) => m.id === "step-0630");
    if (qaMilestone) {
      qaMilestone.status = "blocked";
      qaMilestone.detail = "1 bloqueo técnico · silencio en cápsula #2";
    }
    const qaRow = next.timeline.find((r) => r.id === "tl-0630");
    if (qaRow) {
      qaRow.status = "blocked";
      qaRow.detail = "QA rechazado · silencio > 3s en cápsula 2";
    }
  } else {
    applyQaPass(next);
  }

  next.fetchedAt = nowIso();
  return next;
}
