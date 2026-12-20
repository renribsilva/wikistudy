import { getUser } from "@/app/lib/authorization/dal";
import { getMediawikiPageData } from "@/app/lib/settings/mediawiki-status";
import styles from "./mediawiki.module.css";
import { MediawikiSectionContent } from "@/components/tsx/routes/dashboard/settings/mediawiki/mediawiki-section";
import { deleteMediaWikiAccount } from "@/app/lib/settings/delete-mw-account";

export default async function ColabPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  const user = await getUser();

  const canSkipEmailVerification =
    process.env.NODE_ENV === "development" &&
    process.env.SKIP_MEDIAWIKI_EMAIL_VERIFICATION === "true";

  const canSkipLinkRestriction =
    process.env.NODE_ENV === "development" &&
    process.env.SKIP_MEDIAWIKI_LINK_RESTRICTION === "true";

  if (!user) {
    return null;
  }

  const data = await getMediawikiPageData(email);

  return (
    <div className={styles.mediawiki_container}>
      <header className={styles.mediawiki_article_header}>
        <h1 className={styles.mediawiki_h1}>Conta MediaWiki</h1>
        <p className={styles.mediawiki_article_p}>
          Sua conta WikiStudy gerencia seu perfil e login; a conta MediaWiki é
          usada nos bastidores para criar e editar páginas no WikiStudy. Esse é
          o mesmo software que faz a Wikipédia funcionar na web.
        </p>
      </header>

      <section className={styles.mediawiki_section}>
        <MediawikiSectionContent
          data={data}
          hasPassword={user.hasPassword}
          onDeleteMediaWikiAccount={deleteMediaWikiAccount}
          canSkipEmailVerification={canSkipEmailVerification}
          canSkipLinkRestriction={canSkipLinkRestriction}
        />
      </section>
    </div>
  );
}
