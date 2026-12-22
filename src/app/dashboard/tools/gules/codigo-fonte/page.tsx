import { RepoCard } from "@/components/tsx/snacks/repo-card";
import styles from "./codigo-fonte.module.css";

export default function CodigoFonteGules() {
  return (
    <section>
      <h2>Código-fonte</h2>
      <p>
        O Gules utiliza projetos e recursos de código aberto. Consulte os
        repositórios abaixo para conhecer sua implementação e as fontes de dados
        utilizadas.
      </p>

      <section className={styles.codigo_fonte_repo_container}>
        <div>
          <RepoCard owner="renribsilva" repo="gules" />
        </div>
      </section>
    </section>
  );
}
