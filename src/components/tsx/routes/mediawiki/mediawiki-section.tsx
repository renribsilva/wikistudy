"use client";

import { useState } from "react";
import { DisconnectWikiAccountButton } from "@/components/tsx/buttons/unlink-wiki-button";
import { CopyAccountId } from "@/components/tsx/snacks/copy-box";
import { CreateWikiAccountButton } from "@/components/tsx/buttons/mediawiki-button";
import { VerifyEmailNotice } from "@/components/tsx/routes/mediawiki/verify-email-notice";
import { StatusBadge } from "@/components/tsx/snacks/status-badge";
import styles from "./mediawiki.module.css";

interface MediawikiSectionContentProps {
  data: {
    roleMeta: {
      label: string;
      code: string;
      description: string;
    };
    emailVerified: boolean;
    emailFeedback: string | null;
    mwUsername: string | null;
    hasAccount: boolean;
    isLinked: boolean;
    canReactivate: boolean;
    statusDescription: string;
  };
}

export function MediawikiSectionContent({
  data,
}: MediawikiSectionContentProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  return (
    <>
      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_article_header}>
          <div className={styles.mediawiki_article_title}>
            <h2 className={styles.mediawiki_article_title_h2}>
              Tipo de vínculo
            </h2>
            <StatusBadge text={data.roleMeta.label} color="purple" />
          </div>
          <p className={styles.mediawiki_article_p}>
            {data.roleMeta.description}
          </p>
        </div>
      </article>

      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_article_header}>
          <div className={styles.mediawiki_article_title}>
            <h2 className={styles.mediawiki_article_title_h2}>
              Status da conta
            </h2>
            <StatusBadge
              text={data.hasAccount ? "Ativa" : "Inativa"}
              color={data.hasAccount ? "green" : "gray"}
            />
          </div>
          <p className={styles.mediawiki_article_p}>{data.statusDescription}</p>
        </div>
        {data.mwUsername && (
          <div className={styles.mediawiki_article_body}>
            <CopyAccountId value={data.mwUsername} />
          </div>
        )}
        <div className={styles.mediawiki_article_footer_left}>
          Usado para interagir com a MediaWiki.
        </div>
      </article>

      <article className={styles.mediawiki_article}>
        {data.emailFeedback && (
          <p role="status" className={styles.mediawiki_article_p}>
            {data.emailFeedback}
          </p>
        )}

        {data.emailVerified ? (
          <>
            <div className={styles.mediawiki_article_header}>
              <div className={styles.mediawiki_article_title}>
                <h2 className={styles.mediawiki_article_title_h2}>
                  Acesso e autenticação
                </h2>

                {isAuthenticated && (
                  <StatusBadge text="Autenticado" color="blue" />
                )}
              </div>
              <p className={styles.mediawiki_article_p}>
                {data.hasAccount
                  ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy à conta MediaWiki."
                  : "Crie e autentique sua conta para habilitar a edição de páginas no WikiStudy."}
              </p>
            </div>
            <div className={styles.mediawiki_article_footer}>
              <CreateWikiAccountButton
                initialMwUsername={data.hasAccount ? data.mwUsername : null}
                onAuthenticated={() => setIsAuthenticated(true)}
              />
            </div>
          </>
        ) : (
          <VerifyEmailNotice />
        )}
      </article>

      {data.hasAccount && data.mwUsername && (
        <article className={styles.mediawiki_article}>
          <div className={styles.mediawiki_article_header}>
            <div className={styles.mediawiki_article_title}>
              <h2 className={styles.mediawiki_article_title_h2}>
                Gerenciar vínculo
              </h2>
              <StatusBadge
                text={data.isLinked ? "Vinculada" : "Desvinculada"}
                color={data.isLinked ? "green" : "gray"}
              />
            </div>

            <p className={styles.mediawiki_article_p}>
              {data.isLinked ? (
                <>
                  Desvincular remove apenas a ligação entre o seu perfil
                  WikiStudy e a conta MediaWiki. Isso{" "}
                  <strong>não exclui a sua conta no MediaWiki</strong> nem apaga
                  os artigos ou edições já publicados na plataforma.
                </>
              ) : (
                <>
                  Ao reativar a vinculação, a conexão entre o seu perfil
                  WikiStudy e a conta MediaWiki é restabelecida, permitindo
                  retomar a criação e a edição de conteúdos sem perder seu
                  histórico anterior.
                </>
              )}
            </p>
          </div>

          <div className={styles.mediawiki_article_footer}>
            <DisconnectWikiAccountButton
              mwUsername={data.mwUsername}
              isLinked={data.isLinked}
              canReactivate={data.canReactivate}
            />
          </div>
        </article>
      )}
    </>
  );
}
