"use client";

import CookiePolicy, {
  buildCookiesItems,
} from "@/components/tsx/routes/legals/cookies-policy";
import styles from "./cookie.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LegalNav from "@/components/tsx/routes/legals/legal-nav";
import Footer from "@/components/tsx/layout/footer/footer";

export default function CookiesPage() {
  const cookieProps = {
    lastUpdated: "24/11/2026",
    maintainerName: "Equipe WikiStudy",
    contactEmail: "ren.rib.silva@gmail.com",
    officialUrl: "https://wikistudy.vercel.app",
    tosUrl: "/tos",
    cookiesUrl: "/cookies",
  };

  const navItems = buildCookiesItems(cookieProps);
  const { is900 } = useSidebar();

  return (
    <div className={styles.cookie_wrapper}>
      <div className={styles.cookie_page}>
        {!is900 && (
          <aside className={styles.cookie_page_nav}>
            <LegalNav items={navItems} />
          </aside>
        )}
        <main className={styles.cookie_page_content}>
          <div className={styles.cookie_page_contentInner}>
            <CookiePolicy {...cookieProps} />
          </div>
        </main>
      </div>
      {is900 && <Footer showHome showTheme />}
    </div>
  );
}
