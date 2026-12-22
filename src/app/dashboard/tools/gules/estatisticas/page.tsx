import styles from "./estatisticas.module.css";

const link = { target: "_blank", rel: "noopener noreferrer" } as const;

function Cite({ n }: { n: number }) {
  return (
    <sup id={`cite-${n}`}>
      <a href={`#ref-${n}`} aria-label={`Nota ${n}`}>
        [{n}]
      </a>
    </sup>
  );
}

const endings = [
  { label: "-ar", count: "17.617", percentage: 90.18 },
  { label: "-er", count: "957", percentage: 4.9 },
  { label: "-ir", count: "915", percentage: 4.68 },
  { label: "-por", count: "47", percentage: 0.24 },
];

export default function EstatisticasGules() {
  return (
    <section className={styles.stats_page}>
      <header className={styles.stats_header}>
        <h1 className={styles.stats_title}>Estatísticas</h1>

        <div className={styles.stats_highlight}>
          <strong className={styles.stats_highlight_value}>19.536</strong>
          <span className={styles.stats_highlight_label}>
            verbos conjugados pelo Gules
          </span>
        </div>

        <p className={styles.stats_description}>
          Conheça os dados que compõem a base do Gules, desde o processamento do
          dicionário ortográfico do LibreOffice até a definição das regras de
          conjugação.
        </p>

        <p className={styles.stats_date}>
          Último levantamento: 23 de janeiro de 2024.
        </p>
      </header>
      <section className={styles.stats_section}>
        <h2>Expansão da base</h2>
        <p>
          O dicionário ortográfico do LibreOffice, com 312.369 vocábulos,
          recebeu 3.891 novos verbos. Esse incremento ocorreu sobretudo pela
          inclusão de formas prefixadas de verbos que já existiam na base
          original. Os prefixos que mais demandaram complementação foram:
          <Cite n={2} />
        </p>

        <div className={styles.stats_metrics}>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>312.369</span>
            <span className={styles.stats_metric_label}>
              Vocábulos originais
            </span>
          </div>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>+3.891</span>
            <span className={styles.stats_metric_label}>
              Novos verbos adicionados
            </span>
          </div>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>316.260</span>
            <span className={styles.stats_metric_label}>
              Total após a expansão
            </span>
          </div>
        </div>

        <div className={styles.stats_prefixes}>
          <span>Prefixos complementados</span>
          <p>a · des · in · pre · re · sobre · sub · super · trans</p>
        </div>
      </section>

      <section className={styles.stats_section}>
        <h2>Filtragem dos vocábulos</h2>
        <p>
          Foram selecionadas todas as palavras terminadas em <em>-ar</em>,{" "}
          <em>-er</em>, <em>-ir</em> e <em>-por</em>. Essa primeira filtragem
          resultou em 23.105 vocábulos, entre verbos e não verbos. Após a
          análise ortográfica, 3.568 palavras foram classificadas como não
          verbos e removidas da lista. A classificação considerou o VOLP e o
          Dicionário Houaiss de Conjugação de Verbos.
          <Cite n={3} />
          <Cite n={4} />
        </p>

        <div className={styles.stats_flow}>
          <div className={styles.stats_flow_item}>
            <strong>23.105</strong>
            <span>Vocábulos filtrados</span>
          </div>
          <span className={styles.stats_flow_operator}>−</span>
          <div className={styles.stats_flow_item}>
            <strong>3.568</strong>
            <span>Não verbos removidos</span>
          </div>
          <span className={styles.stats_flow_operator}>=</span>
          <div className={styles.stats_flow_item}>
            <strong>19.537</strong>
            <span>Verbos identificados</span>
          </div>
        </div>

        <p>
          Posteriormente, foi identificada uma duplicidade. Após sua remoção, a
          base passou a conter <strong>19.536 verbos</strong>.
        </p>
      </section>

      <section className={styles.stats_section}>
        <h2>Distribuição por terminação</h2>
        <p>
          Os 19.536 verbos da base estão distribuídos entre quatro terminações:
        </p>

        <div className={styles.stats_distribution}>
          {endings.map(({ label, count, percentage }) => (
            <div className={styles.stats_distribution_item} key={label}>
              <div className={styles.stats_distribution_header}>
                <span className={styles.stats_distribution_label}>{label}</span>
                <span className={styles.stats_distribution_count}>{count}</span>
              </div>
              <div
                className={styles.stats_bar}
                role="img"
                aria-label={`${label}: ${count} verbos, ${percentage}%`}
              >
                <span style={{ width: `${percentage}%` }} />
              </div>
              <span className={styles.stats_percentage}>
                {percentage.toLocaleString("pt-BR")}%
              </span>
            </div>
          ))}
        </div>

        <p className={styles.stats_note}>Total: 19.536 verbos.</p>
      </section>

      <section className={styles.stats_section}>
        <h2>Regularidade e referências de conjugação</h2>
        <p>
          Dos 19.536 verbos, 15.907 possuíam referência de conjugação
          estabelecida no Dicionário Houaiss de Conjugação de Verbos
          <Cite n={4} />, enquanto 3.629 não possuíam. Apesar disso, a maioria
          dos verbos sem referência segue os paradigmas de conjugação das
          respectivas terminações.
        </p>

        <div className={styles.stats_metrics}>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>15.907</span>
            <span className={styles.stats_metric_label}>
              Com referência de conjugação
            </span>
          </div>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>3.629</span>
            <span className={styles.stats_metric_label}>
              Sem referência de conjugação
            </span>
          </div>
        </div>

        <h3>Classificação dos verbos com referência</h3>

        <div className={styles.stats_metrics}>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>15.680</span>
            <span className={styles.stats_metric_label}>Verbos regulares</span>
          </div>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>227</span>
            <span className={styles.stats_metric_label}>
              Verbos irregulares
            </span>
          </div>
        </div>
      </section>

      <section className={styles.stats_section}>
        <h2>Terminações e regras de conjugação</h2>
        <p>
          Os 19.536 verbos foram agrupados em 741 terminações verbais (segmentos
          finais das palavras). A partir desses agrupamentos, foram definidas as
          regras de conjugação utilizadas pelo Gules.
        </p>

        <p>As três terminações com maior número de verbos são:</p>

        <ol className={styles.stats_top_endings}>
          <li>
            <span className={styles.stats_rank}>01</span>
            <span className={styles.stats_ending}>-izar</span>
            <strong>1.591</strong>
            <span className={styles.stats_examples}>
              destiranizar, conscientizar
            </span>
          </li>
          <li>
            <span className={styles.stats_rank}>02</span>
            <span className={styles.stats_ending}>-ear</span>
            <strong>1.431</strong>
            <span className={styles.stats_examples}>vagalumear, tutear</span>
          </li>
          <li>
            <span className={styles.stats_rank}>03</span>
            <span className={styles.stats_ending}>-iar</span>
            <strong>685</strong>
            <span className={styles.stats_examples}>refugiar, irradiar</span>
          </li>
        </ol>
      </section>

      <section className={styles.stats_references}>
        <h2>Notas e referências</h2>
        <ol>
          <li id="ref-1">
            Data do último levantamento: 23 de janeiro de 2024.
          </li>
          <li id="ref-2">
            Prefixos complementados: a, des, in, pre, re, sobre, sub, super e
            trans.
          </li>
          <li id="ref-3">
            Critério de classificação: ausência de registro ortográfico nas
            referências consultadas — VOLP e Dicionário Houaiss de Conjugação de
            Verbos.
          </li>
          <li id="ref-4">
            AZEREDO, José Carlos de.{" "}
            <em>Dicionário Houaiss de conjugação de verbos</em>. 1. ed. Rio de
            Janeiro: PubliFolha, 2012.
          </li>
          <li id="ref-5">
            ACADEMIA BRASILEIRA DE LETRAS.{" "}
            <em>Vocabulário Ortográfico da Língua Portuguesa (VOLP)</em>{" "}
            [Internet]. Disponível em:{" "}
            <a
              href="https://www.academia.org.br/nossa-lingua/busca-no-vocabulario"
              {...link}
            >
              academia.org.br
            </a>
            .
          </li>
        </ol>
      </section>
    </section>
  );
}
