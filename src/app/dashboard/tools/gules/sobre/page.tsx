import Gules from "@/components/svg/brands/gules";
import PrimaryInnerLink from "@/components/tsx/links/primary/primary-inner-link";
import styles from "./sobre.module.css";

const link = { target: "_blank", rel: "noopener noreferrer" } as const;

function Cite({ n }: { n: number }) {
  return (
    <sup id={`cite-${n}`}>
      <a href={`#ref-${n}`} aria-label={`Referência ${n}`}>
        [{n}]
      </a>
    </sup>
  );
}

export default function SobreGules() {
  return (
    <section>
      <Gules width="120px" height="120px" />
      <h2>Sobre o Gules</h2>
      <p>
        O Gules é um conjugador de verbos do português do Brasil, de código
        aberto e distribuído como pacote npm. Roda direto no navegador, sem
        servidor, e cobre cerca de 19,5 mil verbos. Aceita verbos sem acento e
        com prefixo (como <em>pre-adaptar</em> ou <em>supercomer</em>). Quando o
        verbo não está na base, sugere verbos parecidos; nos verbos com duas
        conjugações possíveis, mostra as duas. O asterisco (*) marca formas
        irregulares ou modificadas, e “---” marca formas inexistentes.
      </p>

      <h2>De onde vêm os verbos</h2>
      <p>
        A lista de verbos parte do dicionário ortográfico do português do Brasil
        do projeto <strong>Vero</strong>, do LibreOffice. Ela precisou ser
        filtrada, já que reúne todo tipo de palavra: ficaram os vocábulos
        terminados em <em>-ar</em>, <em>-er</em>, <em>-ir</em> e <em>-por</em>,
        e a triagem final, que tirou palavras como <em>celular</em> e{" "}
        <em>irregular</em>, foi conferida com o Vocabulário Ortográfico da
        Língua Portuguesa
        <Cite n={1} /> e com o dicionário Houaiss de conjugação
        <Cite n={2} />.
      </p>
      <p className={styles.gules_sobre_rodape}>
        O WikiStudy não possui afiliação oficial, associação ou endosso do
        LibreOffice.
      </p>

      <h2>Como o verbo é conjugado</h2>
      <p>
        O Gules combina as partes do verbo: o radical sai da própria lista; a
        vogal temática e os sufixos vêm de regras de conjugação organizadas por
        terminação verbal, tanto para verbos regulares quanto para irregulares.
        Esse modelo se apoia na tese de Salum sobre a morfologia do verbo
        português
        <Cite n={3} />, e as dúvidas pontuais foram resolvidas no Houaiss
        <Cite n={2} /> e no Houaiss UOL
        <Cite n={4} />.
      </p>

      <h2>Open source e aprendizado</h2>
      <p>
        Sem o trabalho aberto do Vero, mantido por voluntários, uma ferramenta
        como esta levaria anos para existir. É esse ciclo que democratiza o
        aprendizado: quem constrói compartilha o resultado, quem aprende pode
        usá-lo, estudá-lo e, se quiser, melhorá-lo. O Gules segue o mesmo
        caminho. Conheça os{" "}
        <PrimaryInnerLink href="/dashboard/tools/gules/codigo-fonte">
          códigos-fonte
        </PrimaryInnerLink>{" "}
        que tornam isso possível.
      </p>
      <p>
        Quer sugerir a inclusão de um verbo que ainda não está na base? Abra uma
        issue no{" "}
        <a href="https://github.com/renribsilva/gules/issues/new" {...link}>
          repositório do Gules no GitHub
        </a>
        , informando o verbo. Assim, a sugestão poderá ser analisada e
        incorporada à base.
      </p>

      <div className="references">
        <h2>Referências</h2>

        <ol>
          <li id="ref-1">
            ACADEMIA BRASILEIRA DE LETRAS.{" "}
            <em>Vocabulário Ortográfico da Língua Portuguesa (VOLP)</em>{" "}
            [Internet]. Busca no vocabulário. Disponível em:{" "}
            <a
              href="https://www.academia.org.br/nossa-lingua/busca-no-vocabulario"
              {...link}
            >
              academia.org.br
            </a>
            .
          </li>

          <li id="ref-2">
            AZEREDO, José Carlos de.{" "}
            <em>Dicionário Houaiss de conjugação de verbos</em>. 1. ed. Rio de
            Janeiro: PubliFolha, 2012.
          </li>

          <li id="ref-3">
            SALUM, Maria Elizabeth Leuba.{" "}
            <em>Morfologia do verbo português em obras de referência</em>. Tese
            (Doutorado) – Universidade de São Paulo, 2007. DOI:{" "}
            <a
              href="https://doi.org/10.11606/T.8.2007.tde-04102007-143455"
              {...link}
            >
              10.11606/T.8.2007.tde-04102007-143455
            </a>
            .
          </li>

          <li id="ref-4">
            HOUAISS. <em>Houaiss UOL</em> [Internet]. Disponível em:{" "}
            <a href="https://houaiss.uol.com.br/" {...link}>
              houaiss.uol.com.br
            </a>
            .
          </li>
        </ol>
      </div>
    </section>
  );
}
