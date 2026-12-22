import { listHiddenSectionNames } from "@/app/lib/wiktionary/hidden-sections-cache";
import Wiktionary from "@/components/svg/brands/wiktionary";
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

async function carregarSecoesOcultas(): Promise<string[] | null> {
  try {
    return await listHiddenSectionNames();
  } catch (error) {
    console.error("[wiktionary-sobre] erro ao listar seções ocultas:", error);
    return null;
  }
}

export default async function SobreWikcionario() {
  const secoesOcultas = await carregarSecoesOcultas();

  return (
    <section>
      <Wiktionary width={110} height={110} />
      <h2>Sobre o Wikcionário</h2>
      <p>
        O Wikcionário é uma ferramenta de consulta integrada ao WikiStudy. Ela
        busca verbetes no Wikcionário em português, um dicionário livre e
        colaborativo mantido por voluntários da comunidade Wikimedia
        <Cite n={1} />, e os exibe aqui, apenas na parte em português. Os links
        do verbete que levam a outras palavras abrem uma nova consulta na
        própria ferramenta.
      </p>

      <h2>De onde vêm os verbetes</h2>
      <p>
        O conteúdo vem da API do MediaWiki, o software que sustenta o
        Wikcionário
        <Cite n={2} />. O WikiStudy não guarda uma cópia do dicionário: o
        verbete é consultado no Wikcionário quando você pesquisa a palavra. O
        texto é de autoria da comunidade e distribuído sob a licença{" "}
        <a
          href="https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR"
          {...link}
        >
          Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0)
        </a>
        .
      </p>

      <h2>Como o verbete é extraído</h2>
      <p>
        Esta ferramenta é um <strong>extrator</strong>: ela não reescreve nem
        interpreta o conteúdo, apenas recorta e limpa a página que o Wikcionário
        devolve. A página é dividida pelos títulos e só a parte em português é
        mantida; cada subseção (como <em>Substantivo</em>, <em>Etimologia</em>{" "}
        ou <em>Pronúncia</em>) aparece como um bloco, na ordem original.
      </p>

      <h2>O que fica de fora</h2>
      <p>O extrator descarta, em todos os verbetes:</p>
      <ul>
        <li>
          as seções de outros idiomas que dividem a mesma página (como espanhol,
          catalão ou galego);
        </li>
        <li>o índice (sumário) da página;</li>
        <li>
          qualquer conteúdo solto entre o título “Português” e a primeira
          subseção;
        </li>
        <li>
          elementos técnicos: estilos, scripts, folhas de estilo vinculadas,
          botões de edição e os marcadores numerados de referência;
        </li>
        <li>
          atributos potencialmente inseguros: eventos de script, estilos
          embutidos e links do tipo <em>javascript:</em> ou <em>data:</em>.
        </li>
      </ul>
      <p>
        Além disso, administradores podem ocultar seções do português pelo nome.
        Uma vez ocultada, a seção deixa de aparecer em todos os verbetes. Seções
        ocultadas atualmente:
      </p>
      {secoesOcultas === null ? (
        <p role="status">
          Não foi possível carregar essa lista agora. Tente novamente mais
          tarde.
        </p>
      ) : secoesOcultas.length === 0 ? (
        <p>Nenhuma seção foi ocultada até o momento.</p>
      ) : (
        <ul>
          {secoesOcultas.map((nome) => (
            <li key={nome}>{nome}</li>
          ))}
        </ul>
      )}

      <h2>Limitações</h2>
      <p>
        Por ser um extrator, ele pode cometer erros. O Wikcionário é editado o
        tempo todo e o formato dos verbetes varia de uma palavra para outra: uma
        seção pode vir incompleta, com a formatação diferente da original ou
        simplesmente não aparecer, e uma seção ocultada pode conter uma
        informação útil para um verbete específico. O WikiStudy também não
        revisa o conteúdo: o que você lê é o que a comunidade escreveu. Em caso
        de dúvida, confira o verbete original em{" "}
        <a href="https://pt.wiktionary.org/" {...link}>
          pt.wiktionary.org
        </a>
        .
      </p>

      <div className="references">
        <h2>Créditos e licenciamento</h2>
        <p>
          O logotipo do Wikcionário usado no WikiStudy é baseado na obra{" "}
          <strong>Wiktionary logo</strong>, de Smurrayinchester, disponível no
          Wikimedia Commons sob a licença{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR"
            {...link}
          >
            Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0)
          </a>
          . O arquivo original foi adaptado para uso como componente React/TSX e
          pode ser consultado no{" "}
          <a
            href="https://commons.wikimedia.org/wiki/File:Wiktionary-logo.svg"
            {...link}
          >
            Wikimedia Commons
          </a>
          .
        </p>
        <p className={styles.wiktionary_sobre_rodape}>
          O WikiStudy não possui afiliação oficial, associação ou endosso da
          Wikimedia Foundation.
        </p>

        <h2>Referências</h2>
        <ol>
          <li id="ref-1">
            WIKCIONÁRIO. <em>Wikcionário, o dicionário livre</em> [Internet].
            Disponível em:{" "}
            <a href="https://pt.wiktionary.org/" {...link}>
              pt.wiktionary.org
            </a>
            .
          </li>
          <li id="ref-2">
            MEDIAWIKI. <em>API:Parse</em> [Internet]. Disponível em:{" "}
            <a href="https://www.mediawiki.org/wiki/API:Parse" {...link}>
              mediawiki.org/wiki/API:Parse
            </a>
            .
          </li>
          <li id="ref-3">
            WIKIMEDIA FOUNDATION. <em>Terms of Use</em> [Internet]. Disponível
            em:{" "}
            <a
              href="https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use"
              {...link}
            >
              foundation.wikimedia.org/wiki/Policy:Terms_of_Use
            </a>
            .
          </li>
        </ol>
      </div>
    </section>
  );
}
