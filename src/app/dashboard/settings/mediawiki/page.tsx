import { getMediawikiPageData } from "@/app/lib/settings/mediawiki-status";
import styles from "./mediawiki.module.css";
import { MediawikiSectionContent } from "@/components/tsx/routes/mediawiki/mediawiki-section";

export default async function ColabPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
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
        <MediawikiSectionContent data={data} />
      </section>
    </div>
  );
}
