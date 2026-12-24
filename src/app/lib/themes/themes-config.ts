export interface ThemeConfig {
  label: string;
  description: string;
  colors: {
    name: string;
    variable: string;
  }[];
}

export const THEME_CONFIG = {
  tokyonight: {
    label: "Tokyo Night",
    description:
      "Uma identidade noturna inspirada em Tóquio, com azuis, violetas, cianos e acentos vibrantes.",
    colors: [
      { name: "Background", variable: "--color-bg-primary-tokyonight" },
      {
        name: "Background secundário",
        variable: "--color-bg-secondary-tokyonight",
      },
      { name: "Texto principal", variable: "--color-txt-primary-tokyonight" },
      {
        name: "Texto secundário",
        variable: "--color-txt-secondary-tokyonight",
      },
      { name: "Borda", variable: "--color-border-button-tokyonight" },
      { name: "Accent", variable: "--color-accent-tokyonight" },
      { name: "Link", variable: "--color-link-tokyonight" },
      { name: "Sucesso", variable: "--color-success-tokyonight" },
      { name: "Aviso", variable: "--color-warning-tokyonight" },
      { name: "Erro", variable: "--color-error-tokyonight" },
    ],
  },

  cafeteria: {
    label: "Cafeteria",
    description:
      "Tons quentes de creme, caramelo e café com destaque verde oliva.",
    colors: [
      { name: "Background", variable: "--color-bg-primary-cafeteria" },
      {
        name: "Background secundário",
        variable: "--color-bg-secondary-cafeteria",
      },
      { name: "Texto principal", variable: "--color-txt-primary-cafeteria" },
      {
        name: "Texto secundário",
        variable: "--color-txt-secondary-cafeteria",
      },
      { name: "Borda", variable: "--color-border-button-cafeteria" },
      { name: "Accent", variable: "--color-accent-cafeteria" },
      { name: "Link", variable: "--color-link-cafeteria" },
      { name: "Sucesso", variable: "--color-success-cafeteria" },
      { name: "Aviso", variable: "--color-warning-cafeteria" },
      { name: "Erro", variable: "--color-error-cafeteria" },
    ],
  },

  savana: {
    label: "Savana",
    description:
      "Tons profundos de terra, marfim e ouro solar, inspirados nas paisagens e tecidos africanos.",
    colors: [
      { name: "Background", variable: "--color-bg-primary-savana" },
      {
        name: "Background secundário",
        variable: "--color-bg-secondary-savana",
      },
      { name: "Texto principal", variable: "--color-txt-primary-savana" },
      {
        name: "Texto secundário",
        variable: "--color-txt-secondary-savana",
      },
      { name: "Borda", variable: "--color-border-button-savana" },
      { name: "Accent", variable: "--color-accent-savana" },
      { name: "Link", variable: "--color-link-savana" },
      { name: "Sucesso", variable: "--color-success-savana" },
      { name: "Aviso", variable: "--color-warning-savana" },
      { name: "Erro", variable: "--color-error-savana" },
    ],
  },

  terracota: {
    label: "Terracotta Dawn",
    description:
      "Tema claro editorial com fundo marfim-areia, tipografia espresso e destaque em terracota queimada.",
    colors: [
      { name: "Background", variable: "--color-bg-primary-terracota" },
      {
        name: "Background secundário",
        variable: "--color-bg-secondary-terracota",
      },
      { name: "Texto principal", variable: "--color-txt-primary-terracota" },
      {
        name: "Texto secundário",
        variable: "--color-txt-secondary-terracota",
      },
      { name: "Borda", variable: "--color-border-button-terracota" },
      { name: "Accent", variable: "--color-accent-terracota" },
      { name: "Link", variable: "--color-link-terracota" },
      { name: "Sucesso", variable: "--color-success-terracota" },
      { name: "Aviso", variable: "--color-warning-terracota" },
      { name: "Erro", variable: "--color-error-terracota" },
    ],
  },
} as const satisfies Record<string, ThemeConfig>;

export type OptionalTheme = keyof typeof THEME_CONFIG;

export const OPTIONAL_THEMES = Object.keys(THEME_CONFIG) as OptionalTheme[];

export const DEFAULT_THEME_VALUES = ["system", "light", "dark"] as const;

export type DefaultTheme = (typeof DEFAULT_THEME_VALUES)[number];

/** Qualquer tema que pode ser salvo nas preferências do usuário. */
export type SavedTheme = DefaultTheme | OptionalTheme;

export const SAVED_THEMES: readonly SavedTheme[] = [
  ...DEFAULT_THEME_VALUES,
  ...OPTIONAL_THEMES,
];
