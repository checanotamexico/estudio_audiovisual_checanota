import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function loadR2IntegrityModule() {
  const source = readFileSync("src/lib/r2-staging-integrity.ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  const awsMocks = {
    PutObjectCommand: class {
      constructor(input) {
        this.name = "PutObjectCommand";
        this.input = input;
      }
    },
    DeleteObjectCommand: class {
      constructor(input) {
        this.name = "DeleteObjectCommand";
        this.input = input;
      }
    },
    HeadObjectCommand: class {
      constructor(input) {
        this.name = "HeadObjectCommand";
        this.input = input;
      }
    },
  };
  Function("exports", "require", outputText)(exports, (mod) => {
    if (mod === "node:crypto") return { createHash };
    if (mod === "@aws-sdk/client-s3") return awsMocks;
    throw new Error(`Unexpected require: ${mod}`);
  });
  return exports;
}

const mod = loadR2IntegrityModule();

test("R2 HeadObject: solo HTTP 404 confirma borrado", async () => {
  const s3NotFound = {
    async send() {
      const err = new Error("NotFound");
      err.name = "NotFound";
      err.$metadata = { httpStatusCode: 404 };
      throw err;
    },
  };
  const res = await mod.confirmDeletedViaHeadObject(
    s3NotFound,
    "michinoticiero-staging",
    "finales/verificacion/test.bin",
  );
  assert.equal(res.deletedConfirmed, true);
  assert.equal(res.headHttpStatus, 404);
});

test("R2 HeadObject NEGATIVA: HTTP 403 NO confirma borrado", async () => {
  const s3Forbidden = {
    async send() {
      const err = new Error("AccessDenied");
      err.name = "AccessDenied";
      err.$metadata = { httpStatusCode: 403 };
      throw err;
    },
  };
  const res = await mod.confirmDeletedViaHeadObject(
    s3Forbidden,
    "michinoticiero-staging",
    "finales/verificacion/test.bin",
  );
  assert.equal(res.deletedConfirmed, false);
  assert.equal(res.headHttpStatus, 403);
});

test("R2 HeadObject NEGATIVA: HTTP 500 NO confirma borrado", async () => {
  const s3ServerErr = {
    async send() {
      const err = new Error("InternalError");
      err.name = "InternalError";
      err.$metadata = { httpStatusCode: 500 };
      throw err;
    },
  };
  const res = await mod.confirmDeletedViaHeadObject(
    s3ServerErr,
    "michinoticiero-staging",
    "finales/verificacion/test.bin",
  );
  assert.equal(res.deletedConfirmed, false);
  assert.equal(res.headHttpStatus, 500);
});

test("R2 HeadObject NEGATIVA: timeout / error de conexión NO confirma borrado", async () => {
  const s3Timeout = {
    async send() {
      const err = new Error("connect ETIMEDOUT");
      err.code = "ETIMEDOUT";
      throw err;
    },
  };
  const res = await mod.confirmDeletedViaHeadObject(
    s3Timeout,
    "michinoticiero-staging",
    "finales/verificacion/test.bin",
  );
  assert.equal(res.deletedConfirmed, false);
  assert.equal(res.headHttpStatus, null);
  assert.equal(res.headErrorCode, "ETIMEDOUT");
});

test("R2 HeadObject NEGATIVA: 200 OK (objeto aún existe) NO confirma borrado", async () => {
  const s3StillThere = {
    async send() {
      return { ContentLength: 40 };
    },
  };
  const res = await mod.confirmDeletedViaHeadObject(
    s3StillThere,
    "michinoticiero-staging",
    "finales/verificacion/test.bin",
  );
  assert.equal(res.deletedConfirmed, false);
  assert.equal(res.headHttpStatus, 200);
});

test("runR2StagingIntegrityCheck: rechaza bucket distinto a michinoticiero-staging", async () => {
  await assert.rejects(
    () =>
      mod.runR2StagingIntegrityCheck({
        s3: { async send() {} },
        bucket: "michinoticiero-prod",
        verifyMasterFn: async () => true,
      }),
    /FORBIDDEN_BUCKET/,
  );
});

test("runR2StagingIntegrityCheck: falla si HeadObject tras borrado devuelve 403 en vez de 404", async () => {
  const store = new Map();
  const s3 = {
    async send(cmd) {
      if (cmd.name === "PutObjectCommand") {
        store.set(cmd.input.Key, cmd.input.Body);
        return {};
      }
      if (cmd.name === "DeleteObjectCommand") {
        store.delete(cmd.input.Key);
        return {};
      }
      if (cmd.name === "HeadObjectCommand") {
        const err = new Error("Forbidden");
        err.name = "AccessDenied";
        err.$metadata = { httpStatusCode: 403 };
        throw err;
      }
      return {};
    },
  };
  const verifyMasterFn = async (key, expected) => {
    const buf = store.get(key);
    if (!buf) return false;
    return createHash("sha256").update(buf).digest("hex") === expected;
  };
  const res = await mod.runR2StagingIntegrityCheck({
    s3,
    bucket: "michinoticiero-staging",
    verifyMasterFn,
  });
  assert.equal(res.verifiedV1BeforeTamper, true);
  assert.equal(res.rejectedV1After1ByteTamper, true);
  assert.equal(res.verifiedV2AfterTamper, true);
  assert.equal(res.deletedConfirmed, false);
  assert.equal(res.headHttpStatusAfterDelete, 403);
  assert.equal(res.passed, false);
});
