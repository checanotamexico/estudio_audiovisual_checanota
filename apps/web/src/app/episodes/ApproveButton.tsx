"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApproveButton({ episodeId }: { episodeId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function approve() {
    const confirmed = window.confirm(
      "¿Confirmas la aprobación humana de este episodio?",
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");

    const response = await fetch(`/api/episodes/${episodeId}/approve`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        notes: "Aprobado desde el panel de revisión.",
      }),
    });

    const result = (await response.json()) as {
      ok?: boolean;
      error?: string;
    };

    if (!response.ok || !result.ok) {
      setError(result.error ?? "No fue posible aprobar el episodio.");
      setLoading(false);
      return;
    }

    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={approve}
        disabled={loading}
        className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Aprobando..." : "Aprobar episodio"}
      </button>

      {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
    </div>
  );
}