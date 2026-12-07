import { randomUUID } from "node:crypto";
import { expect, localClient, test } from "./fixtures";
import { site } from "./local.mjs";

test("KYC rejects invalid bytes and grants access to the submitter and reviewing admin", async ({ actor, request }) => {
  const supplier = await actor("supplier");
  const worker = await actor("pekerja");
  const admin = await actor("admin");
  const page = supplier.page;
  await page.goto("/supplier/store");
  const file = page.locator("input[type=file]");
  const send = page.getByRole("button", { name: "Kirim verifikasi" });
  await file.setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: Buffer.from("Synthetic text") });
  await send.click();
  await expect(page).toHaveURL(/result=validation/);
  const list = () => supplier.client.from("kyc_submissions").select("storage_path").eq("user_id", supplier.id).throwOnError();
  expect((await list()).data).toEqual([]);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  await file.setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: png });
  await send.click();
  await expect(page).toHaveURL(/result=saved/);
  const rows = (await list()).data!;
  expect(rows).toHaveLength(1);
  const path = rows[0].storage_path;
  const own = await supplier.client.storage.from("kyc-documents").download(path);
  expect(own.error).toBeNull();
  expect(Buffer.from(await own.data!.arrayBuffer())).toEqual(png);
  const other = await worker.client.storage.from("kyc-documents").download(path);
  expect(other.data).toBeNull();
  expect(other.error).toBeTruthy();
  await admin.page.goto("/admin/kyc");
  const review = admin.page.locator("article").filter({ hasText: path });
  const href = await review.getByRole("link", { name: /Buka dokumen/ }).getAttribute("href");
  const document = await request.get(href!);
  expect(document.ok()).toBe(true);
  expect(await document.body()).toEqual(png);
});

test("an open notifications page receives its own Realtime event", async ({ actor }) => {
  const owner = await actor("umkm");
  const other = await actor("umkm");
  const page = owner.page;
  const frames: string[] = [];
  const browserErrors: string[] = [];
  page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });
  const subscribed = page.waitForEvent("websocket", ws => ws.url().includes("/realtime/")).then(ws => {
    ws.on("framereceived", frame => frames.push(String(frame.payload).slice(0, 300)));
    return ws.waitForEvent("framereceived", { predicate: frame => String(frame.payload).includes("Subscribed to PostgreSQL"), timeout: 30_000 });
  });
  await page.goto("/dashboard/notifications");
  await subscribed.catch(error => {
    throw new Error([`Realtime never confirmed the subscription: ${error}`, "frames:", ...frames, "console:", ...browserErrors].join("\n"));
  });
  const title = "Fixture notification " + randomUUID().slice(0, 8);
  await localClient(process.env.SUPABASE_SERVICE_ROLE_KEY).from("notifications").insert({
    user_id: owner.id, title, notification_type: "system", body: "Synthetic event",
  }).throwOnError();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  const result = await other.client.from("notifications").select("title").eq("title", title).throwOnError();
  expect(result.data).toEqual([]);
});

test("the saved storefront URL can be opened anonymously and shared as a QR image", async ({ actor, page }) => {
  const owner = await actor("umkm");
  const slug = "fixture-" + randomUUID().slice(0, 8);
  const dashboard = owner.page;
  await dashboard.goto("/dashboard/profile");
  await dashboard.locator("[name=slug]").fill(slug);
  await dashboard.locator("[name=businessName]").fill("Fixture Store");
  await dashboard.locator("[name=storefrontEnabled]").check();
  await dashboard.getByRole("button", { name: "Simpan profil" }).click();
  const link = dashboard.getByRole("link", { name: /Lihat profil publik/ });
  await expect(link).toHaveAttribute("href", "/umkm/" + slug);
  await page.goto("/umkm/" + slug);
  await expect(page.getByRole("heading", { name: "Fixture Store", exact: true })).toBeVisible();
  const qr = dashboard.getByRole("img", { name: /QR Code profil publik/ });
  await expect(qr).toBeVisible();
  // Compare the pixels with a QR generated from the canonical absolute URL.
  const QRCode = await import("qrcode");
  const expected = await QRCode.toDataURL(site + "/umkm/" + slug, { width: 320, margin: 2, errorCorrectionLevel: "H", color: { dark: "#0c4f36", light: "#ffffff" } });
  const actual = await qr.getAttribute("src");
  expect(await dashboard.evaluate(async ([actual, expected]) => {
    async function pixels(src: string) {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d")!.drawImage(img, 0, 0);
      return canvas.toDataURL();
    }
    return (await pixels(actual)) === (await pixels(expected));
  }, [actual!, expected])).toBe(true);
  const download = dashboard.waitForEvent("download");
  await dashboard.getByRole("button", { name: "Unduh QR" }).click();
  expect((await download).suggestedFilename()).toBe("fixture-store-qr.png");
});
