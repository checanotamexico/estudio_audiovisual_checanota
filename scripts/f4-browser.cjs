// Only the isolated F4 harness. Credentials are generated in ignored dist/ and never logged.
const { chromium } = require("../dist/f4-tools/node_modules/playwright");
const { fs, assert, sql, crypto } = require("../dist/f4-check.cjs");
const env = require("../dist/f4env.json");
const base = "http://127.0.0.1:46103/";
assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, "http://127.0.0.1:46100");
async function session(browser, role) {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 1030 },
  });
  page.setDefaultTimeout(120000);
  const user = require("../dist/f4-" + role + ".json"),
    cookies = [];
  const client =
    require("../apps/web/node_modules/@supabase/ssr").createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { cookies: { getAll: () => [], setAll: (cs) => cookies.push(...cs) } },
    );
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) throw error;
  await page
    .context()
    .addCookies(cookies.map(({ name, value }) => ({ name, value, url: base })));
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.locator(".headline").waitFor();
  return page;
}
const fixture = () => {
  const id = crypto.randomUUID(),
    asset = crypto.randomUUID(),
    render = crypto.randomUUID();
  const hash = crypto
    .createHash("sha256")
    .update(fs.readFileSync("dist/f4video.mp4"))
    .digest("hex");
  return sql(`begin;
 insert into episodes(id,episode_date,status,master_sha256,title) values('${id}',(select max(episode_date)+1 from episodes),'qa_passed','${hash}','Revisión cruzada · Ensayo local');
 insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values('${asset}','${id}','master','finales/ensayo.mp4','${hash}');
 insert into render_jobs(id,episode_id,status,output_asset_id) values('${render}','${id}','succeeded','${asset}');
 insert into qa_results(episode_id,render_job_id,passed) values('${id}','${render}',true);
 select episode_date from episodes where id='${id}';commit;`).trim();
};
async function test() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results = [];
  try {
    const roles = ["guardia", "respaldo"];
    const pages = await Promise.all(
      roles.map((role) => session(browser, role)),
    );
    for (const [index, page] of pages.entries()) {
      const date = fixture(),
        role = roles[index];
      const select = async (p, state) => {
        await p.getByLabel("Fecha de emisión").fill(date);
        await p
          .locator(".headline")
          .filter({ hasText: date })
          .filter({ hasText: state })
          .waitFor();
      };
      await select(page, "QA aprobado");
      const click = (name) =>
        page.getByRole("button", { name, exact: true }).click();
      await click("Aprobar episodio");
      await click("Firmar versión 1");
      await click("Confirmar");
      await page.getByText(/Firma registrada/).waitFor();
      console.log(role, "firma");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator(".headline").waitFor();
      await Promise.all(pages.map((p) => select(p, "Firmado")));
      const hashes = await Promise.all(
        pages.map((p) => p.locator(".screen code").innerText()),
      );
      assert.equal(hashes[0], hashes[1]);
      await page.addStyleTag({ content: "nextjs-portal{display:none}" });
      await page.screenshot({
        path: "docs/f4/" + role + "-firma.png",
        fullPage: true,
      });
      await page.locator("textarea").fill("Control de retención de " + role);
      await click("Retener emisión");
      await page.locator(".headline").filter({ hasText: "Retenido" }).waitFor();
      const other = pages[1 - index];
      await other.getByTitle("Actualizar", { exact: true }).click();
      await other
        .locator(".headline")
        .filter({ hasText: "Retenido" })
        .waitFor();
      assert.equal(await other.getByText(/Firma registrada/).count(), 0);
      results.push({
        role,
        date,
        sameHash: true,
        afterReload: "Firmado",
        afterRefresh: "Retenido",
        signatureRemoved: true,
      });
      fs.writeFileSync(
        "docs/f4/sesiones.json",
        JSON.stringify(results, null, 2),
      );
      console.log(role, "OK");
    }
  } finally {
    await browser.close();
  }
}
test().catch((e) => {
  console.log(e.message.slice(0, 350));
  process.exitCode = 1;
});
