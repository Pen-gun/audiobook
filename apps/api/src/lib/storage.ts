import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const UPLOAD_RULES = {
  cover: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 5_242_880,
    prefix: "covers",
  },
  audio: {
    types: ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg"],
    maxBytes: 524_288_000,
    prefix: "audio",
  },
} as const;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
};

const PUT_EXPIRES_SEC = 900;
const GET_EXPIRES_SEC = 3600;

let client: S3Client | undefined;
let presignClient: S3Client | undefined;

function buildClient(endpoint: string | undefined): S3Client {
  return new S3Client({
    region: process.env.S3_REGION,
    ...(endpoint ? { endpoint } : {}),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    // Newer SDKs add a CRC32 of an empty body to presigned PUTs; break uploads.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
}

// Lazy so importing this module never needs env or network.
/** Server-side operations (head/delete/upload): S3_ENDPOINT, e.g. the compose service name. */
function s3(): S3Client {
  client ??= buildClient(process.env.S3_ENDPOINT || undefined);
  return client;
}

/**
 * Only for getSignedUrl. SigV4 binds the host, so URLs handed to browsers must be
 * signed for the browser-facing endpoint (S3_PRESIGN_ENDPOINT, else S3_ENDPOINT).
 */
function presigner(): S3Client {
  presignClient ??= buildClient(process.env.S3_PRESIGN_ENDPOINT || process.env.S3_ENDPOINT || undefined);
  return presignClient;
}

/** Test-only: the two lazily built clients. */
export function s3ClientsForTest(): { server: S3Client; presign: S3Client } {
  return { server: s3(), presign: presigner() };
}

const bucket = () => process.env.S3_BUCKET!;

export function buildObjectKey(kind: "cover" | "audio", bookId: string, contentType: string): string {
  const rule = UPLOAD_RULES[kind];
  if (!(rule.types as readonly string[]).includes(contentType)) {
    throw new Error(`Content type ${contentType} is not allowed for ${kind}`);
  }
  return `${rule.prefix}/${bookId}/${randomUUID()}.${EXTENSIONS[contentType]}`;
}

export async function presignPut(
  key: string,
  contentType: string,
  sizeBytes: number,
): Promise<{ url: string; expiresAt: string }> {
  const url = await getSignedUrl(
    presigner(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
      ContentLength: sizeBytes,
    }),
    { expiresIn: PUT_EXPIRES_SEC, signableHeaders: new Set(["content-type"]) },
  );
  return { url, expiresAt: new Date(Date.now() + PUT_EXPIRES_SEC * 1000).toISOString() };
}

export async function presignGet(key: string): Promise<{ url: string; expiresAt: string }> {
  const url = await getSignedUrl(presigner(), new GetObjectCommand({ Bucket: bucket(), Key: key }), {
    expiresIn: GET_EXPIRES_SEC,
  });
  return { url, expiresAt: new Date(Date.now() + GET_EXPIRES_SEC * 1000).toISOString() };
}

export function publicCoverUrl(key: string | null): string | null {
  if (!key) return null;
  return `${process.env.S3_PUBLIC_BASE_URL!.replace(/\/+$/, "")}/${key}`;
}

export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch (err) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (e.name === "NotFound" || e.$metadata?.httpStatusCode === 404) return false;
    throw err;
  }
}

export async function deleteObjects(keys: string[]): Promise<{ failed: string[] }> {
  const failed: string[] = [];
  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000);
    try {
      const res = await s3().send(
        new DeleteObjectsCommand({
          Bucket: bucket(),
          Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
        }),
      );
      for (const e of res.Errors ?? []) {
        if (e.Key) failed.push(e.Key);
        console.error("S3 delete failed", e.Key, e.Code, e.Message);
      }
    } catch (err) {
      failed.push(...chunk);
      console.error("S3 delete batch failed", err);
    }
  }
  return { failed };
}

export async function putObjectFromStream(
  key: string,
  body: ReadableStream | Readable,
  contentType: string,
): Promise<void> {
  await new Upload({
    client: s3(),
    params: { Bucket: bucket(), Key: key, Body: body as Readable, ContentType: contentType },
  }).done();
}
