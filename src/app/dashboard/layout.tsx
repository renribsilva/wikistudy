import styles from "./dashboard.module.css";
import {
  getOptionalUser,
  getOptionalUserPreferences,
} from "@/app/lib/authorization/dal";
import { UserProvider } from "@/providers/user-provider";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { MobileSidebarBackdrop } from "@/components/tsx/layout/sidebar/sidebar-backdrop";
import AppSidebar from "@/components/tsx/layout/sidebar/sidebar";
import AppHeader from "@/components/tsx/layout/header/header";
import { SidebarMain } from "@/components/tsx/layout/sidebar/sidebar-main";
import Footer from "@/components/tsx/layout/footer/footer";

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
          <aside className={styles.layout_sidebar}>
            <AppSidebar />
          </aside>
          <header className={styles.layout_header}>
            <AppHeader />
          </header>
          <SidebarMain>
            {children}
            <Footer className={styles.dashboard_footer} />
          </SidebarMain>
        </div>
      </PreferencesProvider>
    </UserProvider>
  );
}
