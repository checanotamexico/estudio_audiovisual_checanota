import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_SESSION_COOKIE,
  DEMO_SESSION_VALUE,
} from "@/lib/demo-auth";

/**
 * GET /api/demo/enter?next=/noticias
 * Establece la cookie de sesión demo y redirige al estudio.
 * Es una ruta de presentación, sin credenciales ni datos reales.
 */
export function GET(request: NextRequest) {
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "/";
  const safeNext =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//")
      ? requestedNext
      : "/";

  const target = new URL(safeNext, request.url);
  const response = NextResponse.redirect(target);

  response.cookies.set(DEMO_SESSION_COOKIE, DEMO_SESSION_VALUE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 12, // 12 horas para la sesión de presentación
  });

  return response;
}
