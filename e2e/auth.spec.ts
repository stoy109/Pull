import type { APIRequestContext, Page } from "@playwright/test";
import { account, expect, homes, login, password, syntheticEmail, test, type Role } from "./fixtures";
import { api, site } from "./local.mjs";

const workspaceRoutes: Record<Role, string[]> = {
  umkm: ["/dashboard", "/dashboard/pools", "/dashboard/jobs", "/dashboard/publish", "/dashboard/profile", "/dashboard/trust", "/dashboard/activity", "/dashboard/settings", "/dashboard/notifications"],
  pekerja: ["/worker/dashboard", "/worker/jobs", "/worker/applications", "/worker/profile", "/worker/trust", "/worker/notifications", "/worker/settings"],
  supplier: ["/supplier", ...["products", "demands", "offers", "transactions", "finance", "insights", "store", "profile", "settings", "notifications"].map(path => "/supplier/" + path)],
  admin: ["/admin", ...["users", "kyc", "metrics", "impact", "activity"].map(path => "/admin/" + path)],
};

// Old supplier paths that redirect to their current page.
const aliases: Record<string, string> = { "/supplier/demands": "/supplier", "/supplier/profile": "/supplier/store" };

for (const role of Object.keys(homes) as Role[]) {
  test(`${role} session survives reuse and redirects other roles' routes`, async ({ actor, browser }) => {
    test.setTimeout(180_000);
    const user = await actor(role);
    const context = await browser.newContext({ baseURL: site, storageState: user.state });
    try {
      const page = await context.newPage();
      const violations: string[] = [];
      await page.exposeFunction("reportPolicyIssue", (directive: string) => violations.push(directive));
      await page.addInitScript(() => document.addEventListener("securitypolicyviolation", event => {
        const recorder = window as unknown as { reportPolicyIssue: (directive: string) => void };
        recorder.reportPolicyIssue(event.effectiveDirective + " " + event.blockedURI);
      }));
      for (const path of workspaceRoutes[role]) {
        const response = await page.goto(path);
        expect(response?.ok(), path).toBe(true);
        expect(response?.headers()["content-security-policy"], path).toContain(api);
        await expect(page).toHaveURL(aliases[path] ?? path);
        await expect(page.getByRole("heading").first()).toBeVisible();
        await expect(page.getByRole("button", { name: "Coba lagi", exact: true })).toHaveCount(0);
      }
      await page.setViewportSize({ width: 393, height: 851 });
      await page.goto(homes[role]);
      await expect(page.getByRole("heading").first()).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const other of Object.keys(homes) as Role[]) {
        if (other === role) continue;
        await page.goto(homes[other]);
        await expect(page).toHaveURL(homes[role]);
      }
      expect(violations).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

test("pending login disables resubmission and a rejected password can be corrected", async ({ page }) => {
  const user = await account("umkm");
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(site + "/", async route => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });
  await login(page, user.email, "incorrect-password");
  try {
    await expect(page.getByRole("button", { name: "Memproses..." })).toBeDisabled();
  } finally { release(); }
  await expect(page.getByText("Email atau kata sandi belum sesuai.")).toBeVisible();
  await page.locator('[name=password]').fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL("/dashboard");
});

async function verifyMail(page: Page, request: APIRequestContext, email: string, subject: string) {
  const mail = "http://127.0.0.1:55424/api/v1";
  const address = email.split("@")[0];
  let id = "";
  await expect.poll(async () => {
    const result = await request.get(mail + "/search", { params: { query: "to:" + email } });
    expect(result.ok()).toBe(true);
    const { messages } = await result.json() as { messages: { ID: string; Subject: string; To: { Address: string }[] }[] };
    id = messages.find(m => m.Subject === subject && m.To.some(to => to.Address === email))?.ID ?? "";
    return Boolean(id);
  }, { message: "Wait for " + subject + " in the dedicated local mailbox " + address }).toBe(true);
  const response = await request.get(mail + "/message/" + id);
  const message = await response.json();
  const code = (message.Text || message.HTML).match(/Pull local test code:\s*(\d{6,8})/i)?.[1];
  expect(code).toBeTruthy();
  const form = page.locator("form").filter({ has: page.locator("[name=token]") });
  await form.locator("[name=token]").fill(code);
  await form.locator("button[type=submit]").click();
}

test("register, confirm email, complete onboarding, log out and recover the account", async ({ page, request }) => {
  const email = syntheticEmail();
  await page.goto("/register");
  await page.locator("[name=fullName]").fill("Fixture Owner");
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  await page.locator("[name=agreeTerms]").check();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page).toHaveURL(/\/verify-email\?/);
  await verifyMail(page, request, email, "Pull test signup");
  await page.locator('a[href="/onboarding/pilih-peran"]').click();
  await page.getByRole("button", { name: /UMKM/i }).click();
  await page.getByRole("button", { name: /Lanjutkan/ }).click();
  await page.locator("[name=displayName]").fill("Fixture Owner");
  await page.locator("[name=businessName]").fill("Fixture Shop");
  await page.locator("[name=headline]").selectOption({ index: 1 });
  await page.locator("[name=phoneDigits]").fill("81100000001");
  await page.locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\/onboarding\/berhasil/);
  await page.locator("form button").click();
  await expect(page).toHaveURL("/dashboard");
  await page.goto("/dashboard/settings");
  await page.getByRole("button", { name: /keluar/i }).last().click();
  await expect(page).toHaveURL("/");
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/");
  await page.goto("/forgot-password");
  await page.locator("[name=email]").fill(email);
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/verify-reset\?/);
  await verifyMail(page, request, email, "Pull test recovery");
  const changed = password + "Changed";
  await page.locator("[name=password]").fill(changed);
  await page.locator("[name=confirmPassword]").fill(changed);
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL("/reset-success");
  await page.context().clearCookies();
  await login(page, email, changed);
  await expect(page).toHaveURL("/dashboard");
});
