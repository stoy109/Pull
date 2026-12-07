import { randomUUID } from "node:crypto";
import { expect, localClient, test } from "./fixtures";

test("supplier catalog changes feed pool membership, deadline resolution and ordering", async ({ actor }) => {
  test.setTimeout(180_000);
  const supplier = await actor("supplier");
  const owner = await actor("umkm");
  const member = await actor("umkm");
  const admin = localClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const item = "Fixture rice " + randomUUID().slice(0, 8);
  const catalog = supplier.page;
  await catalog.goto("/supplier/products");
  for (const [name, value] of Object.entries({ itemName: item, unit: "kg", unitPrice: "100", stockQuantity: "50", targetDiscount: "10", minimumDiscountQuantity: "4" })) {
    await catalog.locator(`[name=${name}]`).fill(value);
  }
  await catalog.getByRole("button", { name: "Simpan bahan baku" }).click();
  await expect(catalog.getByRole("heading", { name: "Edit bahan baku" })).toBeVisible();
  await catalog.locator("[name=unitPrice]").fill("200");
  await catalog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect.poll(async () => (await supplier.client.from("supplier_offers").select("unit_price").eq("supplier_id", supplier.id).single().throwOnError()).data?.unit_price).toBe(200);
  const offer = (await supplier.client.from("supplier_offers").select("id").eq("supplier_id", supplier.id).single().throwOnError()).data!;
  const page = owner.page;
  await page.goto("/dashboard/pools");
  await page.locator("summary").filter({ hasText: "Buat pool dari katalog" }).click();
  await page.locator("[name=catalogProductId]").selectOption(offer.id);
  await page.locator("[name=district]").fill("Fixture district");
  await page.getByRole("button", { name: "Buat pool", exact: true }).click();
  await expect(page).toHaveURL(/success=pool-created/);
  const pool = (await owner.client.from("pools").select("id,deadline").eq("owner_id", owner.id).single().throwOnError()).data!;
  expect(Date.parse(pool.deadline) - Date.now()).toBeGreaterThan(55 * 60_000);
  await member.page.goto("/dashboard/pools");
  const card = member.page.locator("article").filter({ has: member.page.getByRole("heading", { name: item, exact: true }) });
  await card.locator("[name=quantity]").fill("1");
  await card.getByRole("button", { name: "Gabung pool" }).click();
  await expect(card.getByText(/Kontribusi Anda: 1 kg/)).toBeVisible();
  await card.getByRole("button", { name: "Keluar pool" }).click();
  await expect(member.page).toHaveURL(/success=pool-left/);
  await card.locator("[name=quantity]").fill("4");
  await card.getByRole("button", { name: "Gabung pool" }).click();
  await expect(card.getByText(/Kontribusi Anda: 4 kg/)).toBeVisible();
  await admin.from("pools").update({ deadline: new Date(Date.now() - 1000).toISOString() }).eq("id", pool.id).select("id").single().throwOnError();
  const reviewer = await actor("admin");
  await reviewer.client.rpc("resolve_due_pools").throwOnError();
  const ready = await owner.client.from("pools").select("status,current_quantity").eq("id", pool.id).single().throwOnError();
  expect(ready.data).toMatchObject({ status: "ready", current_quantity: 4 });
  await page.reload();
  await page.locator("article").filter({ has: page.getByRole("heading", { name: item }) }).getByRole("button", { name: /Pesan 4 kg/ }).click();
  await expect(page).toHaveURL(/success=order-created/);
  const order = await supplier.client.from("supplier_orders").select("total,quantity,buyer_id").eq("pool_id", pool.id).single().throwOnError();
  expect(order.data).toMatchObject({ total: 720, quantity: 4, buyer_id: owner.id });
  await catalog.goto("/supplier/transactions");
  await expect(catalog.getByText(item, { exact: false }).first()).toBeVisible();
});

test("job publication, worker application, recruitment, mutual completion and verified rating", async ({ actor }) => {
  const owner = await actor("umkm");
  const worker = await actor("pekerja");
  const title = "Fixture packing " + randomUUID().slice(0, 8);
  const day = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const page = owner.page;
  await page.goto("/dashboard/publish");
  for (const [name, value] of Object.entries({ title, category: "Logistik", district: "QA district", wageAmount: "100000", durationDays: "1", startDate: day, endDate: day, quota: "1", hoursPerDay: "4", description: "Pack synthetic test products." })) {
    await page.locator(`form [name=${name}]`).fill(value);
  }
  await page.locator('button[value=published]').click();
  await expect(page).toHaveURL(/success=job-created/);
  await worker.page.goto("/worker/jobs");
  const listing = worker.page.locator("article").filter({ has: worker.page.getByRole("heading", { name: title, exact: true }) });
  await listing.locator("summary").filter({ hasText: "Lamar lowongan" }).click();
  await listing.locator("[name=message]").fill("Saya siap mengerjakan pekerjaan ini.");
  await listing.getByRole("button", { name: /Simpan lamaran/ }).click();
  await expect(worker.page).toHaveURL(/\/worker\/applications\?notice=application-sent/);
  await page.goto("/dashboard/jobs");
  await page.getByRole("button", { name: "Terima", exact: true }).click();
  await expect(page).toHaveURL(/success=application-accepted/);
  await page.getByRole("button", { name: "Konfirmasi pekerjaan selesai" }).click();
  await expect(page.getByText(/Menunggu konfirmasi pekerja/)).toBeVisible();
  const row = (await worker.client.from("job_applications").select("id,status").eq("worker_id", worker.id).single().throwOnError()).data!;
  expect(row.status).toBe("accepted");
  await worker.client.rpc("confirm_job_completion", { target_application_id: row.id }).throwOnError();
  await page.reload();
  await page.locator("details").filter({ has: page.locator("select[name=score]") }).locator("summary").click();
  await page.locator("[name=review]").fill("Fixture work completed");
  await page.getByRole("button", { name: "Kirim rating" }).click();
  await expect(page.getByText("Rating telah dikirim")).toBeVisible();
});
