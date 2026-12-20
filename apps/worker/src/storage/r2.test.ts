import "dotenv/config";
import { randomUUID } from "node:crypto";
import { deleteObject, putObject } from "./r2.js";

async function main() {
  const key = `intermedios/test-${randomUUID()}.txt`;

  try {
    await putObject(key, "Prueba R2 El Michinoticiero", "text/plain");
    console.log("TEST PASSED: objeto subido a R2");
  } finally {
    await deleteObject(key);
    console.log("TEST PASSED: objeto temporal eliminado");
  }
}

main().catch((error: unknown) => {
  console.error("TEST FAILED: R2 no respondió correctamente");
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});