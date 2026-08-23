/**
 * Formato del desglose de conteo silabico para el hover del margen (ver
 * ui/panelInfo.ts y editor/base.ts): expone datos que YA calcula
 * AnalisisVerso (motor/silabeo.ts) -- ningun calculo nuevo, solo
 * presentacion. `calcularConteoMostrado` es la unica pieza de "calculo"
 * real, y es una resta trivial ya documentada en DesgloseConteo.
 */
import type { AnalisisVerso, TipoAcento } from "../motor/silabeo";
import type { ModoConteo } from "../estado/modelo";

const ETIQUETA_ACENTO: Record<TipoAcento, string> = {
  aguda: "aguda",
  llana: "llana",
  esdrujula: "esdrújula",
  sobresdrujula: "sobresdrújula",
};

function signoAjuste(n: number): string {
  return n >= 0 ? `+ ${n}` : `- ${Math.abs(n)}`;
}

function ultimaPalabraDeLinea(texto: string): string {
  let ultima = "";
  for (const coincidencia of texto.matchAll(/\p{L}+/gu)) ultima = coincidencia[0];
  return ultima || texto.trim();
}

function textoSinalefas(analisis: AnalisisVerso): string {
  const aplicadas = analisis.sinalefas.filter((s) => s.aplicada);
  if (aplicadas.length === 0) return "";
  const lista = aplicadas.map((s) => `${s.palabraAnterior}‿${s.palabraSiguiente}`).join(", ");
  return ` · sinalefa: ${lista}`;
}

/** El numero de silabas a MOSTRAR segun el modo de conteo: "metrico" es
 * el total ya ajustado por la ley del acento final (equivalente a
 * analisis.silabasTotales); "silabico" es el mismo conteo SIN ese
 * ajuste -- palabra por palabra, con sinalefas, pero sin el +1/-1/-2
 * final ("lo que se canta, silaba por silaba"). */
export function calcularConteoMostrado(analisis: AnalisisVerso, modo: ModoConteo): number {
  const { desglose } = analisis;
  return modo === "metrico" ? desglose.total : desglose.sumaSilabasPorPalabra - desglose.sinalefasAplicadas;
}

/** Texto "titulo|descripcion" (ver textosInfo.ts#info) con el desglose de
 * una linea, para mostrar en el panel de informacion al pasar el mouse
 * sobre su numero de silabas en el margen. En modo silabico, menciona
 * entre parentesis cual seria el conteo metrico, para no perder la
 * referencia. */
export function infoDesgloseConteo(analisis: AnalisisVerso, modo: ModoConteo): string {
  const { desglose, acentuacionFinal } = analisis;
  const silabico = desglose.sumaSilabasPorPalabra - desglose.sinalefasAplicadas;
  const etiqueta = ultimaPalabraDeLinea(analisis.linea);
  const categoria = ETIQUETA_ACENTO[acentuacionFinal];
  const sinalefas = textoSinalefas(analisis);

  const descripcion =
    modo === "metrico"
      ? `${silabico} sílabas ${signoAjuste(desglose.ajusteAcentoFinal)} (${categoria}) = ${desglose.total}${sinalefas}`
      : `${silabico} sílabas (métrico: ${desglose.total})${sinalefas}`;

  return `${etiqueta}|${descripcion}`;
}
