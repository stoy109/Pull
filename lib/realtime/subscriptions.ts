import type { AppRole } from "@/lib/auth/roles";

export type RealtimeSubscription = {
  table: string;
  /** PostgREST-style filter, e.g. "user_id=eq.<uuid>"; omitted = every row RLS lets through. */
  filter?: string;
};

function under(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Which Postgres changes should refresh the current page.
 *
 * Every signed-in user listens to their own notifications: the database
 * triggers write one for each event another user causes (applications, pool
 * thresholds, orders, ratings, new jobs). Row streams that other users change
 * are added only on the pages that show them live, and are filtered to the
 * viewer's own rows wherever the table has an owner column. Before this, every
 * session subscribed to seven tables unfiltered, so one new job refreshed every
 * connected page.
 */
export function realtimeSubscriptions(role: AppRole | null, pathname: string, userId: string): RealtimeSubscription[] {
  const own = (column: string) => `${column}=eq.${userId}`;
  const subscriptions: RealtimeSubscription[] = [{ table: "notifications", filter: own("user_id") }];

  if (role === "umkm") {
    subscriptions.push({ table: "supplier_orders", filter: own("buyer_id") });
    if (under(pathname, "/dashboard/pools")) {
      subscriptions.push({ table: "pools" }, { table: "pool_members" });
    }
    if (under(pathname, "/dashboard/jobs")) {
      // RLS only delivers applications to the owner's own jobs.
      subscriptions.push({ table: "job_applications" });
    }
  } else if (role === "supplier") {
    subscriptions.push(
      { table: "supplier_orders", filter: own("supplier_id") },
      { table: "supplier_offers", filter: own("supplier_id") },
    );
    // The supplier home lists pool demand; /supplier/demands redirects there.
    if (pathname === "/supplier" || under(pathname, "/supplier/offers")) {
      subscriptions.push({ table: "pools" });
    }
  } else if (role === "pekerja") {
    subscriptions.push({ table: "job_applications", filter: own("worker_id") });
    if (under(pathname, "/worker/jobs")) {
      subscriptions.push({ table: "job_postings" });
    }
  }

  return subscriptions;
}
