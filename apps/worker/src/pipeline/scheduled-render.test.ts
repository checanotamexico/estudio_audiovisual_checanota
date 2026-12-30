import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { scheduledRender } from "./scheduled-render.js";

const date = "2026-12-30";
const db = {
  from: () => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: {status:"rendering"} }) }),
    }),
  }),
} as unknown as SupabaseClient;

test("respeta horario CDMX y cambios de calendario", async () => {
  const noon = new Date("2026-12-30T18:00:00Z");
  assert.equal(await scheduledRender(db,date,"12:00",new Date(+noon-1)), "pending_window");
  assert.equal(await scheduledRender(db,date,"12:30",noon), "pending_window");
  assert.equal(await scheduledRender(db,"2026-12-29","12:00",noon), "pending_window");
  assert.equal(await scheduledRender(db,date,"12:00",noon), "not_ready_or_started");
  assert.equal(await scheduledRender(db,date,"12:00",new Date(+noon+900000)), "not_ready_or_started");
});
