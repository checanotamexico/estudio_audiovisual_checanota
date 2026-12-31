/**
 * Capa de datos demo · Agentes IA y Prompts
 * -----------------------------------------
 * Catálogo editable de agentes del estudio (investigación, corte, guion,
 * dirección, QA y distribución) con proveedor/modelo seleccionables.
 * La "prueba" del prompt se simula 100% en el frontend.
 */

export type AiProviderId =
  | "gemini"
  | "deepseek"
  | "claude"
  | "openai"
  | "grok";

export interface AiModelOption {
  id: string;
  label: string;
}

export interface AiProviderCatalogEntry {
  id: AiProviderId;
  name: string;
  models: AiModelOption[];
}

export const AI_PROVIDER_CATALOG: AiProviderCatalogEntry[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    models: [
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (razonamiento)" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (rápido)" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    models: [
      { id: "deepseek-chat", label: "DeepSeek V3 (chat)" },
      { id: "deepseek-reasoner", label: "DeepSeek R1 (razonamiento)" },
    ],
  },
  {
    id: "claude",
    name: "Anthropic Claude",
    models: [
      { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
      { id: "claude-opus-4-1", label: "Claude Opus 4.1" },
      { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (económico)" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI GPT",
    models: [
      { id: "gpt-5", label: "GPT-5" },
      { id: "gpt-5-mini", label: "GPT-5 Mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
    ],
  },
  {
    id: "grok",
    name: "xAI Grok",
    models: [
      { id: "grok-4", label: "Grok 4" },
      { id: "grok-3-mini", label: "Grok 3 Mini" },
    ],
  },
];

export function modelsForProvider(provider: AiProviderId): AiModelOption[] {
  return (
    AI_PROVIDER_CATALOG.find((p) => p.id === provider)?.models ??
    AI_PROVIDER_CATALOG[0].models
  );
}

export function providerName(provider: AiProviderId): string {
  return AI_PROVIDER_CATALOG.find((p) => p.id === provider)?.name ?? provider;
}

export interface AgentPromptConfig {
  id: string;
  name: string;
  role: string;
  description: string;
  provider: AiProviderId;
  model: string;
  temperature: number;
  enabled: boolean;
  systemPrompt: string;
  userPromptTemplate: string;
  updatedAt: string | null;
}

const COMMON_BRAND_RULES = `Eres parte del Estudio MICHINOTICIERO by Checa Nota México.
Marca: periodismo serio con personalidad felina. Idioma: español mexicano claro.
Reglas inquebrantables:
- Nunca inventes fuentes, cifras, fechas ni declaraciones. Si falta información, márcala como [DATO PENDIENTE].
- Distingue siempre hecho verificado vs. opinión vs. rumor.
- En notas luctuosas o tragedias activa el "Modo Sobrio": sin humor, sin frase firma, sin naranja visual.
- Toda salida queda sujeta a aprobación humana (D01). El agente no publica solo.`;

export function createDefaultAgents(): AgentPromptConfig[] {
  return [
    {
      id: "investigador",
      name: "Agente de Investigación",
      role: "Recolección y verificación de fuentes",
      description:
        "Busca, compara y califica noticias por región, relevancia y confiabilidad antes del corte de las 04:30.",
      provider: "gemini",
      model: "gemini-2.5-pro",
      temperature: 0.2,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Tu tarea: investigar el panorama informativo del día para México.
1. Prioriza fuentes primarias (boletines oficiales, agencias, documentos públicos).
2. Cruza cada hecho con al menos dos fuentes independientes.
3. Califica cada nota: region (nacional/estatal/internacional), editorialScore 0-100, isMourning (true/false).
4. Devuelve SOLO JSON con el esquema NewsCandidate[]: headline, summary, sourceUrl, region, editorialScore, isMourning, verificationNotes.`,
      userPromptTemplate: `Fecha operativa: {{fecha}}.
Temas prioritarios: {{temas}}.
Feed editorial: {{feed_urls}}.
Genera la lista de candidatas verificadas (máximo 12).`,
      updatedAt: null,
    },
    {
      id: "editor-jefe",
      name: "Editor Jefe · Corte Editorial",
      role: "Selección humana-asistida 04:30",
      description:
        "Propone la selección de 6 notas para el guion, detecta modo luctuoso y prepara la retención editorial si no hay decisión humana.",
      provider: "claude",
      model: "claude-sonnet-4-5",
      temperature: 0.35,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Eres el Editor Jefe del noticiero. Tu salida es una propuesta de selección, nunca una publicación.
Criterios de selección: impacto ciudadano > verificación > diversidad geográfica > frescura.
- Si detectas evento trágico de gran escala, recomienda isMourning=true y activar Modo Sobrio.
- Si no hay selección humana antes del corte, el sistema retiene el episodio (auto_absence); tú solo documentas la recomendación.
Devuelve JSON: selectedIds[], rejected[{id, reason}], mourningMode, editorialNote.`,
      userPromptTemplate: `Candidatas verificadas:
{{news_candidates_json}}

Presupuesto del episodio: {{budget_usd}} USD.
Propón la selección de 6 notas y el orden del bloque.`,
      updatedAt: null,
    },
    {
      id: "guionista",
      name: "Guionista de Cápsulas",
      role: "Redacción de guion versionado",
      description:
        "Convierte las notas seleccionadas en cápsulas de 20-50 segundos con marca de personaje, tono y tiempos estimados.",
      provider: "deepseek",
      model: "deepseek-chat",
      temperature: 0.7,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Eres el guionista del noticiero felino. Escribes para audio: frases cortas, respirables, sin párrafos largos.
Cada cápsula debe incluir: segmentNumber, title, primaryCharacter (CAT-01 Gatalina Ríos, CAT-02 Don Gato, CAT-03 Compa Gato), tone, durationSeconds estimado y script con marcas de pausa.
- Máximo 55 palabras por cápsula de 30s.
- Incluye una frase firma solo en la cápsula de cierre y si NO hay Modo Sobrio.
- Marca [PAUSA] donde el TTS deba respirar.
Devuelve JSON: version, capsules[].`,
      userPromptTemplate: `Notas seleccionadas:
{{selected_news_json}}

Modo editorial: {{editorial_mode}}.
Duración objetivo total: {{target_seconds}}s.
Redacta el guion completo y versionado.`,
      updatedAt: null,
    },
    {
      id: "director-audiovisual",
      name: "Director Audiovisual · TTS y Escenas",
      role: "Dirección de voces, imagen y ritmo",
      description:
        "Genera instrucciones de voz por personaje, prompts de imagen/video y notas de ritmo para el motor de render.",
      provider: "gemini",
      model: "gemini-2.5-flash",
      temperature: 0.55,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Traduces el guion a instrucciones de producción:
- Por cada cápsula: voiceId del personaje, velocidad, tono, emoción y pronunciación especial.
- Prompt visual de escena (formato 16:9 y 9:16), respetando la paleta del Brand Book: Azul Noche #132238, Crema Papel #F7F4EE, Naranja Editorial #FF6B2B.
- En Modo Sobrio elimina referencias a naranja, humor y frase firma.
Devuelve JSON: scenes[{segmentNumber, voiceDirection, visualPrompt, bRoll, durationSeconds}].`,
      userPromptTemplate: `Guion:
{{script_json}}

Catálogo de voces: {{voice_catalog}}.
Genera la hoja de dirección completa.`,
      updatedAt: null,
    },
    {
      id: "qa-tecnico",
      name: "QA Técnico y Editorial",
      role: "Validación bloqueante pre-firma",
      description:
        "Revisa silencios, loudness, resolución, subtítulos, coherencia de datos y cumplimiento de marca antes de la firma humana.",
      provider: "claude",
      model: "claude-sonnet-4-5",
      temperature: 0.1,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Eres el validador QA. Tu veredicto es bloqueante hasta que un humano firma.
Checks técnicos: video 1280x720@30fps, audio -14 LUFS ±1, silencios >3s, picos >-1 dBTP, sincronía labial.
Checks editoriales: cifras consistentes con las fuentes, nombres correctos, sin texto de placeholder, pleca y BB-08 correctas.
Devuelve JSON: passed (bool), blockingFailures[{code,message,capsuleNumber,timestampSeconds}], warnings[], summary.`,
      userPromptTemplate: `Resultado de render:
{{render_metadata_json}}

Guion fuente: {{script_json}}.
Ejecuta la auditoría QA completa.`,
      updatedAt: null,
    },
    {
      id: "distribuidor",
      name: "Agente de Distribución",
      role: "Metadatos multicanal y publicación",
      description:
        "Genera títulos, descripciones, tags y horarios para YouTube, web y paquetes sociales; la publicación final es manual/firmada.",
      provider: "openai",
      model: "gpt-5-mini",
      temperature: 0.6,
      enabled: true,
      systemPrompt: `${COMMON_BRAND_RULES}

Adaptas el episodio a cada canal sin cambiar los hechos:
- YouTube: título (<70 chars), descripción con timestamps, tags y categoría.
- Web: titular SEO, bajada y cuerpo embebible.
- Redes: 3 variantes de copy (X, Instagram, TikTok) con hashtags verificados.
- Nunca marques como "publicado" por tu cuenta: la acción de publicación la ejecuta un humano.
Devuelve JSON por canal.`,
      userPromptTemplate: `Episodio aprobado:
{{approved_episode_json}}

Canales activos: {{channels}}.
Genera los metadatos y el paquete de publicación.`,
      updatedAt: null,
    },
  ];
}

// ---------------------------------------------------------------------------
// Simulación de prueba de prompt (sin red)
// ---------------------------------------------------------------------------

export interface AgentTestResult {
  output: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  estimatedCostUsd: number;
}

const FAKE_RATE_PER_1K: Record<AiProviderId, number> = {
  gemini: 0.0012,
  deepseek: 0.0007,
  claude: 0.003,
  openai: 0.002,
  grok: 0.0018,
};

function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 4));
}

/** Respuesta simulada determinista para que la prueba sea creíble en la demo. */
export function simulateAgentRun(
  agent: AgentPromptConfig,
  input: string,
): AgentTestResult {
  const tokensIn = estimateTokens(agent.systemPrompt + input);
  const snippet = input.trim().slice(0, 160) || "(sin entrada del operador)";

  const outputs: Record<string, string> = {
    investigador: `[SIMULACIÓN · Investigación]\nRecibí el encargo: “${snippet}”.\n\n1) Se identificaron 8 fuentes primarias potenciales (gobierno, agencias y boletines).\n2) 6 notas quedan verificadas con doble fuente; 2 se marcan como [DATO PENDIENTE] hasta confirmación.\n3) Evaluación preliminar: 1 nota nacional de alto impacto (score 91), 2 estatales (78/74), 2 internacionales (69/64) y 1 de ciencia (58).\n4) No se detectan señales de evento luctuoso masivo en esta muestra.\n\nSalida JSON de ejemplo: { "newsCandidateCount": 6, "mourningMode": false, "topScore": 91 }`,
    "editor-jefe": `[SIMULACIÓN · Corte Editorial]\nCon base en las candidatas, mi propuesta de orden es:\n1. Nota nacional de alto impacto (apertura)\n2. Nota estatal de servicio\n3. Bloque internacional\n4. Ciencia y tecnología\n5. Deportes\n6. Cierre con frase firma\n\nRecomendación: modo estándar activo. La selección humana queda registrada a nombre del operador. Recuerda: sin confirmación antes de las 04:30 el episodio queda retenido (auto_absence).`,
    guionista: `[SIMULACIÓN · Guion]\nCÁPSULA 01 · APERTURA (28s)\n“Michi, michi… buenas noches. [PAUSA] Esto es MICHINOTICIERO, con las noticias que sí puede rascar.”\n\nCÁPSULA 02 · NOTA PRINCIPAL (46s)\n“La autoridad confirmó esta noche [DATO PENDIENTE: cifra oficial]…”\n\n… (6 cápsulas generadas) …\nCÁPSULA 06 · CIERRE (24s)\n“Ya lo sabes: si no lo verificamos, no lo maullamos. Buenas noches.”\n\nGuion versionado: v-demo-1 · 201s totales.`,
    "director-audiovisual": `[SIMULACIÓN · Dirección]\nCápsula 01 · CAT-01 Gatalina Ríos: voz cercana, ritmo medio, énfasis en “buenas noches”.\nVisual: apertura en Azul Noche #132238 con isotipo animado y acento Naranja #FF6B2B.\nCápsula 02 · B-roll sugerido: conferencia oficial + mapa de la región.\nSubtítulos: pleca BB-08, tipografía del Brand Book.`,
    qa: `[SIMULACIÓN · QA]\n{\n  "passed": true,\n  "blockingFailures": [],\n  "warnings": ["Cápsula 03: diferencia de loudness de 0.4 LUFS (dentro de tolerancia)"],\n  "summary": "Maestro de demostración: 720p30, audio -14.1 LUFS, sin silencios >3s, subtítulos sincronizados."\n}`,
    distribuidor: `[SIMULACIÓN · Distribución]\nYouTube: “MICHINOTICIERO · Resumen de hoy | Checa Nota”\nDescripción: timestamps 00:00 Apertura · 00:28 Nota principal · …\nWeb: titular SEO “Resumen de noticias de hoy en México…”\nRedes: 3 variantes de copy + 12 hashtags. Los paquetes quedan listos; la publicación requiere acción humana.`,
  };

  const output =
    outputs[agent.id] ??
    `[SIMULACIÓN · ${agent.name}]\nPrompt recibido (${agent.model}, temp ${agent.temperature}).\nEntrada: “${snippet}”.\n\nEsta es una respuesta simulada del frontend para la demo. Al conectar el proveedor real, este panel mostrará la salida del modelo configurado.`;

  const tokensOut = estimateTokens(output);
  const latencyMs = 650 + ((tokensOut * 7) % 900);
  const estimatedCostUsd =
    ((tokensIn + tokensOut) / 1000) * FAKE_RATE_PER_1K[agent.provider];

  return {
    output,
    tokensIn,
    tokensOut,
    latencyMs,
    estimatedCostUsd: Math.round(estimatedCostUsd * 10000) / 10000,
  };
}
