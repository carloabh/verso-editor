/**
 * Nombres automaticos correlativos (duplicar seccion, y cualquier otro
 * lugar que genere nombres a partir de uno existente): si el nombre base
 * ya termina en un numero, continua la serie desde ahi ("Verso 2" ->
 * "Verso 3", nunca "Verso 2 2"); si no, arranca en 2 ("Verso" -> "Verso
 * 2"). En ambos casos, salta al primer numero libre contra los nombres
 * existentes.
 */

const RE_NUMERO_FINAL = /^(.*?)\s+(\d+)$/;

export function siguienteNombreCorrelativo(nombreBase: string, nombresExistentes: readonly string[]): string {
  const existentes = new Set(nombresExistentes.map((n) => n.toLowerCase()));
  const coincidencia = RE_NUMERO_FINAL.exec(nombreBase.trim());
  const raiz = coincidencia ? coincidencia[1] : nombreBase.trim();
  let n = coincidencia ? Number(coincidencia[2]) + 1 : 2;
  while (existentes.has(`${raiz} ${n}`.toLowerCase())) n++;
  return `${raiz} ${n}`;
}
