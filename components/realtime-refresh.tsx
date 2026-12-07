"use client";

import { useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AppRole } from "@/lib/auth/roles";
import { realtimeSubscriptions } from "@/lib/realtime/subscriptions";
import { createClient } from "@/lib/supabase/browser";

/**
 * Refreshes the server-rendered page when a relevant row changes. The set of
 * streams depends on the role and the current page (lib/realtime/subscriptions).
 */
export function RealtimeRefresh({ role, userId }: { role: AppRole | null; userId: string }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const subscriptions = useMemo(() => realtimeSubscriptions(role, pathname, userId), [role, pathname, userId]);
  const key = JSON.stringify(subscriptions);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`pull-workspace-${userId}`);
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => router.refresh(), 300);
    };

    for (const subscription of JSON.parse(key) as typeof subscriptions) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: subscription.table, ...(subscription.filter ? { filter: subscription.filter } : {}) },
        refresh,
      );
    }
    channel.subscribe();

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [router, key, userId]);

  return null;
}
