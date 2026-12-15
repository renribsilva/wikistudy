/**
 * Cartão da imagem Open Graph (1200x630).
 *
 * Hierarquia: a marca (WikiStudy) é o elemento principal; "De estudante para
 * estudante" é o subtítulo; "100% gratuito" é o selo de destaque.
 * A marca repete a do cabeçalho da sidebar: "Wiki" em negrito na cor de
 * destaque e "Study" em peso leve (fonte padrão do ImageResponse, sem arquivos de fonte).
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
  subtitlePlain: "De estudante para",
  subtitleAccent: "estudante.",
  free: "100% gratuito",
  freeNote: "Sem planos pagos.",
  domain: "wikistudy.vercel.app",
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
      }}
    >
      <div
        style={{
          display: "flex",
          width: "100%",
          height: 18,
          backgroundColor: t.accent,
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flex: 1,
          padding: "40px 80px 48px",
        }}
      >
        {/* Selo 100% gratuito */}
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              backgroundColor: t.accent,
              color: t.background,
              padding: "12px 28px",
              borderRadius: 999,
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: "-0.01em",
            }}
          >
            {OG_TEXT.free}
          </div>
          <div
            style={{
              display: "flex",
              marginLeft: 24,
              fontSize: 26,
              fontWeight: 400,
              color: t.textSecondary,
            }}
          >
            {OG_TEXT.freeNote}
          </div>
        </div>

        {/* Marca (principal) + subtítulo */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              fontSize: 220,
              lineHeight: 1,
              letterSpacing: "-0.045em",
            }}
          >
            <span style={{ color: t.accent, fontWeight: 700 }}>
              {OG_TEXT.wiki}
            </span>
            <span style={{ color: t.textSecondary, fontWeight: 400 }}>
              {OG_TEXT.study}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 18,
              fontSize: 52,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: t.text,
            }}
          >
            <span style={{ marginRight: 14 }}>{OG_TEXT.subtitlePlain}</span>
            <span style={{ color: t.accent }}>{OG_TEXT.subtitleAccent}</span>
          </div>
        </div>

        {/* Rodapé */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 20,
            borderTop: `2px solid ${t.border}`,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 24,
              fontWeight: 700,
              color: t.textSecondary,
            }}
          >
            {OG_TEXT.domain}
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            {(Object.keys(OG_THEMES) as OgThemeName[]).map((name) => (
              <div
                key={name}
                style={{
                  display: "flex",
                  width: 28,
                  height: 28,
                  marginLeft: 12,
                  borderRadius: 999,
                  backgroundColor: OG_THEMES[name].accent,
                  border:
                    name === themeName
                      ? `4px solid ${t.text}`
                      : `2px solid ${t.border}`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
