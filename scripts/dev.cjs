const { existsSync } = require("node:fs");
const { execFileSync, spawn } = require("node:child_process");
const { createConnection } = require("node:net");

function listening(port) {
  return new Promise((resolve) => {
    const socket = createConnection(port, "127.0.0.1");
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}

async function start() {
  if (!existsSync("apps/web/node_modules/next/package.json")) {
    throw Error("Faltan dependencias. Ejecuta npm --prefix apps/web ci.");
  }
  if (!existsSync("dist/f4-master/env.json")) {
    execFileSync(process.execPath, [process.env.npm_execpath, "--prefix", "apps/web", "run", "dev", "--", ...process.argv.slice(2)], {stdio:"inherit"});
    return;
  }
  for (const name of ["checa-master-db", "checa-master-auth", "checa-master-rest"]) {
    const state = execFileSync("docker", ["inspect", "--format", "{{.HostConfig.NetworkMode}} {{.State.Running}}", name], {encoding:"utf8"}).trim();
    if (state === "checa-master false") execFileSync("docker", ["start", name]);
    else if (state !== "checa-master true") throw Error("Red inesperada para " + name);
  }
  if (!(await listening(46200))) {
    const proxy = spawn(process.execPath, ["scripts/f4/f4-proxy.cjs", "--master"], {stdio:"inherit"});
    process.once("exit", () => proxy.kill());
    for (let i = 0; i < 100 && !(await listening(46200)); i++) {
      if (proxy.exitCode !== null) throw Error("El proxy local no pudo iniciar.");
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    if (!(await listening(46200))) throw Error("El proxy local no responde.");
  }
  console.log("Panel F4 con maestro F3 · http://127.0.0.1:46203/");
  if (!(await listening(46203))) require("./f4/master-panel.cjs");
}

start().catch(error => {
  console.error(error.message);
  process.exit(1);
});
