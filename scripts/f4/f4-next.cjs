const env = require("./f4env.json");
Object.assign(process.env, env, {
  NEXT_TELEMETRY_DISABLED: "1",
  F4_PROVIDER_TEST_SECRET: env.F4_TEST_SECRET,
});
process.chdir("apps/web");
process.argv = [
  process.execPath,
  "next",
  "dev",
  "-H",
  "127.0.0.1",
  "-p",
  "46103",
];
require("../apps/web/node_modules/next/dist/bin/next");
