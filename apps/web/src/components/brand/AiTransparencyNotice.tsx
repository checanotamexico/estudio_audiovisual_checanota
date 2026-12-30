import { Info } from "lucide-react";
import { AI_TRANSPARENCY_STATEMENT } from "@/lib/brand/tokens";

interface AiTransparencyNoticeProps {
  compact?: boolean;
  surface?: "crema" | "azul";
  className?: string;
}

/**
 * Declaración institucional autorizada de transparencia de IA (D03 · Brand Book 2.2 p. 17).
 * Texto verbatim autorizado por dirección; no alterar redacción.
 */
export function AiTransparencyNotice({
  compact = false,
  surface = "crema",
  className = "",
}: AiTransparencyNoticeProps) {
  const containerStyles =
    surface === "azul"
      ? "border-[#F7F4EE]/20 bg-[#132238] text-[#F7F4EE]"
      : "border-[#132238]/15 bg-[#F7F4EE] text-[#2D3748]";

  return (
    <section
      aria-label="Declaración de transparencia de inteligencia artificial"
      data-brand-control="D03-ai-transparency"
      className={`rounded-xl border ${containerStyles} ${
        compact ? "px-3.5 py-2.5 text-xs" : "p-4 text-sm"
      } ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <Info
          className={`mt-0.5 h-4 w-4 shrink-0 ${
            surface === "azul" ? "text-[#FF6B2B]" : "text-[#C2410C]"
          }`}
          aria-hidden="true"
        />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-display text-[11px] font-bold uppercase tracking-[0.12em] ${
                surface === "azul" ? "text-[#F7F4EE]" : "text-[#132238]"
              }`}
            >
              Transparencia de Inteligencia Artificial · D03
            </span>
          </div>
          <p className="leading-[1.45]">{AI_TRANSPARENCY_STATEMENT}</p>
        </div>
      </div>
    </section>
  );
}
