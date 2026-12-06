/**
 * Generadores puros de texto para copiar/exportar la VISTA CANCION:
 * estructura resuelta (repeticiones expandidas, lineas no resueltas
 * omitidas -- no hay seccion que mostrar para esas), en tres formas:
 *  - el texto "tal como se ve" en la vista Cancion (misma funcion que
 *    arma el documento editable de EditorCancion -- ver
 *    editor/rutasCancion.ts#construirDocumentoCancion -- asi que lo que
 *    se copia es exactamente lo que se ve, encabezados con el estilo
 *    configurado incluido).
 *  - Markdown para archivo (.md): encabezados SIEMPRE "## Nombre" --
 *    sintaxis Markdown real, no el estilo configurable de la vista.
 *  - Texto plano para archivo (.txt): nombres de seccion en mayusculas.
 * Sin ninguna dependencia de CodeMirror ni del DOM: testeable como
 * funciones puras.
 */
import type { EstiloEncabezadoCancion, ProyectoVerso } from "../estado/modelo";
import { construirDocumentoCancion, type OcurrenciaSeccion } from "../editor/rutasCancion";

/** La estructura resuelta contra el banco de secciones: cada aparicion
 * (repetida o no) resuelta a su seccion real, en el orden en que se
 * canta. Las lineas de estructura que todavia no coinciden con ninguna
 * seccion ("lineas rojas") se omiten -- no hay texto que copiar para
 * ellas. */
export function obtenerOcurrenciasResueltas(proyecto: ProyectoVerso): OcurrenciaSeccion[] {
  const { secciones, estructura } = proyecto;
  return estructura
    .filter((entrada) => entrada.tipo === "seccion")
    .map((entrada) => secciones.find((s) => s.id === entrada.id))
    .filter((seccion): seccion is NonNullable<typeof seccion> => seccion !== undefined)
    .map((seccion) => ({ seccionId: seccion.id, nombreSeccion: seccion.nombre, texto: seccion.texto }));
}

/** El texto exacto que se ve (y se edita) en la vista Cancion, en el
 * estilo de encabezado activo -- lo que copian el boton de la vista y
 * Ctrl+Shift+C. */
export function generarTextoVistaCancion(proyecto: ProyectoVerso, estilo: EstiloEncabezadoCancion): string {
  return construirDocumentoCancion(obtenerOcurrenciasResueltas(proyecto), estilo).texto;
}

export interface OpcionesExportacion {
  incluirNombresSeccion: boolean;
  incluirCabecera: boolean;
}

/** Markdown: "# Titulo" + "*Artista*" (si hay cabecera activa), luego
 * cada seccion como "## Nombre" + su texto. `artista` vacio (o solo
 * espacios) omite esa linea sin quejarse -- es el caso normal si el
 * usuario nunca completo "Nombre del artista" en Configuracion. */
export function generarMarkdown(proyecto: ProyectoVerso, artista: string, opciones: OpcionesExportacion): string {
  const ocurrencias = obtenerOcurrenciasResueltas(proyecto);
  const partes: string[] = [];

  if (opciones.incluirCabecera) {
    partes.push(`# ${proyecto.titulo}`);
    if (artista.trim().length > 0) partes.push(`*${artista.trim()}*`);
  }

  for (const oc of ocurrencias) {
    partes.push(opciones.incluirNombresSeccion ? `## ${oc.nombreSeccion}\n\n${oc.texto}` : oc.texto);
  }

  return `${partes.join("\n\n").trim()}\n`;
}

/** Texto plano: titulo + artista (si hay cabecera activa) en lineas
 * separadas, luego cada seccion con su nombre en MAYUSCULAS solo en su
 * linea, una linea en blanco entre secciones. */
export function generarTextoPlano(proyecto: ProyectoVerso, artista: string, opciones: OpcionesExportacion): string {
  const ocurrencias = obtenerOcurrenciasResueltas(proyecto);
  const partes: string[] = [];

  if (opciones.incluirCabecera) {
    const lineasCabecera = [proyecto.titulo];
    if (artista.trim().length > 0) lineasCabecera.push(artista.trim());
    partes.push(lineasCabecera.join("\n"));
  }

  for (const oc of ocurrencias) {
    partes.push(opciones.incluirNombresSeccion ? `${oc.nombreSeccion.toUpperCase()}\n${oc.texto}` : oc.texto);
  }

  return `${partes.join("\n\n").trim()}\n`;
}

export interface CancionDeAlbum {
  titulo: string;
  ocurrencias: OcurrenciaSeccion[];
}

/** El album entero en Markdown: "# Album" + "*Artista*" (si hay cabecera
 * activa), luego cada cancion como "## Titulo" y sus secciones como
 * "### Nombre". El titulo de cada cancion va siempre: sin el, las
 * canciones se pegarian unas con otras. */
export function generarMarkdownAlbum(
  album: string,
  canciones: CancionDeAlbum[],
  artista: string,
  opciones: OpcionesExportacion
): string {
  const partes: string[] = [];
  if (opciones.incluirCabecera) {
    partes.push(`# ${album}`);
    if (artista.trim().length > 0) partes.push(`*${artista.trim()}*`);
  }
  for (const cancion of canciones) {
    partes.push(`## ${cancion.titulo}`);
    for (const oc of cancion.ocurrencias) {
      partes.push(opciones.incluirNombresSeccion ? `### ${oc.nombreSeccion}\n\n${oc.texto}` : oc.texto);
    }
  }
  return `${partes.join("\n\n").trim()}\n`;
}

/** El album entero en texto plano: cada cancion con su titulo subrayado
 * con "=", las secciones como en generarTextoPlano. */
export function generarTextoPlanoAlbum(
  album: string,
  canciones: CancionDeAlbum[],
  artista: string,
  opciones: OpcionesExportacion
): string {
  const partes: string[] = [];
  if (opciones.incluirCabecera) {
    const lineas = [album.toUpperCase()];
    if (artista.trim().length > 0) lineas.push(artista.trim());
    partes.push(lineas.join("\n"));
  }
  for (const cancion of canciones) {
    const bloque = [`${cancion.titulo}\n${"=".repeat(Math.max(cancion.titulo.length, 3))}`];
    for (const oc of cancion.ocurrencias) {
      bloque.push(opciones.incluirNombresSeccion ? `${oc.nombreSeccion.toUpperCase()}\n${oc.texto}` : oc.texto);
    }
    partes.push(bloque.join("\n\n"));
  }
  return `${partes.join("\n\n\n").trim()}\n`;
}
