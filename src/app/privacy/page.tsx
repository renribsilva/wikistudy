"use client";

import PrivacyPolicy, {
  buildPrivacyItems,
} from "@/components/tsx/routes/legals/privacy-policy";
import styles from "./privacy.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LegalNav from "@/components/tsx/routes/legals/legal-nav";
import Footer from "@/components/tsx/layout/footer/footer";

export default function PrivacyPage() {
  const privacyProps = {
    lastUpdated: "24/11/2026",
    maintainerName: "Equipe WikiStudy",
    contactEmail: "ren.rib.silva@gmail.com",
    officialUrl: "https://wikistudy.vercel.app",
    tosUrl: "/tos",
    cookiesUrl: "/cookies",
  };

  const navItems = buildPrivacyItems(privacyProps);
  const { isMobile, isSemiMobile } = useSidebar();
  const isFullMobile = Boolean(isMobile || isSemiMobile);

  return (
    <div className={styles.privacy_wrapper}>
      <div className={styles.privacy_page}>
        {!isFullMobile && (
          <aside className={styles.privacy_page_nav}>
            <LegalNav items={navItems} />
          </aside>
        )}
        <main className={styles.privacy_page_content}>
          <div className={styles.privacy_page_contentInner}>
            <PrivacyPolicy {...privacyProps} />
          </div>
        </main>
      </div>
      {isFullMobile && <Footer showHome showTheme />}
    </div>
  );
}
