/**
 * Guarda un texto generado (Markdown o texto plano) en un archivo:
 * dialogo de guardado de la plataforma, recordando la ultima carpeta
 * usada. En
 * modo de pruebas (`?e2e`, sin backend de Tauri) cae a una descarga de
 * navegador comun -- misma convencion que main.ts para no invocar un
 * puente de Tauri que no existe ahi.
 */
import { plataforma } from "../plataforma";
import { estadoApp } from "../estado/estadoApp";
import { esModoE2E } from "../util/entornoE2E";
import { actualizarConfigApp, leerConfigApp } from "./configApp";

export interface OpcionesExportarArchivo {
  contenido: string;
  /** Nombre de archivo sugerido, con extension (p. ej. "Cancion.md"). */
  nombreSugerido: string;
  extension: string;
  /** Nombre del tipo de archivo mostrado en el filtro del dialogo. */
  nombreFiltro: string;
}

function descargarEnNavegador(contenido: string, nombreArchivo: string): void {
  const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}

/** true si se guardo (o descargo) el archivo; false si el usuario
 * cancelo el dialogo nativo. */
export async function exportarArchivo(opciones: OpcionesExportarArchivo): Promise<boolean> {
  if (esModoE2E()) {
    descargarEnNavegador(opciones.contenido, opciones.nombreSugerido);
    return true;
  }

  const config = await leerConfigApp();
  const carpetaInicial = config.ultimaCarpetaExportacion ?? estadoApp.obtener().album?.ruta ?? null;

  const resultado = await plataforma.guardarArchivo({
    titulo: `Exportar ${opciones.nombreFiltro}`,
    contenido: opciones.contenido,
    nombreSugerido: opciones.nombreSugerido,
    extension: opciones.extension,
    nombreFiltro: opciones.nombreFiltro,
    carpetaInicial,
  });
  if (!resultado) return false;

  if (resultado.carpeta) await actualizarConfigApp({ ultimaCarpetaExportacion: resultado.carpeta });
  return true;
}
