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
  { label: "ar", count: "17.617", percentage: 90.18 },
  { label: "er", count: "957", percentage: 4.9 },
  { label: "ir", count: "915", percentage: 4.68 },
  { label: "por", count: "47", percentage: 0.24 },
];

export default function EstatisticasGules() {
  return (
    <section>
      <header>
        <h2>A dimensão do Gules</h2>
        <div>O Gules pode conjugar</div>
        <div className={styles.stats_highlight}>
          <span>
            <strong className={styles.stats_highlight_value}>19.536</strong>
          </span>
          <span>verbos.</span>
        </div>

        <p>
          Nesta seção, encontra-se um resumo do processo que deu origem à
          ferramenta: da seleção dos vocábulos à organização das regras
          utilizadas na conjugação.
        </p>

        <p className={styles.stats_highlight_obs}>
          Último levantamento: 23 de janeiro de 2024.
        </p>
      </header>

      <section>
        <h2>Expansão da base de origem</h2>

        <p>
          O trabalho começou com o dicionário ortográfico do LibreOffice, que
          reúne 312.369 vocábulos. A essa lista foram acrescentados 3.891
          verbos, principalmente formas prefixadas de verbos que já estavam
          presentes na base
          <Cite n={2} />. Com a expansão, o conjunto passou a reunir 316.260
          vocábulos.
        </p>

        <div className={styles.stats_metrics}>
          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>312.369</span>
            <span className={styles.stats_metric_label}>
              Vocábulos de origem
            </span>
          </div>

          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>+3.891</span>
            <span className={styles.stats_metric_label}>
              Verbos acrescentados
            </span>
          </div>

          <div className={styles.stats_metric}>
            <span className={styles.stats_metric_value}>316.260</span>
            <span className={styles.stats_metric_label}>
              Vocábulos após a expansão
            </span>
          </div>
        </div>
      </section>

      <section>
        <h2>Seleção e filtragem dos vocábulos</h2>

        <p>
          Da lista expandida, foram selecionadas as palavras terminadas em{" "}
          <em>-ar</em>, <em>-er</em>, <em>-ir</em> e <em>-por</em>. Essa seleção
          reuniu 23.105 vocábulos, incluindo verbos e palavras de outras classes
          gramaticais.
        </p>

        <p>
          Em seguida, os vocábulos foram conferidos com o Dicionário Houaiss de
          Conjugação de Verbos
          <Cite n={3} /> e o Vocabulário Ortográfico da Língua Portuguesa (VOLP)
          <Cite n={4} />. Nessa etapa, 3.568 palavras foram identificadas como
          não verbos e retiradas da lista
          <Cite n={5} />.
        </p>

        <div className={styles.stats_flow}>
          <div className={styles.stats_flow_item}>
            <strong>23.105</strong>
            <span>Vocábulos selecionados</span>
          </div>

          <span className={styles.stats_flow_operator}>−</span>

          <div className={styles.stats_flow_item}>
            <strong>3.568</strong>
            <span>Palavras descartadas</span>
          </div>

          <span className={styles.stats_flow_operator}>=</span>

          <div className={styles.stats_flow_item}>
            <strong>19.537</strong>
            <span>Verbos identificados</span>
          </div>
        </div>

        <p>
          Na conferência final, foi encontrada uma duplicidade. Após sua
          remoção, a base ficou com 19.536 verbos distintos.
        </p>
      </section>

      <section>
        <h2>Distribuição por terminação</h2>

        <p>
          Os verbos identificados estão distribuídos entre quatro terminações:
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

      <section>
        <h2>Regularidade e referências de conjugação</h2>

        <p>
          Dos 19.536 verbos, 15.907 tinham uma referência de conjugação no
          Dicionário Houaiss de Conjugação de Verbos. Os outros 3.629 não
          possuíam referência individual nessa obra. Ainda assim, a maioria dos
          verbos desse segundo grupo segue os paradigmas de conjugação
          correspondentes às suas terminações, com base nos estudos de Salum
          <Cite n={6} />.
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

        <p>
          Entre os verbos que possuíam referência de conjugação, a classificação
          identificou os seguintes grupos:
        </p>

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

      <section>
        <h2>Terminações e regras de conjugação</h2>

        <p>
          Para definir as regras de conjugação, os 19.536 verbos foram agrupados
          em 741 terminações verbais. Cada terminação corresponde a um segmento
          final compartilhado por um conjunto de verbos. Esses agrupamentos
          serviram de base para organizar as regras utilizadas pelo Gules.
        </p>

        <p>As três terminações com mais verbos são:</p>

        <ol className={styles.stats_top_endings}>
          <li>
            <span className={styles.stats_rank}>01</span>
            <span className={styles.stats_ending}>izar</span>
            <strong>1.591</strong>
            <span className={styles.stats_examples}>
              destiranizar, conscientizar
            </span>
          </li>

          <li>
            <span className={styles.stats_rank}>02</span>
            <span className={styles.stats_ending}>ear</span>
            <strong>1.431</strong>
            <span className={styles.stats_examples}>vagalumear, tutear</span>
          </li>

          <li>
            <span className={styles.stats_rank}>03</span>
            <span className={styles.stats_ending}>iar</span>
            <strong>685</strong>
            <span className={styles.stats_examples}>refugiar, irradiar</span>
          </li>
        </ol>
      </section>

      <section className="references">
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
            AZEREDO, JC. <em>Dicionário Houaiss de conjugação de verbos</em>. 1.
            ed. Rio de Janeiro: PubliFolha, 2012.
          </li>

          <li id="ref-4">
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

          <li id="ref-5">
            Critério de classificação: ausência de registro ortográfico nas
            referências consultadas.
          </li>

          <li id="ref-6">
            SALUM, MEL. Morfologia do verbo português em obras de referência
            [tese]. São Paulo: Faculdade de Filosofia, Letras e Ciências
            Humanas, Universidade de São Paulo; 2007. Disponível em:{" "}
            <a
              href="https://doi.org/10.11606/T.8.2007.tde-04102007-143455"
              {...link}
            >
              doi.org/10.11606/T.8.2007.tde-04102007-143455
            </a>
            .
          </li>
        </ol>
      </section>
    </section>
  );
}
