"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function EpisodeActions({
  episodeId,
  status,
  defaultSha256,
  isSigned,
}: {
  episodeId: string;
  status: string;
  defaultSha256: string;
  isSigned: boolean;
}) {
  const router = useRouter();
  const [showSignModal, setShowSignModal] = useState(false);
  const [shaInput, setShaInput] = useState(defaultSha256);
  const [notes, setNotes] = useState("Revisado expediente completo: fuentes, QA y audio conformes.");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSign() {
    setLoading(true);
    setError("");
    const res = await fetch(`/api/episodes/${episodeId}/sign`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ artifactSha256: shaInput, notes }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setLoading(false);
    if (!res.ok || !data.ok) {
      setError(data.error ?? "No se pudo firmar el episodio.");
      return;
    }
    setShowSignModal(false);
    router.refresh();
  }

  async function handleHold() {
    const reason = window.prompt(
      "Indica el motivo de retencion o correccion puntual:",
      "Requiere ajuste editorial o de audio antes de firmar.",
    );
    if (!reason) return;
    setLoading(true);
    setError("");
    const res = await fetch(`/api/episodes/${episodeId}/hold`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setLoading(false);
    if (!res.ok || !data.ok) {
      setError(data.error ?? "No se pudo retener el episodio.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {!isSigned && (status === "pending_approval" || status === "approved") && (
          <button
            type="button"
            onClick={() => setShowSignModal(true)}
            disabled={loading}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            Aprobar y Firmar SHA-256
          </button>
        )}

        {status !== "published" && status !== "held" && (
          <button
            type="button"
            onClick={handleHold}
            disabled={loading}
            className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50"
          >
            Retener / Solicitar Correccion
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-red-900 bg-red-950/50 p-3 text-xs text-red-300">
          {error}
        </p>
      )}

      {showSignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">
              Firma Criptografica Final (SHA-256)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Desbloquea el candado SQL para distribucion en Web y YouTube.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Hash SHA-256 del artefacto maestro (64 hex)
                </label>
                <input
                  type="text"
                  value={shaInput}
                  onChange={(e) => setShaInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Nota de conformidad editorial
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSignModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSign}
                disabled={loading}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {loading ? "Firmando..." : "Confirmar Firma Final"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
