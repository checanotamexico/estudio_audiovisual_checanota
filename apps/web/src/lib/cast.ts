export const fields = {
  name: "Nombre",
  role: "Función vigente",
  bio: "Biografía",
  direction: "Dirección de voz",
  voice: "ID de ElevenLabs",
  imagePrompt: "Prompt de imagen",
  voicePrompt: "Prompt de voz",
};
export const kinds = {
  retrato: "Retrato",
  avatar: "Avatar",
  poses: "Poses",
  expresiones: "Expresiones",
  voz: "Muestra de voz",
  set: "Set",
  referencia: "Referencia",
  loop: "Movimiento en bucle",
  scene1: "Escenario 1",
  scene2: "Escenario 2",
  scene3: "Escenario 3",
  scene4: "Escenario 4",
  scene5: "Escenario 5",
};
export type Asset = {
  kind: keyof typeof kinds;
  sha: string;
  key: string;
  label: string;
  type: string;
  avatar?: boolean;
  orientation?: "horizontal" | "vertical";
  variant?: "fondo" | "composicion";
  width?: number;
  height?: number;
};
export type Sheet = Record<keyof typeof fields, string> & {
  key: string;
  origin: string;
  assets: Asset[];
};
export type Revision = {
  cat: string;
  revision: number;
  approved: boolean;
  archived: boolean;
  reason: string;
  created_at: string;
  actor: string | null;
  payload: Sheet;
};
export function nextSheet(base: Sheet, form: FormData, asset?: Asset) {
  const next = structuredClone(base);
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const value = String(form.get(key) ?? "").trim();
    if (
      (!value &&
        (!base.key.startsWith("cast_") || key === "name" || key === "role")) ||
      value.length > 16000
    )
      throw Error(fields[key]);
    next[key] = value;
  }
  if (asset) {
    const replacing = String(form.get("replace") || "");
    if (replacing) {
      const i = next.assets.findIndex(
        (a) => a.key === replacing && a.kind === asset.kind,
      );
      if (i < 0) throw Error("Archivo");
      asset.avatar = next.assets[i].avatar;
      next.assets[i] = asset;
    } else {
      if (
        (asset.kind.startsWith("scene") ||
          ["voz", "loop", "retrato", "avatar"].includes(asset.kind)) &&
        next.assets.some((a) => a.kind === asset.kind)
      )
        throw Error("Duplicado");
      if (asset.kind === "avatar") {
        for (const a of next.assets) a.avatar = false;
        asset.avatar = true;
      }
      next.assets.push(asset);
    }
  }
  return next;
}
