import { resolveUmkmDashboardUser } from "@/features/dashboard/data/resolve-umkm-dashboard-user";
import { DeleteAccountSection } from "@/features/account/delete-account-section";
import { UmkmSettingsPage } from "@/features/dashboard/pages/umkm-settings-page";

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ account?: string | string[] }>;
}) {
  const [{ section }, query, dashboardUser] = await Promise.all([
    params,
    searchParams,
    resolveUmkmDashboardUser(),
  ]);

  return (
    <>
      <UmkmSettingsPage {...dashboardUser} section={section?.[0] ?? "profile"} />
      <div className="mx-auto max-w-[1540px] px-4 pb-10 sm:px-6 xl:px-8">
        <DeleteAccountSection returnTo="/dashboard/settings" status={query.account} />
      </div>
    </>
  );
}
