/**
 * Capa de datos demo (Frontend First).
 * Punto de entrada único para mocks tipados, store interactivo y
 * transiciones manuales de los módulos.
 */

export {
  useDemoStore,
  useDemoState,
  useDemoPanel,
  useDemoNoticias,
  useDemoGuion,
  useDemoStudio,
  useDemoApproval,
  useDemoDistribution,
  useDemoCharacters,
  useDemoAssets,
  getDemoState,
  demoActions,
} from "./demoStore";
export type { DemoState } from "./demoStore";

export {
  createStudioState,
  simulatedScenePoster,
  createApprovalState,
  computeDemoSha256,
  createDistributionState,
  PLATFORM_SEED,
  createDemoCharacters,
  formatBytes,
  kindFromMime,
  DEMO_EPISODE_ID,
} from "./productionDemo";
export type {
  StudioDemoState,
  StudioScene,
  SceneMedia,
  ApprovalDemoState,
  DistributionDemoState,
  PlatformState,
  PlatformId,
  DemoCharacter,
  DemoAsset,
  AssetKind,
  MediaKind,
} from "./productionDemo";

export {
  registerMedia,
  getMediaUrl,
  hasMedia,
  newMediaId,
} from "./mediaRegistry";

export {
  createDemoNoticiasSnapshot,
  applyNewsAction,
  recompute as recomputeNoticias,
  getSelectedNews,
  newsActionMessage,
} from "./noticiasDemo";
export type { DemoNewsAction, ManualNewsFields } from "./noticiasDemo";

export {
  createDemoGuionesSnapshot,
  createInitialGuionDoc,
  createEmptyGuionDoc,
  buildCapsulesFromNews,
  generateAiDraft,
  saveHumanVersion,
  restoreVersion,
  approveAndSendToStudio,
  createDemoCharacters,
} from "./guionesDemo";
export type { GuionDemoDocument } from "./guionesDemo";

export {
  createDemoPanelSnapshot,
  runStageNow,
  advanceToNextStage,
  isCycleComplete,
  setQaBlocked,
  PANEL_STAGE_IDS,
  DEMO_EPISODE_ID,
  DEMO_MASTER_HASH,
} from "./panelDemo";
export type { PanelStageId } from "./panelDemo";

export {
  createDefaultAgents,
  simulateAgentRun,
  AI_PROVIDER_CATALOG,
  modelsForProvider,
  providerName,
} from "./agentsDemo";
export type {
  AgentPromptConfig,
  AgentTestResult,
  AiProviderId,
  AiProviderCatalogEntry,
  AiModelOption,
} from "./agentsDemo";

export { createDemoConfiguracionSnapshot } from "./configDemo";
