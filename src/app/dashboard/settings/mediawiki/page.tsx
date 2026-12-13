import { eq } from "drizzle-orm";
import { getUser } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
} from "@/app/lib/database/schema";
import { DisconnectWikiAccountButton } from "@/components/tsx/buttons/unlink-wiki-button";
import { CopyAccountId } from "@/components/tsx/snacks/copy-box";
import styles from "./mediawiki.module.css";
import { WikiAuthCardSection } from "@/components/tsx/routes/mediawiki/wiki-auth-section";
import { VerifyEmailNotice } from "@/components/tsx/routes/mediawiki/verify-email-notice";
import { AccessLevelCard } from "@/components/tsx/routes/mediawiki/acess-level";

function getWikiAccountStatusDescription(params: {
  hasAccount: boolean;
  isLinked: boolean;
  pendingStatus: string | null;
}): string {
  const { hasAccount, isLinked, pendingStatus } = params;

  if (isLinked) {
    return "Sua conta MediaWiki está ativa e vinculada para criar e editar artigos.";
  }

  if (hasAccount) {
    return "Sua conta MediaWiki continua ativa, mas está desvinculada do seu perfil WikiStudy. Reative no gerenciamento de vínculo abaixo para voltar a editar.";
  }

  if (pendingStatus === "CREATING" || pendingStatus === "CREATED") {
    return "Há uma criação de conta em andamento. Clique abaixo para concluir ou recuperar seu acesso.";
  }

  return "Nenhuma conta MediaWiki vinculada ao seu perfil. Crie sua conta abaixo para editar artigos.";
}

export default async function ColabPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const user = await getUser();
  const { email: emailParam } = await searchParams;

  const emailFeedback =
    emailParam === "ok"
      ? "E-mail confirmado. Agora você pode se tornar colaborador."
      : emailParam === "invalido"
        ? "Link de confirmação inválido ou expirado. Peça um novo abaixo."
        : null;

  const [existingAccount, pendingAccount] = await Promise.all([
    db
      .select({
        mwUsername: mediawikiAccounts.mwUsername,
      })
      .from(mediawikiAccounts)
      .where(eq(mediawikiAccounts.userId, user.id))
      .limit(1)
      .then((rows) => rows[0]),

    db
      .select({
        mwUsername: mediawikiAccountPending.mwUsername,
        status: mediawikiAccountPending.status,
      })
      .from(mediawikiAccountPending)
      .where(eq(mediawikiAccountPending.userId, user.id))
      .limit(1)
      .then((rows) => rows[0]),
  ]);

  const mwUsername = existingAccount?.mwUsername?.trim() || null;
  const pendingStatus = pendingAccount?.status?.trim() || null;
  const hasAccount = Boolean(mwUsername);
  const isColabActive = user.role === "colab";
  const isLinked = hasAccount && isColabActive;
  const canReactivate = hasAccount && !isColabActive;

  const statusDescription = getWikiAccountStatusDescription({
    hasAccount,
    isLinked,
    pendingStatus,
  });

  return (
    <main className={styles.mediawiki_wrapper}>
      <header className={styles.mediawiki_header}>
        <h1 className={styles.mediawiki_title}>Conta MediaWiki</h1>
        <p className={styles.mediawiki_subtitle}>
          Sua conta WikiStudy gerencia seu perfil e login; a conta MediaWiki é
          usada nos bastidores para criar e editar páginas no WikiStudy. Esse é
          o mesmo software usado pela Wikipédia.
        </p>
      </header>
      <AccessLevelCard role={user.role} />
      <section className={styles.mediawiki_card}>
        <div className={styles.mediawiki_info_group}>
          <div className={styles.mediawiki_info_item}>
            <div className={styles.mediawiki_status_row}>
              <span className={styles.mediawiki_info_label}>
                status da conta
              </span>
              <span
                className={`${styles.mediawiki_status_badge} ${
                  hasAccount
                    ? styles.mediawiki_status_active
                    : styles.mediawiki_status_inactive
                }`}
              >
                {hasAccount ? "Ativa" : "Inativa"}
              </span>
            </div>
          </div>

          <p className={styles.mediawiki_card_text}>{statusDescription}</p>
          <div className={styles.mediawiki_copy_container}>
            {mwUsername && <CopyAccountId value={mwUsername} />}
          </div>
        </div>

        <hr className={styles.mediawiki_divider} />

        <div className={styles.mediawiki_info_group}>
          <div className={styles.mediawiki_info_item}>
            {emailFeedback && (
              <p role="status" className={styles.mediawiki_card_text}>
                {emailFeedback}
              </p>
            )}
            {user.emailVerified ? (
              <WikiAuthCardSection
                hasAccount={hasAccount}
                mwUsername={hasAccount ? mwUsername : null}
              />
            ) : (
              <VerifyEmailNotice />
            )}
          </div>
        </div>

        {hasAccount && mwUsername && (
          <>
            <hr className={styles.mediawiki_divider} />

            <div className={styles.mediawiki_section_header}>
              <div className={styles.mediawiki_status_row}>
                <span className={styles.mediawiki_info_label}>
                  Gerenciar vínculo
                </span>

                <span
                  className={`${styles.mediawiki_status_badge} ${
                    isLinked
                      ? styles.mediawiki_status_linked
                      : styles.mediawiki_status_unlinked
                  }`}
                >
                  {isLinked ? "Vinculada" : "Desvinculada"}
                </span>
              </div>
            </div>

            <p className={styles.mediawiki_card_text}>
              Desvincular remove apenas a ligação entre o seu perfil WikiStudy e
              a conta MediaWiki. Isso{" "}
              <strong>não exclui a sua conta no MediaWiki</strong> nem apaga os
              artigos ou edições já publicados na wiki.
            </p>

            <div className={styles.mediawiki_actions}>
              <DisconnectWikiAccountButton
                mwUsername={mwUsername}
                isLinked={isLinked}
                canReactivate={canReactivate}
              />
            </div>
          </>
        )}
      </section>
    </main>
  );
}
