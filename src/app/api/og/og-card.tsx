/**
 * Cartão da imagem Open Graph (1200x630).
 *
 * A identidade repete a marca do cabeçalho da sidebar: "Wiki" em negrito na cor
 * de destaque e "Study" em peso leve na cor secundária (Plus Jakarta Sans).
 *
 * As cores espelham os tokens de `src/app/globals.css` (`--color-*-<tema>`).
 */

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export interface OgTheme {
  label: string;
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  accent: string;
  link: string;
}

export const OG_THEMES = {
  dark: {
    label: "Escuro",
    background: "#232323",
    surface: "#2c2c2c",
    text: "#fafafa",
    textSecondary: "#a2a2a9",
    border: "#30302f",
    accent: "#f97316",
    link: "#7db8f0",
  },
  light: {
    label: "Claro",
    background: "#fbfbfb",
    surface: "#ffffff",
    text: "#19191a",
    textSecondary: "#68686e",
    border: "#e1e1e1",
    accent: "#3284eb",
    link: "#2563a6",
  },
  tokyonight: {
    label: "Tokyo Night",
    background: "#16161e",
    surface: "#1a1b26",
    text: "#c0caf5",
    textSecondary: "#7982a9",
    border: "#292e42",
    accent: "#7aa2f7",
    link: "#7dcfff",
  },
  cafeteria: {
    label: "Cafeteria",
    background: "#f7f3eb",
    surface: "#e8dccb",
    text: "#3e3028",
    textSecondary: "#806b5b",
    border: "#d9c8b4",
    accent: "#596333",
    link: "#496b70",
  },
  savana: {
    label: "Savana",
    background: "#16120e",
    surface: "#211a14",
    text: "#f4e8d1",
    textSecondary: "#b89f7d",
    border: "#3b2d21",
    accent: "#e09f3e",
    link: "#8bbcaf",
  },
  terracota: {
    label: "Terracota",
    background: "#f7efe6",
    surface: "#ede0d1",
    text: "#231914",
    textSecondary: "#6e5649",
    border: "#dfd0c0",
    accent: "#c84b31",
    link: "#527b80",
  },
} as const satisfies Record<string, OgTheme>;

export type OgThemeName = keyof typeof OG_THEMES;

export const DEFAULT_OG_THEME: OgThemeName = "dark";

export function isOgThemeName(value: unknown): value is OgThemeName {
  return typeof value === "string" && Object.hasOwn(OG_THEMES, value);
}

export const OG_TEXT = {
  wiki: "Wiki",
  study: "Study",
  badge: "Vídeos Grátis • YouTube",
  headlineTop: "De estudante",
  headlineBottomPlain: "para",
  headlineBottomAccent: "estudante.",
  subline: "Estudo, organização e cronograma com vídeos gratuitos do YouTube.",
  domain: "wikistudy.vercel.app",
  footerTag: "Estudo • Organização • Cronograma",
} as const;

export function OgCard({ themeName }: { themeName: OgThemeName }) {
  const t: OgTheme = OG_THEMES[themeName];

  return (
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        backgroundColor: t.background,
        color: t.text,
        fontFamily: "Plus Jakarta Sans",
      }}
    >
      {/* Faixa superior sólida na cor de destaque do tema (sem degradê) */}
      <div
        style={{
          display: "flex",
          width: "100%",
          height: 16,
          backgroundColor: t.accent,
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flex: 1,
          padding: "52px 80px 56px",
        }}
      >
        {/* Cabeçalho: Marca WikiStudy + Badge sólido */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{ display: "flex", alignItems: "baseline", fontSize: 52 }}
          >
            <span
              style={{
                color: t.accent,
                fontWeight: 700,
                letterSpacing: "-0.02em",
              }}
            >
              {OG_TEXT.wiki}
            </span>
            <span
              style={{
                color: t.textSecondary,
                fontWeight: 300,
                letterSpacing: "-0.02em",
              }}
            >
              {OG_TEXT.study}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: t.surface,
              border: `2px solid ${t.border}`,
              padding: "10px 18px",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: t.accent,
            }}
          >
            {OG_TEXT.badge}
          </div>
        </div>

        {/* Conteúdo Principal */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 108,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.04em",
              color: t.text,
            }}
          >
            <div style={{ display: "flex" }}>{OG_TEXT.headlineTop}</div>
            <div style={{ display: "flex" }}>
              <span style={{ marginRight: 26 }}>
                {OG_TEXT.headlineBottomPlain}
              </span>
              <span style={{ color: t.accent }}>
                {OG_TEXT.headlineBottomAccent}
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 26,
              fontSize: 28,
              fontWeight: 300,
              lineHeight: 1.35,
              color: t.textSecondary,
            }}
          >
            {OG_TEXT.subline}
          </div>
        </div>

        {/* Rodapé limpo (sem bolinhas) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 24,
            borderTop: `2px solid ${t.border}`,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 700,
              color: t.textSecondary,
              letterSpacing: "-0.01em",
            }}
          >
            {OG_TEXT.domain}
          </div>

          <div
            style={{
              display: "flex",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: t.accent,
            }}
          >
            {OG_TEXT.footerTag}
          </div>
        </div>
      </div>
    </div>
  );
}
