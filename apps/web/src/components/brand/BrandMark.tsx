import {
  BRAND_DESCRIPTOR,
  BRAND_MIN_DIMENSIONS_PX,
  BRAND_SVG_ASSETS,
  type EditorialMode,
} from "@/lib/brand/tokens";

interface BrandMarkProps {
  /**
   * "isotipo": Huella v03 (mín. 36px) + texto institucional visible cuando se usa en barras compactas.
   * "cuadrado": Logotipo cuadrado v03 (mín. recomendado 420px en pantalla).
   * "horizontal": Logotipo horizontal v03 (mín. recomendado 630px en pantalla).
   */
  variant?: "isotipo" | "cuadrado" | "horizontal";
  /** "negativo" sobre Azul Noche; "positivo" sobre Crema Papel */
  surface?: "negativo" | "positivo";
  width?: number;
  showDescriptor?: boolean;
  subtitle?: string;
  editorialMode?: EditorialMode;
  className?: string;
}

export function BrandMark({
  variant = "isotipo",
  surface = "negativo",
  width,
  showDescriptor = true,
  subtitle,
  editorialMode = "estandar",
  className = "",
}: BrandMarkProps) {
  if (variant === "cuadrado") {
    const safeWidth = Math.max(width ?? BRAND_MIN_DIMENSIONS_PX.cuadrado, BRAND_MIN_DIMENSIONS_PX.cuadrado);
    const src =
      surface === "negativo"
        ? BRAND_SVG_ASSETS["BB-03"]
        : BRAND_SVG_ASSETS["BB-04"];
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt="MICHINOTICIERO by Checa Nota México"
        width={safeWidth}
        height={safeWidth}
        className={`block h-auto max-w-full ${className}`}
        style={{ minWidth: `min(100%, ${BRAND_MIN_DIMENSIONS_PX.cuadrado}px)` }}
      />
    );
  }

  if (variant === "horizontal") {
    const safeWidth = Math.max(
      width ?? BRAND_MIN_DIMENSIONS_PX.horizontal,
      BRAND_MIN_DIMENSIONS_PX.horizontal,
    );
    const src =
      surface === "negativo"
        ? BRAND_SVG_ASSETS["BB-05"]
        : BRAND_SVG_ASSETS["BB-06"];
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt="MICHINOTICIERO by Checa Nota México"
        width={safeWidth}
        height={Math.round((safeWidth * 750) / 2400)}
        className={`block h-auto max-w-full ${className}`}
        style={{ minWidth: `min(100%, ${BRAND_MIN_DIMENSIONS_PX.horizontal}px)` }}
      />
    );
  }

  // Compact UI slot: Brand Book 2.2 p. 5 rule:
  // "Para interfaces pequeñas, emplear el isotipo (>= 36 px) y asegurar el respaldo institucional visible por otra vía."
  const iconSize = Math.max(width ?? 40, BRAND_MIN_DIMENSIONS_PX.isotipo);
  const src =
    surface === "negativo"
      ? BRAND_SVG_ASSETS["BB-01"]
      : BRAND_SVG_ASSETS["BB-02"];
  const titleColor =
    surface === "negativo" ? "text-[#F7F4EE]" : "text-[#132238]";
  const descriptorColor =
    surface === "negativo"
      ? editorialMode === "sobrio"
        ? "text-[#F7F4EE]/75"
        : "text-[#F7F4EE]/85"
      : "text-[#2D3748]";
  const barColor =
    editorialMode === "sobrio" ? "bg-[#2D3748]" : "bg-[#FF6B2B]";

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Isotipo MICHINOTICIERO"
        width={iconSize}
        height={iconSize}
        className="shrink-0"
        style={{
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          minWidth: `${BRAND_MIN_DIMENSIONS_PX.isotipo}px`,
          minHeight: `${BRAND_MIN_DIMENSIONS_PX.isotipo}px`,
        }}
      />
      <div className="min-w-0 leading-tight">
        <div
          className={`font-display text-sm font-extrabold uppercase tracking-[-0.02em] ${titleColor}`}
        >
          MICHINOTICIERO
        </div>
        <div className={`my-1 h-[2.5px] w-full rounded-full ${barColor}`} />
        {showDescriptor && (
          <div
            className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${descriptorColor}`}
          >
            {BRAND_DESCRIPTOR}
          </div>
        )}
        {subtitle && (
          <div
            className={`mt-0.5 text-[11px] font-medium ${
              surface === "negativo" ? "text-[#F7F4EE]/70" : "text-[#2D3748]/80"
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
