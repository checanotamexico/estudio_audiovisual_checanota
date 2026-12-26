import type { NextConfig } from "next";

if (process.env.VERCEL_ENV === "preview") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!url || new URL(url).hostname === "hxcijrfvdxfiziwfpdrl.supabase.co"
      || !bucket || bucket === "michinoticiero-prod") {
    throw new Error("Preview requiere Supabase y R2 de staging separados");
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: false,
  partialPrefetching: false,
};

export default nextConfig;
