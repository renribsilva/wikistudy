import React from "react";

interface WikiStudyLogoProps extends React.SVGProps<SVGSVGElement> {
  showText?: boolean;
  theme?: "light" | "dark" | "neutral";
}

export default function WikiStudyLogo({
  showText = true,
  theme = "dark",
  className,
  ...props
}: WikiStudyLogoProps) {
  // Cores semânticas consistentes com o seu design system
  const colors = {
    dark: {
      primary: "#6366f1", // Indigo vibrante (Wiki / Conexão)
      secondary: "#38bdf8", // Sky blue / Ciano (Estudo / Futuro)
      tertiary: "#818cf8", // Indigo claro / Link
      textMain: "#f4f6fb", // Branco gelo
      textHighlight: "#38bdf8",
      glow: "rgba(99, 102, 241, 0.25)",
    },
    light: {
      primary: "#4f46e5", // Indigo forte
      secondary: "#0284c7", // Sky profundo
      tertiary: "#6366f1",
      textMain: "#0f172a", // Slate-900
      textHighlight: "#0284c7",
      glow: "rgba(79, 70, 229, 0.1)",
    },
    neutral: {
      primary: "currentColor",
      secondary: "currentColor",
      tertiary: "currentColor",
      textMain: "currentColor",
      textHighlight: "currentColor",
      glow: "transparent",
    },
  }[theme];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={showText ? "0 0 196 40" : "0 0 40 40"}
      fill="none"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient
          id="ws-grad-left"
          x1="4"
          y1="6"
          x2="18"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="100%" stopColor={colors.tertiary} />
        </linearGradient>
        <linearGradient
          id="ws-grad-right"
          x1="36"
          y1="6"
          x2="22"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={colors.secondary} />
          <stop offset="100%" stopColor={colors.primary} />
        </linearGradient>
        <linearGradient
          id="ws-grad-center"
          x1="15"
          y1="12"
          x2="25"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>

        {/* Efeito sutil de brilho/profundidade */}
        <filter
          id="ws-glow"
          x="-4"
          y="-4"
          width="48"
          height="48"
          filterUnits="userSpaceOnUse"
        >
          <feDropShadow
            dx="0"
            dy="2"
            stdDeviation="3"
            floodColor={colors.primary}
            floodOpacity="0.25"
          />
        </filter>
      </defs>

      {/* ÍCONE / SÍMBOLO (Sempre visível) */}
      <g filter={theme !== "neutral" ? "url(#ws-glow)" : undefined}>
        {/* Páginas esquerdas / Asa do W - Conhecimento Aberto */}
        <path
          d="M17.5 7.5 C15.5 5.5, 11.5 5.2, 8.5 7.2 C5.5 9.2, 4.0 13.0, 4.0 18.0 C4.0 24.5, 7.5 31.5, 12.0 34.0 C14.5 35.4, 17.5 34.5, 19.0 32.5 L19.0 12.0 Z"
          fill="url(#ws-grad-left)"
          opacity="0.95"
        />

        {/* Páginas direitas / Asa do W - Aprendizado e Extensão */}
        <path
          d="M22.5 7.5 C24.5 5.5, 28.5 5.2, 31.5 7.2 C34.5 9.2, 36.0 13.0, 36.0 18.0 C36.0 24.5, 32.5 31.5, 28.0 34.0 C25.5 35.4, 22.5 34.5, 21.0 32.5 L21.0 12.0 Z"
          fill="url(#ws-grad-right)"
          opacity="0.95"
        />

        {/* Núcleo central - Vértice do W, encadernação e conexões */}
        <path
          d="M18.5 10.5 L15.5 25.5 C15.2 27.0, 16.5 28.5, 18.0 28.5 C19.2 28.5, 20.2 27.5, 20.5 26.3 L23.5 13.0 Z"
          fill="url(#ws-grad-center)"
        />

        <path d="M20 30.5 L18 34.5 L22 34.5 Z" fill={colors.secondary} />

        {/* Nós/Nodos de conexão de conhecimento (estilo Wiki/Grafo) */}
        <circle cx="11.5" cy="11.5" r="1.75" fill="#ffffff" opacity="0.9" />
        <circle cx="28.5" cy="11.5" r="1.75" fill="#ffffff" opacity="0.9" />
        <circle cx="10.0" cy="22.0" r="1.5" fill="#ffffff" opacity="0.8" />
        <circle cx="30.0" cy="22.0" r="1.5" fill="#ffffff" opacity="0.8" />
        <line
          x1="11.5"
          y1="11.5"
          x2="10.0"
          y2="22.0"
          stroke="#ffffff"
          strokeWidth="0.75"
          strokeDasharray="1.5 1"
          opacity="0.5"
        />
        <line
          x1="28.5"
          y1="11.5"
          x2="30.0"
          y2="22.0"
          stroke="#ffffff"
          strokeWidth="0.75"
          strokeDasharray="1.5 1"
          opacity="0.5"
        />
      </g>

      {/* TEXTO (WikiStudy) */}
      {showText && (
        <g id="ws-typography">
          <text
            x="48"
            y="26"
            fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
            fontSize="18.5"
            fontWeight="800"
            letterSpacing="-0.035em"
            fill={colors.textMain}
          >
            Wiki
            <tspan fontWeight="400" fill={colors.textHighlight}>
              Study
            </tspan>
          </text>
        </g>
      )}
    </svg>
  );
}
