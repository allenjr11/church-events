import { PageHeader } from "@/components/shell/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="Settings" description="Manage your church workspace, team and profile." />
      <SettingsNav />
      <div className="mt-6">{children}</div>
    </>
  );
}
