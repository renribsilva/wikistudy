import Wiktionary from "@/components/svg/brands/wiktionary";
import styles from "./sobre.module.css";

export default function WiktionaryAboutPage() {
  return (
    <main className={styles.wiktionary_about_container}>
      <header className={styles.wiktionary_about_header}>
        <Wiktionary width={88} height={88} />

        <h1>Sobre o Wikcionário</h1>

        <p>
          Uma ferramenta de consulta integrada ao WikiStudy, baseada no conteúdo
          do Wikcionário em português.
        </p>
      </header>

      <section className={styles.wiktionary_about_section}>
        <h2>Sobre o projeto</h2>

        <p>
          O Wikcionário é um dicionário livre e colaborativo, mantido por
          voluntários e disponibilizado pela comunidade Wikimedia. Esta
          ferramenta permite consultar seu conteúdo diretamente pelo WikiStudy.
        </p>

        <p>
          <a
            className={styles.wiktionary_about_link}
            href="https://pt.wiktionary.org/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Acessar o Wikcionário em português
          </a>
        </p>
      </section>

      <section className={styles.wiktionary_about_section}>
        <h2>Créditos e licenciamento</h2>

        <p>
          O logotipo utilizado nesta página é baseado na obra{" "}
          <strong>Wiktionary logo</strong>, de Smurrayinchester, disponível no
          Wikimedia Commons sob a licença{" "}
          <a
            className={styles.wiktionary_about_link}
            href="https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR"
            target="_blank"
            rel="noopener noreferrer"
          >
            Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0)
          </a>
          .
        </p>

        <p>
          O arquivo original foi adaptado para utilização como componente
          React/TSX.
        </p>

        <p>
          <a
            className={styles.wiktionary_about_link}
            href="https://commons.wikimedia.org/wiki/File:Wiktionary-logo.svg"
            target="_blank"
            rel="noopener noreferrer"
          >
            Consultar o arquivo original no Wikimedia Commons
          </a>
        </p>
      </section>

      <footer className={styles.wiktionary_about_footer}>
        O WikiStudy não possui afiliação oficial, associação ou endosso da
        Wikimedia Foundation.
      </footer>
    </main>
  );
}
