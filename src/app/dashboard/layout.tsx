import styles from "./dashboard.module.css";
import {
  getOptionalUser,
  getOptionalUserPreferences,
} from "@/app/lib/authorization/dal";
import { UserProvider } from "@/providers/user-provider";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { MobileSidebarBackdrop } from "@/components/tsx/layout/sidebar/workaround/sidebar-backdrop";
import AppSidebar from "@/components/tsx/layout/sidebar/sidebar";
import AppHeader from "@/components/tsx/layout/header/header";
import { SidebarMain } from "@/components/tsx/layout/sidebar/workaround/sidebar-main";
import { DashboardFooter } from "@/components/tsx/layout/footer/dashboard-footer";
import { SidebarWrapper } from "@/components/tsx/layout/sidebar/workaround/sidebar-wrapper";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getOptionalUser();
  const preferences = user ? await getOptionalUserPreferences() : null;

  return (
    <UserProvider user={user}>
      <PreferencesProvider preferences={preferences}>
        <div className={styles.layout_container}>
          <MobileSidebarBackdrop />
          <SidebarWrapper>
            <AppSidebar />
          </SidebarWrapper>
          <header className={styles.layout_header}>
            <AppHeader />
          </header>
          <SidebarMain>
            <div className={styles.main_content}>{children}</div>
          </SidebarMain>
          <DashboardFooter />
        </div>
      </PreferencesProvider>
    </UserProvider>
  );
}
