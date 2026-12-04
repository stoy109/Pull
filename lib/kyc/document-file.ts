/**
 * Shared validation for KYC document uploads (worker and supplier).
 *
 * The browser-declared `File.type` and the storage bucket's
 * `allowed_mime_types` both trust whatever Content-Type the client sends, so a
 * file of any content could be stored as "image/png" and later opened by an
 * admin reviewer. Checking the leading bytes ensures the stored object really
 * is the PDF, JPEG or PNG it claims to be.
 */

export const KYC_BUCKET = "kyc-documents";

/** Mirrors `file_size_limit` on the `kyc-documents` bucket. */
export const MAX_KYC_FILE_BYTES = 850_000;

type KycFileKind = {
  contentType: string;
  extension: string;
  signature: readonly number[];
};

const KYC_FILE_KINDS: readonly KycFileKind[] = [
  { contentType: "application/pdf", extension: "pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { contentType: "image/jpeg", extension: "jpg", signature: [0xff, 0xd8, 0xff] },
  { contentType: "image/png", extension: "png", signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

const SIGNATURE_BYTES = Math.max(...KYC_FILE_KINDS.map((kind) => kind.signature.length));

export type KycFileCheck =
  | { ok: true; file: File; contentType: string; extension: string }
  | { ok: false; reason: "size" | "type" };

function startsWith(bytes: Uint8Array, signature: readonly number[]) {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);
}

/**
 * Accepts a file only when its declared type is allowed, its size is within
 * the bucket limit, and its content starts with the matching file signature.
 */
export async function inspectKycFile(file: unknown): Promise<KycFileCheck> {
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_KYC_FILE_BYTES) {
    return { ok: false, reason: "size" };
  }

  const kind = KYC_FILE_KINDS.find((candidate) => candidate.contentType === file.type);
  if (!kind) return { ok: false, reason: "type" };

  const head = new Uint8Array(await file.slice(0, SIGNATURE_BYTES).arrayBuffer());
  if (!startsWith(head, kind.signature)) return { ok: false, reason: "type" };

  return { ok: true, file, contentType: kind.contentType, extension: kind.extension };
}

/** Number of leading bytes needed to recognise every accepted file kind. */
export const KYC_SIGNATURE_BYTES = SIGNATURE_BYTES;

/**
 * Checks a stored KYC object before an administrator opens or approves it.
 *
 * Users can write to their own folder in the bucket directly with the
 * Storage API, bypassing `inspectKycFile`, and the bucket only checks the
 * Content-Type they declare. The object is trusted only when its leading
 * bytes match an accepted kind and the Content-Type it is served with is that
 * same kind, so the browser cannot be handed something else under a PDF or
 * image label.
 */
export function isTrustedKycObject(head: Uint8Array, servedContentType: string | null) {
  const contentType = servedContentType?.split(";")[0]?.trim().toLowerCase();
  const kind = KYC_FILE_KINDS.find((candidate) => candidate.contentType === contentType);
  return Boolean(kind && startsWith(head, kind.signature));
}

/** Keeps a display-safe subset of the client-supplied file name. */
export function safeKycFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._ -]/g, "").slice(0, 120);
}
