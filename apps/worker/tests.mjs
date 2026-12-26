import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const integration = process.argv[2] === "integration";
const external = /(?:^|[\\/])(elevenlabs|persistence|trigger-guard|r2|pilot-suite)\.test\.ts$/;
const files = readdirSync("src", {recursive:true}).filter(file => file.endsWith(".test.ts"));
if (!integration) console.warn("OMITIDAS en unitarias (npm run test:integration):", files.filter(file=>external.test(file)));
if (integration && process.env.F1_ISOLATED !== "yes") {
  throw Error("Integración omitida. Se requiere F1_ISOLATED=yes y credenciales de pruebas aisladas.");
}
const selected = files.filter(file=>external.test(file)===integration).map(file=>"src/"+file);
if (!selected.length) throw Error("Suite vacía");
const env = {...process.env, DOTENV_CONFIG_PATH:integration?".env.test":".env.unit-disabled"};
if (!integration) {
  for (const key of Object.keys(env)) {
    if (/^(WHATSAPP_|RESEND_|REPORT_|SUPABASE_|R2_|ELEVENLABS_|GEMINI_)/i.test(key)) delete env[key];
  }
}
const result = spawnSync(process.execPath, ["--import","tsx","--test",...selected], {
  stdio:"inherit", env
});
process.exitCode = result.status ?? 1;
