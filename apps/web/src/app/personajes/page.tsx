import Expedientes from "@/components/personajes/Expedientes";
import { PersonajesDemo } from "@/components/personajes/PersonajesDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

export default async function PersonajesPage() {
  if (await isDemoSessionActive()) return <PersonajesDemo />;
  return <Expedientes />;
}
