"use client";

import { useState } from "react";
import { CreateWikiAccountButton } from "@/components/tsx/buttons/colab-button";
import styles from "./colab.module.css";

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
      className={styles.colab_section}
    >
      <div className={styles.colab_status_row}>
        <span id="wiki-auth-heading" className={styles.colab_info_label}>
          Acesso e autenticação
        </span>

        {isAuthenticated && (
          <span
            className={`${styles.colab_status_badge} ${styles.colab_status_authenticated}`}
          >
            Autenticado
          </span>
        )}
      </div>

      <p className={styles.colab_card_text}>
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
