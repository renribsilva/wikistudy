import { RepoCard } from "@/components/tsx/snacks/repo-card";

export default function CodigoFonteGules() {
  return (
    <section>
      <h2>Código-fonte</h2>
      <p>
        O Gules utiliza projetos e recursos de código aberto. Consulte os
        repositórios abaixo para conhecer sua implementação e as fontes de dados
        utilizadas.
      </p>

      <RepoCard owner="renribsilva" repo="gules" />
      <RepoCard
        owner="LibreOffice"
        repo="dictionaries"
        href="https://github.com/LibreOffice/dictionaries/tree/master/pt_BR"
        fallbackDescription="Vero: dicionário ortográfico e hifenizador do português do Brasil"
        licenseLabel="GPL / BSD"
      />
    </section>
  );
}
