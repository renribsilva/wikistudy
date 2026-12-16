export interface AccentColor {
  background: string;
  foreground: string;
}

const accentColors: AccentColor[] = [
  {
    background: "#3284eb",
    foreground: "#ffffff",
  },
  {
    background: "#f97316",
    foreground: "#232323",
  },
  {
    background: "#7aa2f7",
    foreground: "#232323",
  },
  {
    background: "#596333",
    foreground: "#ffffff",
  },
  {
    background: "#e09f3e",
    foreground: "#232323",
  },
  {
    background: "#c84b31",
    foreground: "#ffffff",
  },
];

export function getRandomAccentColor(): AccentColor {
  return accentColors[Math.floor(Math.random() * accentColors.length)];
}

interface EmailLayoutInput {
  content: string;
  origin: string;
  accentColor: AccentColor;
}

export function createEmailLayout({
  content,
  origin,
  accentColor,
}: EmailLayoutInput): string {
  const legalLinks = [
    { label: "Termos de Uso", path: "/tos" },
    { label: "Privacidade", path: "/privicy" },
    { label: "Cookies", path: "/cookies" },
  ];

  const links = legalLinks
    .map(
      ({ label, path }) =>
        `<a
          href="${origin}${path}"
          style="color: #777777; text-decoration: underline;"
        >${label}</a>`,
    )
    .join(" · ");

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <title>WikiStudy</title>
      </head>

      <body style="
        margin: 0;
        padding: 32px 16px;
        background-color: #fbfbfb;
        font-family: Arial, Helvetica, sans-serif;
        color: #232323;
      ">
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
        >
          <tr>
            <td align="center">
              <table
                role="presentation"
                width="100%"
                cellspacing="0"
                cellpadding="0"
                border="0"
                style="
                  max-width: 480px;
                  background-color: #ffffff;
                  border: 1px solid #e5e5e5;
                  border-radius: 10px;
                  overflow: hidden;
                "
              >
                <tr>
                  <td style="
                    padding: 20px 28px;
                    border-bottom: 1px solid #e5e5e5;
                  ">
                    <span style="
                      font-size: 40px;
                      font-weight: 300;
                      letter-spacing: -0.8px;
                      color: #232323;
                    ">
                      <span style="
                        color: ${accentColor.background};
                        font-weight: 700;
                      ">Wiki</span>Study
                    </span>
                  </td>
                </tr>

                <tr>
                  <td style="
                    padding: 32px 28px;
                    font-size: 15px;
                    line-height: 1.6;
                    color: #444444;
                  ">
                    ${content}
                  </td>
                </tr>

                <tr>
                  <td style="
                    padding: 16px 28px;
                    border-top: 1px solid #e5e5e5;
                    font-size: 12px;
                    line-height: 1.7;
                    color: #888888;
                  ">
                    <table
                      role="presentation"
                      cellspacing="0"
                      cellpadding="0"
                      border="0"
                    >
                      <tr>
                        <td style="padding-bottom: 8px;">
                          Esta mensagem foi enviada automaticamente pelo WikiStudy.
                        </td>
                      </tr>
                      <tr>
                        <td>
                          ${links}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}
