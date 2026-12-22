export interface SectionApi {
  toclevel: number;
  level: string;
  line: string;
  number: string;
  index: string;
  anchor: string;
}

export interface ParseApiResponse {
  error?: {
    code?: string;
    info?: string;
  };
  parse?: {
    title?: string;
    text?: string;
    sections?: SectionApi[];
    redirects?: { from?: string; to?: string }[];
  };
}

export interface SecaoWiktionary {
  titulo: string;
  nivel: number;
  indice: string;
  ancora: string;
  html: string;
}

export interface VerbeteCompleto {
  palavra: string;
  encontrada: boolean;
  redirecionamento?: string;
  secoes: SecaoWiktionary[];
  erro?: string;
}

export interface ExtratorOpcoes {
  fetchImpl?: typeof fetch;
  userAgent?: string;
  timeoutMs?: number;
  /** Total de tentativas (1 = sem retry). */
  tentativas?: number;
  esperaBaseMs?: number;
}

export type RespostaPagina =
  | { tipo: "ok"; data: ParseApiResponse }
  | {
      tipo: "erro";
      status: "nao_encontrada" | "erro_rede" | "erro_parse";
      erro: string;
    };
