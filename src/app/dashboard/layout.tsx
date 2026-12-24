import styles from "./dashboard.module.css";
import {
  getOptionalUser,
  getOptionalUserPreferences,
} from "@/app/lib/authorization/dal";
import { UserProvider } from "@/providers/user-provider";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { MobileSidebarBackdrop } from "@/components/tsx/sidebar/layout/sidebar-backdrop";
import AppSidebar from "@/components/tsx/sidebar/sidebar";
import AppHeader from "@/components/tsx/layout/header/header";
import { SidebarMain } from "@/components/tsx/sidebar/layout/sidebar-main";
import { DashboardFooter } from "@/components/tsx/layout/footer/dashboard-footer";
import { SidebarWrapper } from "@/components/tsx/sidebar/layout/sidebar-wrapper";
import { NotificationProvider } from "@/providers/notification-provider";
import { ThemeProvider } from "@/providers/theme-provider";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getOptionalUser();
  const preferences = user ? await getOptionalUserPreferences() : null;

  return (
    <ThemeProvider initialTheme={preferences?.theme ?? null}>
      <UserProvider user={user}>
        <PreferencesProvider preferences={preferences}>
          <NotificationProvider>
            <div className={styles.layout_container}>
              <MobileSidebarBackdrop />
              <SidebarWrapper>
                <AppSidebar />
              </SidebarWrapper>
              <header className={styles.layout_header}>
                <AppHeader />
              </header>
              <SidebarMain>
                <div className={styles.layout_main}>{children}</div>
              </SidebarMain>
              <DashboardFooter />
            </div>
          </NotificationProvider>
        </PreferencesProvider>
      </UserProvider>
    </ThemeProvider>
  );
}
