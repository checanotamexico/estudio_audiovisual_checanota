import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import fs from "node:fs";
import { createRequire } from "node:module";
const loadModule = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const js = ts.transpileModule(
    fs.readFileSync(import.meta.dirname + "/../src/" + path, "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  const out = {};
  new Function("exports", "require", js)(
    out,
    (key) => mocks[key] ?? loadModule(key),
  );
  return out;
}
const cast = load("lib/cast.ts");
test("draft, stale write, approval, historical restore, access rules", async () => {
  let role = "admin";
  const payload = {
    ...Object.fromEntries(Object.keys(cast.fields).map((k) => [k, k])),
    assets: [],
    key: "anchor_01",
  };
  const rows = [{ cat: "CAT-01", revision: 1, approved: true, payload }];
  const db = {
    from(table) {
      let filters = {};
      const q = {
        select: () => q,
        eq: (k, v) => {
          filters[k] = v;
          return q;
        },
        limit: () => q,
        order: () => q,
        single: async () => ({
          data:
            table === "profiles"
              ? { role, is_active: true }
              : table === "voice_catalog"
                ? { voice_id: "voice", validated_at: true, is_active: true }
                : rows.findLast((r) =>
                    Object.entries(filters).every(([k, v]) => r[k] === v),
                  ),
        }),
        insert: async (r) => {
          rows.push(r);
          return {};
        },
      };
      return q;
    },
  };
  const { POST } = load("app/api/expedientes/route.ts", {
    "@/lib/cast": cast,
    "@supabase/supabase-js": { createClient: () => db },
    "@/lib/supabase-server": {
      createSupabaseServerClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "test" } } }) },
      }),
    },
  });
  async function send(action, latest, version, name) {
    const body = new FormData();
    for (const [k, v] of Object.entries({
      ...payload,
      action,
      latest,
      reason: "test",
      name,
    }))
      body.set(k, String(v));
    const res = await POST(
      new Request(
        "https://example.org/api/expedientes?cat=CAT-01&version=" + version,
        { method: "POST", headers: { origin: "https://example.org" }, body },
      ),
    );
    return res.status;
  }
  assert.equal(await send("draft", 1, 1, "edited"), 200);
  assert.equal(rows[0].payload.name, "name");
  assert.equal(rows[1].approved, false);
  assert.equal(await send("draft", 1, 1, "stale"), 409);
  assert.equal(await send("approve", 2, 2), 200);
  assert.equal(rows[2].payload.name, "edited");
  assert.equal(rows[2].approved, true);
  assert.equal(await send("draft", 3, 1, "name"), 200);
  assert.equal(rows[3].payload.name, "name");
  assert.equal(await send("archive", 4, 4), 200);
  assert.equal(rows[4].archived, true);
  assert.deepEqual(rows[4].payload, rows[3].payload);
  assert.equal(await send("draft", 5, 5, "invalid"), 409);
  assert.equal(await send("restore", 5, 5), 200);
  assert.equal(rows[5].archived, false);
  assert.equal(rows[5].approved, false);
  role = "viewer";
  assert.equal(await send("archive", 6, 6), 403);
  assert.equal(await send("draft", 3, 3, "no"), 403);
});
test("replacing a file preserves its original and refuses duplicate voices", () => {
  const form = new FormData();
  for (const key of Object.keys(cast.fields)) form.set(key, key);
  const base = { assets: [{ key: "a", kind: "voz" }] },
    asset = { key: "b", kind: "voz" };
  assert.throws(() => cast.nextSheet(base, form, asset));
  form.set("replace", "a");
  assert.equal(cast.nextSheet(base, form, asset).assets[0].key, "b");
  assert.equal(base.assets[0].key, "a");
});
