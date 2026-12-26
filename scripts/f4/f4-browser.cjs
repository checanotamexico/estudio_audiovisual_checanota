const { chromium } = require("./f4-tools/node_modules/playwright");
const fs = require("fs");
async function run() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    fs.mkdirSync("docs/f4", { recursive: true });
    const account = process.argv[2] || "guardia",
      user = require("./f4-" + account + ".json");
    const date = process.argv[3],
      label = date ? "qa-bloqueado" : account;
    const page = await browser.newPage({
      viewport: { width: 1360, height: 1030 },
    });
    page.setDefaultTimeout(160000);
    page.on("pageerror", (e) => console.log(e.message.slice(0, 130)));
    page.on("response", (r) => {
      if (r.url().includes("/api/v1")) console.log(r.status());
    });
    const env = require("./f4env.json");
    const cookies = [];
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
      .addCookies(
        cookies.map(({ name, value }) => ({
          name,
          value,
          url: "http://127.0.0.1:46103/",
        })),
      );
    await page.goto("http://127.0.0.1:46103/", {
      waitUntil: "domcontentloaded",
    });
    console.log(page.url().split("?")[0]);
    await page.locator(".headline").waitFor();
    await page.addStyleTag({ content: "nextjs-portal{display:none}" });
    await page.waitForTimeout(1900);
    console.log((await page.innerText(".headline")).slice(-70));
    if (date) {
      await page.getByLabel("Fecha de emisión").fill(date);
      await page.getByText("Ir al segundo 2").waitFor();
      await page
        .locator("video")
        .evaluate(
          (v) =>
            v.readyState > 0 ||
            new Promise((resolve) =>
              v.addEventListener("loadedmetadata", resolve, { once: true }),
            ),
        );
      await page.getByText("Ir al segundo 2").click();
      await page.waitForFunction(
        () => {
          const video = document.querySelector("video");
          return video.currentTime === 2 && !video.seeking && video.readyState >= 2;
        },
      );
      await page.waitForTimeout(800);
      await page.screenshot({
        path: "docs/f4/" + label + ".png",
        fullPage: true,
      });
      return;
    }
    await page.screenshot({
      path: "docs/f4/" + account + ".png",
      fullPage: true,
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".headline").waitFor();
    await page.addStyleTag({ content: "nextjs-portal{display:none}" });
    await page.getByRole("button", { name: "Historial", exact: true }).click();
    await page.screenshot({
      path: "docs/f4/" + account + "-historial.png",
      fullPage: true,
    });
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.log(e.message.slice(0, 240));
  process.exitCode = 1;
});
