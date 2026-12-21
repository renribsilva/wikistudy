import Star from "@/components/svg/snacks/star";
import License from "@/components/svg/snacks/license";
import Github from "@/components/svg/brands/github";
import styles from "./snacks.module.css";

type Props = {
  owner: string;
  repo: string;
  /** Usado se a API falhar ou estiver no limite de requisições. */
  fallbackDescription?: string;
  /** Link alternativo, por exemplo a pasta pt_BR do dicionário. */
  href?: string;
  /** Licença a exibir quando o GitHub não identifica uma só
   * (ex.: repositório com vários dicionários). */
  licenseLabel?: string;
};

async function getRepo(owner: string, repo: string) {
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 86400 }, // 1 dia de cache
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      description: string | null;
      stargazers_count: number;
      language: string | null;
      license: { spdx_id: string } | null;
      owner: { avatar_url: string };
    };
  } catch {
    return null;
  }
}

export async function RepoCard({
  owner,
  repo,
  fallbackDescription,
  href,
  licenseLabel,
}: Props) {
  const data = await getRepo(owner, repo);
  const license =
    licenseLabel ??
    (data?.license?.spdx_id && data.license.spdx_id !== "NOASSERTION"
      ? data.license.spdx_id
      : null);

  return (
    <a
      className={styles.repo_card}
      href={href ?? `https://github.com/${owner}/${repo}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className={styles.repo_card_content}>
        <span className={styles.repo_card_header}>
          <span className={styles.repo_card_icon}></span>
          <span className={styles.repo_card_name}>
            <span className={styles.repo_card_owner}>{owner}/</span>
            {repo}
          </span>
        </span>

        <span className={styles.repo_card_desc}>
          {data?.description ?? fallbackDescription ?? "Ver no GitHub"}
        </span>

        {data && (
          <span className={styles.repo_card_meta}>
            <span className={styles.repo_card_stat}>
              <Star width="21px" height="21px" />
              {data.stargazers_count}
            </span>
            {license && (
              <span className={styles.repo_card_stat}>
                <License width="18px" height="18px" />
                {license}
              </span>
            )}
            {data.language && (
              <span className={styles.repo_card_stat}>
                <span className={styles.repo_card_dot} aria-hidden="true" />
                {data.language}
              </span>
            )}
            <Github width="15px" height="15px" />
          </span>
        )}
      </span>

      {data?.owner.avatar_url && (
        <img
          className={styles.repo_card_avatar}
          src={`${data.owner.avatar_url}&s=160`}
          alt=""
          loading="lazy"
        />
      )}
    </a>
  );
}
