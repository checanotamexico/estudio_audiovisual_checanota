"use client";

import { FormEvent, useState } from "react";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { BrandMark } from "@/components/brand/BrandMark";
import { AiTransparencyNotice } from "@/components/brand/AiTransparencyNotice";
import { BRAND_TAGLINE } from "@/lib/brand/tokens";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createSupabaseBrowserClient();

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError("Correo o contraseña incorrectos.");
      setLoading(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#132238] px-6 py-10 text-[#F7F4EE]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#132238]/15 bg-[#F7F4EE] p-8 text-[#2D3748] shadow-2xl"
      >
        <div className="mb-6 border-b border-[#132238]/12 pb-5">
          <BrandMark
            variant="isotipo"
            surface="positivo"
            width={44}
            subtitle="Estudio de Producción"
          />
          <p className="mt-3 text-xs font-medium text-[#2D3748]">
            {BRAND_TAGLINE}
          </p>
        </div>

        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#C2410C]">
          Control D01 · Revisión humana obligatoria
        </p>

        <h1 className="mt-2 font-display text-2xl font-extrabold text-[#132238]">
          Acceso al Estudio
        </h1>

        <p className="mt-2 text-sm text-[#2D3748]">
          Inicia sesión con tu cuenta autorizada para revisar guiones, validar
          QA y firmar episodios.
        </p>

        <label className="mt-6 block text-sm font-semibold text-[#132238]">
          Correo electrónico
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
            className="mt-2 w-full rounded-lg border border-[#132238]/25 bg-white px-3 py-2.5 text-[#132238] outline-none focus:border-[#FF6B2B]"
          />
        </label>

        <label className="mt-4 block text-sm font-semibold text-[#132238]">
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            autoComplete="current-password"
            className="mt-2 w-full rounded-lg border border-[#132238]/25 bg-white px-3 py-2.5 text-[#132238] outline-none focus:border-[#FF6B2B]"
          />
        </label>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-[#2D3748]/30 bg-[#2D3748]/10 p-3 text-sm font-medium text-[#132238]"
          >
            {error}
          </p>
        )}

        {/* Contraste Azul Noche #132238 sobre Naranja Editorial #FF6B2B = 5.63:1 (AA) */}
        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full rounded-lg bg-[#FF6B2B] px-4 py-3 font-display text-sm font-extrabold text-[#132238] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Iniciando sesión..." : "Iniciar sesión"}
        </button>

        {/* Acceso de presentación sin correo ni magic link (solo datos demo locales) */}
        <div className="mt-5 border-t border-[#132238]/12 pt-4">
          <a
            href="/api/demo/enter?next=/"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#132238]/30 bg-[#F7F4EE]/60 px-4 py-2.5 text-xs font-bold text-[#132238]/80 transition hover:border-[#FF6B2B] hover:bg-[#FF6B2B]/10 hover:text-[#C2410C]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Entrar en Modo Demo (Sin correo)
          </a>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-[#2D3748]/55">
            Navega todo el estudio con datos simulados guardados en este
            navegador. No se envían correos ni se accede a datos reales.
          </p>
        </div>
      </form>

      <div className="w-full max-w-md">
        <AiTransparencyNotice compact surface="azul" />
      </div>
    </main>
  );
}
