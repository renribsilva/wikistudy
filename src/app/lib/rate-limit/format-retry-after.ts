/**
 * Texto curto para "tente novamente em ...", arredondando para cima.
 *
 * Fica em arquivo próprio (sem importar banco nem `server-only`) para poder
 * ser testado isoladamente. `rate-limit.ts` o reexporta.
 */
export function formatRetryAfter(seconds: number): string {
  if (seconds <= 60) return "1 minuto";
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} minutos`;

  const hours = Math.ceil(seconds / 3600);
  return hours === 1 ? "1 hora" : `${hours} horas`;
}
