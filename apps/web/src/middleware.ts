import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_SESSION_COOKIE,
  isDemoSessionValue,
} from "@/lib/demo-auth";

export async function middleware(request: NextRequest) {
  // Las rutas de la sesión demo (entrada/salida) son públicas por diseño.
  if (request.nextUrl.pathname.startsWith("/api/demo/")) {
    return NextResponse.next();
  }
  // v1 validates sessions or signed callbacks inside the route handler.
  if (request.nextUrl.pathname.startsWith("/api/v1/")) return NextResponse.next();

  const demoSession = isDemoSessionValue(
    request.cookies.get(DEMO_SESSION_COOKIE)?.value,
  );

  let response = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return new NextResponse("Faltan las variables públicas de Supabase", {
      status: 500,
    });
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll (cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoginPage = request.nextUrl.pathname === "/login";
  const isHealthRoute = request.nextUrl.pathname === "/api/health";

  if (!user && !demoSession && !isLoginPage && !isHealthRoute) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", request.nextUrl.pathname);

    return NextResponse.redirect(loginUrl);
  }

  if ((user || demoSession) && isLoginPage) {
    const panelUrl = request.nextUrl.clone();
    panelUrl.pathname = "/";
    panelUrl.search = "";

    return NextResponse.redirect(panelUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/v03/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff|woff2|otf)$).*)",
  ],
};
