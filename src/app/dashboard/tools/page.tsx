import Gules from "@/components/svg/brands/gules";
import Wiktionary from "@/components/svg/brands/wiktionary";
import Link from "next/link";
import styles from "./tools.module.css";

const tools = [
  {
    title: "Conjugador Gules",
    description:
      "Conjugador de verbos da língua portuguesa baseado no projeto Vero do LibreOffice.",
    href: "/dashboard/tools/gules",
    Icon: Gules,
  },
  {
    title: "Wikcionário",
    description: "Dicionário universal de conteúdo livre e editável por todos.",
    href: "/dashboard/tools/wiktionary",
    Icon: Wiktionary,
  },
];

export default function Tools() {
  return (
    <main className={styles.tools_page_container}>
      <h1 className={styles.tools_page_title}>Ferramentas</h1>
      <div className={styles.tools_page_grid}>
        {tools.map(({ title, description, href, Icon }) => (
          <Link key={href} href={href} className={styles.tools_page_card}>
            <div className={styles.tools_page_icon}>
              <Icon width="100px" height="100px" />
            </div>

            <div className={styles.tools_page_content}>
              <h2 className={styles.tools_page_card_title}>{title}</h2>
              <p className={styles.tools_page_description}>{description}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
