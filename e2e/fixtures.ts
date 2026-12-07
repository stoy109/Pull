import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { api } from "./local.mjs";

export { expect };
export const homes = { umkm: "/dashboard", pekerja: "/worker/dashboard", supplier: "/supplier", admin: "/admin" };
export type Role = keyof typeof homes;
export const password = "Synthetic-Pull-47!";
export const syntheticEmail = () => `pull-${randomUUID()}@example.test`;

export function localClient(key: string | undefined) {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== api || !key) throw new Error("Local E2E credentials required.");
  return createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function account(role: Role) {
  const admin = localClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const email = syntheticEmail();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { role },
    user_metadata: { display_name: "Fixture " + role, business_name: "Fixture Market", headline: "Logistik", onboarding_step: "complete" },
  });
  if (error || !data.user) throw error ?? new Error("Missing test account");
  await admin.from("profiles").update({ role }).eq("id", data.user.id).select("id").single().throwOnError();
  const client = localClient(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  return { id: data.user.id, email, client };
}

export async function login(page: Page, email: string, secret = password) {
  await page.goto("/");
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="password"]').fill(secret);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

type Actor = Awaited<ReturnType<typeof account>> & {
  page: Page;
  state: Awaited<ReturnType<BrowserContext["storageState"]>>;
};
export const test = base.extend<{ actor: (role: Role) => Promise<Actor> }>({
  actor: async ({ browser, baseURL }, provide) => {
    const contexts: BrowserContext[] = [];
    try {
      await provide(async role => {
        const user = await account(role);
        const context = await browser.newContext({ baseURL });
        contexts.push(context);
        const page = await context.newPage();
        await login(page, user.email);
        await expect(page).toHaveURL(homes[role]);
        return { ...user, page, state: await context.storageState() };
      });
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  },
});
