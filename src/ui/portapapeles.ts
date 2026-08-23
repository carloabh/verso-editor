/**
 * Copiar al portapapeles: la cancion completa (tal como se ve en la
 * vista Cancion -- estructura resuelta, repeticiones expandidas, no
 * resueltas omitidas, encabezados en el estilo configurado) o el texto
 * crudo de una sola seccion. Usa el Clipboard API del navegador
 * directamente (funciona igual dentro del WebView de Tauri, sin agregar
 * ningun plugin) -- no hace falta nada nativo para esto.
 */
import { estadoApp } from "../estado/estadoApp";
import type { Seccion } from "../estado/modelo";
import { generarTextoVistaCancion } from "../util/exportarCancion";

async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Boton de la vista Cancion y Ctrl+Shift+C (desde cualquier vista). */
export function copiarCancionActual(): Promise<boolean> {
  const { proyecto, estiloEncabezadoCancion } = estadoApp.obtener();
  return copiarAlPortapapeles(generarTextoVistaCancion(proyecto, estiloEncabezadoCancion));
}

/** "Copiar texto" del menu contextual de una seccion en la barra lateral. */
export function copiarTextoSeccion(seccion: Seccion): Promise<boolean> {
  return copiarAlPortapapeles(seccion.texto);
}
