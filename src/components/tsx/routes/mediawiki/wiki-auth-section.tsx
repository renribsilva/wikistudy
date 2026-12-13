"use client";

import { useState } from "react";
import styles from "./mediawiki.module.css";
import { CreateWikiAccountButton } from "../../buttons/mediawiki-button";

interface WikiAuthCardSectionProps {
  hasAccount: boolean;
  mwUsername: string | null;
}

export function WikiAuthCardSection({
  hasAccount,
  mwUsername,
}: WikiAuthCardSectionProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  return (
    <section
      aria-labelledby="wiki-auth-heading"
      className={styles.mediawiki_section}
    >
      <div className={styles.mediawiki_status_row}>
        <span id="wiki-auth-heading" className={styles.mediawiki_info_label}>
          Acesso e autenticação
        </span>

        {isAuthenticated && (
          <span
            className={`${styles.mediawiki_status_badge} ${styles.mediawiki_status_authenticated}`}
          >
            Autenticado
          </span>
        )}
      </div>

      <p className={styles.mediawiki_section_text}>
        {hasAccount
          ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy na conta MediaWiki."
          : "Crie e autentique sua conta para habilitar a edição de páginas no WikiStudy."}
      </p>

      <div>
        <CreateWikiAccountButton
          initialMwUsername={mwUsername}
          onAuthenticated={() => setIsAuthenticated(true)}
        />
      </div>
    </section>
  );
}
