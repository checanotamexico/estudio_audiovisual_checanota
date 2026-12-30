import { createHash } from "node:crypto";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";

export type HeadDeleteConfirmation = {
  deletedConfirmed: boolean;
  headHttpStatus: number | null;
  headErrorCode: string | null;
};

/**
 * Confirma borrado en R2 ÚNICAMENTE ante una respuesta HTTP 404 (NotFound / NoSuchKey)
 * de HeadObjectCommand.
 * Errores HTTP 403, 500, timeouts o fallos de red JAMÁS se consideran confirmación de borrado.
 */
export async function confirmDeletedViaHeadObject(
  s3: Pick<S3Client, "send">,
  bucket: string,
  key: string,
): Promise<HeadDeleteConfirmation> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    // Si HeadObject responde 200 OK, el objeto sigue existiendo
    return {
      deletedConfirmed: false,
      headHttpStatus: 200,
      headErrorCode: "OBJECT_STILL_EXISTS",
    };
  } catch (err: unknown) {
    const e = err as {
      name?: string;
      Code?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const status =
      typeof e?.$metadata?.httpStatusCode === "number"
        ? e.$metadata.httpStatusCode
        : null;
    const code = e?.Code || e?.code || e?.name || "UNKNOWN_ERROR";

    // Regla estricta: SOLO HTTP 404 explícito confirma borrado
    const isStrict404 = status === 404;

    return {
      deletedConfirmed: isStrict404,
      headHttpStatus: status,
      headErrorCode: code,
    };
  }
}

export type R2IntegrityRunResult = {
  ok: boolean;
  passed: boolean;
  verifiedAt: string;
  mechanism: string;
  bucket: string;
  objectKey: string;
  sha256OriginalV1: string;
  sha256AlteredV2: string;
  verifiedV1BeforeTamper: boolean;
  rejectedV1After1ByteTamper: boolean;
  verifiedV2AfterTamper: boolean;
  deletedConfirmed: boolean;
  headHttpStatusAfterDelete: number | null;
  headErrorCodeAfterDelete: string | null;
};

/**
 * Ejecuta la prueba real de integridad en R2 staging usando el verificador productivo
 * `verifyMaster`, modificando exactamente 1 byte y confirmando borrado estricto HTTP 404.
 */
export async function runR2StagingIntegrityCheck(params: {
  s3: Pick<S3Client, "send">;
  bucket: string;
  verifyMasterFn: (key: string, expectedSha256: string) => Promise<boolean>;
  objectKey?: string;
}): Promise<R2IntegrityRunResult> {
  if (params.bucket !== "michinoticiero-staging") {
    throw new Error(`FORBIDDEN_BUCKET: ${params.bucket}`);
  }

  const objectKey =
    params.objectKey ??
    `finales/verificacion/d01-verify-master-${Date.now()}.bin`;
  const payloadV1 = Buffer.from("michinoticiero-staging-master-v1-integro", "utf8");
  const payloadV2 = Buffer.from("michinoticiero-staging-master-v2-integro", "utf8"); // Exactamente 1 byte diferente ('1' -> '2')
  const shaV1 = createHash("sha256").update(payloadV1).digest("hex");
  const shaV2 = createHash("sha256").update(payloadV2).digest("hex");

  let verifiedV1BeforeTamper = false;
  let rejectedV1After1ByteTamper = false;
  let verifiedV2AfterTamper = false;
  let deleteCheck: HeadDeleteConfirmation = {
    deletedConfirmed: false,
    headHttpStatus: null,
    headErrorCode: "NOT_EXECUTED",
  };

  try {
    await params.s3.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: objectKey,
        Body: payloadV1,
        ContentType: "application/octet-stream",
      }),
    );
    verifiedV1BeforeTamper = await params.verifyMasterFn(objectKey, shaV1);

    await params.s3.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: objectKey,
        Body: payloadV2,
        ContentType: "application/octet-stream",
      }),
    );
    const v1AfterTamper = await params.verifyMasterFn(objectKey, shaV1);
    rejectedV1After1ByteTamper = v1AfterTamper === false;
    verifiedV2AfterTamper = await params.verifyMasterFn(objectKey, shaV2);
  } finally {
    try {
      await params.s3.send(
        new DeleteObjectCommand({ Bucket: params.bucket, Key: objectKey }),
      );
    } catch {
      // Si DeleteObject falla, HeadObject confirmará que no fue borrado (deletedConfirmed=false)
    }
    deleteCheck = await confirmDeletedViaHeadObject(
      params.s3,
      params.bucket,
      objectKey,
    );
  }

  const passed =
    verifiedV1BeforeTamper &&
    rejectedV1After1ByteTamper &&
    verifiedV2AfterTamper &&
    deleteCheck.deletedConfirmed &&
    deleteCheck.headHttpStatus === 404;

  return {
    ok: passed,
    passed,
    verifiedAt: new Date().toISOString(),
    mechanism: "apps/web/src/lib/master.ts#verifyMaster",
    bucket: params.bucket,
    objectKey,
    sha256OriginalV1: shaV1,
    sha256AlteredV2: shaV2,
    verifiedV1BeforeTamper,
    rejectedV1After1ByteTamper,
    verifiedV2AfterTamper,
    deletedConfirmed: deleteCheck.deletedConfirmed,
    headHttpStatusAfterDelete: deleteCheck.headHttpStatus,
    headErrorCodeAfterDelete: deleteCheck.headErrorCode,
  };
}
