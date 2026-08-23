/**
 * Logica pura del render editable de la VISTA CANCION: como se arma el
 * documento a partir de las apariciones (ocurrencias) de la estructura,
 * donde quedan los encabezados protegidos, y a que seccion pertenece
 * cualquier posicion del documento. Deliberadamente sin ninguna
 * dependencia de CodeMirror -- EditorCancion.ts es la unica que conecta
 * esto con transacciones/decoraciones reales, lo que permite testear el
 * ruteo de ediciones sin levantar un editor.
 */
import type { EstiloEncabezadoCancion } from "../estado/modelo";

export interface OcurrenciaSeccion {
  seccionId: string;
  nombreSeccion: string;
  texto: string;
}

/** Un encabezado -- INTOCABLE -- en coordenadas del documento concatenado.
 * Su texto exacto ("# Nombre" o "[Nombre]", ver EstiloEncabezadoCancion)
 * es pura presentacion: la proteccion/ruteo de aca abajo funciona igual
 * en cualquiera de los dos formatos, porque todo se maneja por posicion,
 * nunca reconociendo el texto. `ocurrencia` es el indice (0-based, orden
 * de aparicion en la estructura) que identifica esta aparicion puntual,
 * ya que una misma seccion puede repetirse. */
export interface EncabezadoInfo {
  seccionId: string;
  ocurrencia: number;
  from: number;
  to: number;
}

function formatearEncabezado(nombre: string, estilo: EstiloEncabezadoCancion): string {
  return estilo === "corchete" ? `[${nombre}]` : `# ${nombre}`;
}

/** Encabezado + el rango de su cuerpo (el texto editable que pertenece a
 * esa aparicion), en coordenadas del documento ACTUAL -- se recalcula en
 * cada edicion a partir de los encabezados (que si se mapean a traves de
 * los cambios). */
export interface RangoOcurrencia {
  seccionId: string;
  ocurrencia: number;
  headerFrom: number;
  headerTo: number;
  bodyFrom: number;
  bodyTo: number;
}

/** Arma el texto concatenado (encabezado + cuerpo, por cada aparicion, SIN
 * lineas en blanco separadoras -- el espaciado visual entre secciones es
 * puramente CSS, ver EditorCancion) y la posicion exacta de cada
 * encabezado dentro de ese texto. `estilo` decide el formato del
 * encabezado ("# Nombre" por defecto, o "[Nombre]") -- ver
 * EstiloEncabezadoCancion; esta MISMA funcion es la que arma tanto el
 * documento editable de EditorCancion como el texto que se copia/exporta
 * desde la vista Cancion, asi que ambos quedan identicos por
 * construccion. */
export function construirDocumentoCancion(
  ocurrencias: readonly OcurrenciaSeccion[],
  estilo: EstiloEncabezadoCancion = "numeral"
): {
  texto: string;
  encabezados: EncabezadoInfo[];
} {
  let texto = "";
  const encabezados: EncabezadoInfo[] = [];

  ocurrencias.forEach((oc, ocurrencia) => {
    if (texto.length > 0) texto += "\n";
    const from = texto.length;
    texto += formatearEncabezado(oc.nombreSeccion, estilo);
    const to = texto.length;
    encabezados.push({ seccionId: oc.seccionId, ocurrencia, from, to });
    if (oc.texto.length > 0) texto += `\n${oc.texto}`;
  });

  return { texto, encabezados };
}

/** Deriva, a partir de las posiciones ACTUALES de los encabezados (ya
 * mapeadas a traves de los cambios del documento), el rango de cuerpo de
 * cada aparicion: desde justo despues del salto de linea del encabezado
 * hasta justo antes del salto de linea que separa con el siguiente
 * encabezado (o el final del documento, para la ultima aparicion). */
export function calcularRangos(encabezados: readonly EncabezadoInfo[], longitudDoc: number): RangoOcurrencia[] {
  return encabezados.map((encabezado, indice) => {
    const siguiente = encabezados[indice + 1];
    const bodyFrom = Math.min(encabezado.to + 1, longitudDoc);
    const bodyToBruto = siguiente ? siguiente.from - 1 : longitudDoc;
    const bodyTo = Math.max(bodyFrom, bodyToBruto);
    return {
      seccionId: encabezado.seccionId,
      ocurrencia: encabezado.ocurrencia,
      headerFrom: encabezado.from,
      headerTo: encabezado.to,
      bodyFrom,
      bodyTo,
    };
  });
}

/** El rango cuyo cuerpo contiene `posicion` (limites inclusive: el cursor
 * justo al principio o al final del cuerpo cuenta como "dentro"). */
export function encontrarRangoPorPosicion(
  rangos: readonly RangoOcurrencia[],
  posicion: number
): RangoOcurrencia | undefined {
  return rangos.find((r) => posicion >= r.bodyFrom && posicion <= r.bodyTo);
}

/** El rango cuyo encabezado O cuerpo contiene `posicion` -- usado para el
 * resaltado de apariciones hermanas (el cursor puede estar sobre el
 * encabezado, no solo el cuerpo). */
export function encontrarOcurrenciaPorPosicion(
  rangos: readonly RangoOcurrencia[],
  posicion: number
): RangoOcurrencia | undefined {
  return rangos.find((r) => posicion >= r.headerFrom && posicion <= r.bodyTo);
}

/**
 * Verdadero si una edicion -- rango `[fromA, toA)` en coordenadas del
 * documento VIEJO, con `textoInsertado` -- toca el texto del encabezado
 * (from/to en esas mismas coordenadas viejas). El unico caso permitido es
 * insertar un salto de linea justo al final: Enter ahi crea una linea en
 * la seccion, no rompe el encabezado.
 */
export function tocaEncabezado(
  fromA: number,
  toA: number,
  textoInsertado: string,
  encabezado: { from: number; to: number }
): boolean {
  if (fromA === toA && fromA === encabezado.to && textoInsertado.startsWith("\n")) return false;
  return fromA <= encabezado.to && toA >= encabezado.from;
}
