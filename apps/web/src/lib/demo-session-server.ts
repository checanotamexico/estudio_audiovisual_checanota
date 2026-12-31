import { cookies } from "next/headers";
import {
  DEMO_SESSION_COOKIE,
  isDemoSessionValue,
} from "@/lib/demo-auth";

/**
 * Lee la cookie de sesión demo desde un Server Component / Route Handler.
 * No usar en middleware (ahí se lee directamente de request.cookies).
 */
export async function isDemoSessionActive(): Promise<boolean> {
  const store = await cookies();
  return isDemoSessionValue(store.get(DEMO_SESSION_COOKIE)?.value);
}
