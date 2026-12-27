const fs = require("fs"),
  x = require("child_process").execFileSync;
const sql = (input) =>
  x(
    "docker",
    [
      "exec",
      "-i",
      process.argv.includes("--master") ? "checa-master-db" : "checa-f4-db",
      "psql",
      "-U",
      "postgres",
      "-XAtq",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input, encoding: "utf8" },
  );
module.exports = sql;
if (require.main === module) {
  const files = fs
    .readdirSync("supabase/migrations")
    .filter(
      (f) =>
        f.endsWith(".sql") &&
        (!f.startsWith("20") ||
          /fase1_|enforce_release|fase2_|panel_operations/.test(f)),
    )
    .sort();
  console.log(
    sql(
      "begin; create or replace function auth.uid() returns uuid language sql as 'select null::uuid';\n" +
        files
          .map((f) =>
            fs.readFileSync("supabase/migrations/" + f, "utf8").trimStart(),
          )
          .join("\n") +
        "\nnotify pgrst,'reload schema';commit;",
    ),
  );
}
