const { execFileSync: x } = require("node:child_process"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const secret = crypto.randomBytes(36).toString("hex");
const master = process.argv.includes("--master");
const network = master ? "checa-master" : "checa-f4";
const endpoint = master ? "http://127.0.0.1:46200" : "http://127.0.0.1:46100";
if (master) fs.mkdirSync("dist/f4-master", {recursive:true});
const docker = (...args) => x("docker", args, { encoding: "utf8" });
const jwt = (role) => {
  let data = [
    { alg: "HS256", typ: "JWT" },
    { role, exp: Math.floor(Date.now() / 1000) + 86400 },
  ]
    .map((o) => Buffer.from(JSON.stringify(o)).toString("base64url"))
    .join(".");
  return (
    data +
    "." +
    crypto.createHmac("sha256", secret).update(data).digest("base64url")
  );
};
fs.writeFileSync(
  master ? "dist/f4-master/env.json" : "dist/f4env.json",
  JSON.stringify({
    NEXT_PUBLIC_SUPABASE_URL: endpoint,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("anon"),
    SUPABASE_SERVICE_ROLE_KEY: jwt("service_role"),
    R2_ENDPOINT: endpoint,
    R2_ACCESS_KEY_ID: "local",
    R2_SECRET_ACCESS_KEY: crypto.randomBytes(32).toString("hex"),
    R2_BUCKET_NAME: "f4-local",
    F4_WORKER_SECRET: secret,
    F4_TEST_SECRET: secret,
  }), master ? {flag:"wx"} : {},
);
docker(
  "exec",
  network+"-db",
  "psql",
  "-U",
  "postgres",
  "-c",
  "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create role supabase_auth_admin login superuser; alter role supabase_auth_admin set search_path=auth,public;",
);
for (const [name, port, args, img] of [
  [
    "auth",
    "46101:9999",
    [
      "GOTRUE_API_HOST=0.0.0.0",
      "PORT=9999",
      "GOTRUE_API_PORT=9999",
      "API_EXTERNAL_URL=http://127.0.0.1:46100",
      "GOTRUE_SITE_URL=http://127.0.0.1:46103",
      "GOTRUE_DB_DRIVER=postgres",
      "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin@checa-f4-db:5432/postgres?sslmode=disable",
      "GOTRUE_JWT_SECRET=" + secret,
      "GOTRUE_JWT_AUD=authenticated",
      "GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated",
      "GOTRUE_MAILER_AUTOCONFIRM=true",
      "GOTRUE_EXTERNAL_EMAIL_ENABLED=true",
    ],
    "gotrue:v2.199.0",
  ],
  [
    "rest",
    "46102:3000",
    [
      "PGRST_DB_URI=postgres://postgres@checa-f4-db:5432/postgres",
      "PGRST_JWT_SECRET=" + secret,
      "PGRST_DB_ANON_ROLE=anon",
    ],
    "postgrest:v14.14",
  ],
]) {
  docker(
    "run",
    "--network",
    network,
    "--name",
    network+"-" + name,
    ...(master ? [] : ["-p", "127.0.0.1:" + port]),
    "-d",
    ...args.flatMap((a) => ["-e", master ? a.replace("checa-f4-db","checa-master-db").replace("127.0.0.1:4610","127.0.0.1:4620") : a]),
    "public.ecr.aws/supabase/" + img,
  );
}
