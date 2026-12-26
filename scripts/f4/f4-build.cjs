const env = require("./f4env.json");
Object.assign(process.env, env, {
  NEXT_TELEMETRY_DISABLED: "1",
  F4_PROVIDER_TEST_SECRET: env.F4_TEST_SECRET,
});
process.chdir("apps/web");
const build = process.argv[2] === "build";
process.argv = [
  process.execPath,
  "next",
  ...(build ? ["build"] : ["start", "-H", "127.0.0.1", "-p", "46104"]),
];
require("../apps/web/node_modules/next/dist/bin/next");
