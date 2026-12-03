import "server-only";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getRequiredEnv } from "./env";
import { sanitizeFileName } from "./file-validation";

let cachedClient: S3Client | null = null;

function getR2Client(): S3Client {
  if (cachedClient) return cachedClient;
  const accountId = getRequiredEnv("R2_ACCOUNT_ID");
  const accessKeyId = getRequiredEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = getRequiredEnv("R2_SECRET_ACCESS_KEY");

  cachedClient = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return cachedClient;
}

export async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const bucket = getRequiredEnv("R2_BUCKET");
  const cmd = new PutObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ContentType: params.contentType,
  });
  return getSignedUrl(getR2Client(), cmd, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
}

export async function createPresignedDownloadUrl(params: {
  key: string;
  fileName: string;
  forceAttachment: boolean;
  expiresInSeconds?: number;
}): Promise<string> {
  const bucket = getRequiredEnv("R2_BUCKET");
  const safeName = sanitizeFileName(params.fileName).replace(/["\\;\r\n]/g, "_");
  const disposition = params.forceAttachment
    ? `attachment; filename="${safeName}"`
    : `inline; filename="${safeName}"`;
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ResponseContentDisposition: disposition,
  });
  return getSignedUrl(getR2Client(), cmd, {
    expiresIn: params.expiresInSeconds ?? 120,
  });
}

export async function headR2Object(key: string) {
  const bucket = getRequiredEnv("R2_BUCKET");
  return getR2Client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getR2ObjectBytes(key: string, maxBytes = 65536): Promise<Uint8Array> {
  const bucket = getRequiredEnv("R2_BUCKET");
  const res = await getR2Client().send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      Range: `bytes=0-${Math.max(0, maxBytes - 1)}`,
    })
  );
  if (!res.Body) {
    return new Uint8Array();
  }
  return res.Body.transformToByteArray();
}

export async function copyR2Object(params: {
  sourceKey: string;
  destinationKey: string;
  contentType: string;
}) {
  const bucket = getRequiredEnv("R2_BUCKET");
  const encodedSource = `${bucket}/${params.sourceKey.split("/").map(encodeURIComponent).join("/")}`;
  return getR2Client().send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: encodedSource,
      Key: params.destinationKey,
      ContentType: params.contentType,
      MetadataDirective: "REPLACE",
    })
  );
}

export async function deleteR2Object(key: string) {
  const bucket = getRequiredEnv("R2_BUCKET");
  return getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
