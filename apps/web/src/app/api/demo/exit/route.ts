import { NextResponse, type NextRequest } from "next/server";
import { DEMO_SESSION_COOKIE } from "@/lib/demo-auth";

/** GET /api/demo/exit — elimina la cookie demo y vuelve a /login. */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.delete(DEMO_SESSION_COOKIE);
  return response;
}
