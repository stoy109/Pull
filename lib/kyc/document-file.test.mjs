import assert from "node:assert/strict";
import test from "node:test";
import { KYC_SIGNATURE_BYTES, MAX_KYC_FILE_BYTES, inspectKycFile, isTrustedKycObject, safeKycFileName } from "./document-file.ts";

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00];

function file(bytes, type, name = "dokumen") {
  return new File([new Uint8Array(bytes)], name, { type });
}

test("accepts PDF, PNG and JPEG files whose content matches the declared type", async () => {
  for (const [bytes, contentType, extension] of [[PDF, "application/pdf", "pdf"], [PNG, "image/png", "png"], [JPEG, "image/jpeg", "jpg"]]) {
    const upload = file(bytes, contentType);
    assert.deepEqual(await inspectKycFile(upload), { ok: true, file: upload, contentType, extension });
  }
});

test("rejects content disguised behind an allowed declared type", async () => {
  const html = [...new TextEncoder().encode("<html><script>alert(1)</script></html>")];
  assert.deepEqual(await inspectKycFile(file(html, "image/png")), { ok: false, reason: "type" });
  assert.deepEqual(await inspectKycFile(file(PNG, "application/pdf")), { ok: false, reason: "type" });
  assert.deepEqual(await inspectKycFile(file([0x25, 0x50], "application/pdf")), { ok: false, reason: "type" });
});

test("rejects declared types outside the allow-list", async () => {
  assert.deepEqual(await inspectKycFile(file(PNG, "image/svg+xml")), { ok: false, reason: "type" });
  assert.deepEqual(await inspectKycFile(file(PDF, "")), { ok: false, reason: "type" });
});

test("rejects missing, empty and oversized uploads before reading content", async () => {
  assert.deepEqual(await inspectKycFile(null), { ok: false, reason: "size" });
  assert.deepEqual(await inspectKycFile("not-a-file"), { ok: false, reason: "size" });
  assert.deepEqual(await inspectKycFile(file([], "application/pdf")), { ok: false, reason: "size" });
  const oversized = new Uint8Array(MAX_KYC_FILE_BYTES + 1);
  oversized.set(PDF);
  assert.deepEqual(await inspectKycFile(new File([oversized], "big.pdf", { type: "application/pdf" })), { ok: false, reason: "size" });
});

test("file names keep only display-safe characters and are length-capped", () => {
  assert.equal(safeKycFileName("../../KTP <saya>.pdf"), "....KTP saya.pdf");
  assert.equal(safeKycFileName("a".repeat(200)).length, 120);
});

test("trusts a stored object only when its bytes match the type it is served as", () => {
  const head = (bytes) => new Uint8Array(bytes).subarray(0, KYC_SIGNATURE_BYTES);
  assert.equal(isTrustedKycObject(head(PDF), "application/pdf"), true);
  assert.equal(isTrustedKycObject(head(PNG), "image/png"), true);
  assert.equal(isTrustedKycObject(head(JPEG), "image/jpeg; charset=binary"), true);
  assert.equal(isTrustedKycObject(head(PNG), "IMAGE/PNG"), true);
});

test("rejects stored objects uploaded around the server-side check", () => {
  const html = new TextEncoder().encode("<html><script>alert(1)</script>");
  // Direct Storage uploads can declare an allowed type for any content.
  assert.equal(isTrustedKycObject(html, "image/png"), false);
  assert.equal(isTrustedKycObject(new Uint8Array(PDF), "image/png"), false);
  // Correct bytes served under a type outside the allow-list.
  assert.equal(isTrustedKycObject(new Uint8Array(PNG), "text/html"), false);
  assert.equal(isTrustedKycObject(new Uint8Array(PNG), null), false);
  // Truncated reads never pass.
  assert.equal(isTrustedKycObject(new Uint8Array([0x89, 0x50]), "image/png"), false);
});
