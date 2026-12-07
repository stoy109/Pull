import { redirect } from "next/navigation";
import { getWorkerWorkspace } from "@/features/worker-core/data";
import { parseWorkerFilters } from "@/features/worker-core/filters";
import type { WorkerPage } from "@/features/worker-core/types";
import { WorkerPageContent } from "@/features/worker-core/worker-pages";
import { WorkerAppShell } from "@/features/worker-dashboard/components/app-shell";

type SearchValue = string | string[] | undefined;

const PAGES: readonly WorkerPage[] = [
  "dashboard",
  "jobs",
  "applications",
  "profile",
  "trust",
  "notifications",
  "help",
  "settings",
];

/** Pages that accept a trailing id or section (/worker/jobs/:id, /worker/settings/*). */
const NESTED: ReadonlySet<WorkerPage> = new Set(["jobs", "applications", "settings"]);

function resolvePage(slug: string[] | undefined): WorkerPage | null {
  const [first, ...rest] = slug ?? [];
  const page = PAGES.find((candidate) => candidate === first);
  if (!page) return null;
  if (rest.length && (!NESTED.has(page) || (page !== "settings" && rest.length > 1))) return null;
  return page;
}

export default async function WorkerWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, SearchValue>>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (slug?.[0] === "activity") redirect("/worker/notifications");
  const page = resolvePage(slug);
  if (!page) redirect("/worker/dashboard");

  const filters = parseWorkerFilters(query);
  const workspace = await getWorkerWorkspace(filters);
  const notice = Array.isArray(query.notice) ? query.notice[0] : query.notice;
  const account = Array.isArray(query.account) ? query.account[0] : query.account;

  return (
    <WorkerAppShell workspace={workspace}>
      <WorkerPageContent page={page} data={workspace} filters={filters} notice={notice} account={account} />
    </WorkerAppShell>
  );
}
