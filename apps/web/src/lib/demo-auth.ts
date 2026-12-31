/**
 * Modo Demo sin correo / magic link.
 * -----------------------------------
 * Bandera de presentación: una cookie no sensible habilita la navegación por
 * todo el estudio con un perfil operador ficticio. No sustituye a Supabase
 * Auth ni otorga acceso a datos reales: las páginas operan con datos demo
 * locales. El middleware y el layout la usan solo para renderizar el shell.
 */

export const DEMO_SESSION_COOKIE = "checanota_demo_session";
export const DEMO_SESSION_VALUE = "1";

export const DEMO_USER = {
  id: "demo-operator",
  email: "operador.demo@checanota.mx",
  fullName: "Operador Demo",
  initials: "OD",
  role: "admin" as const,
};

export function isDemoSessionValue(value: string | undefined | null): boolean {
  return value === DEMO_SESSION_VALUE;
}
