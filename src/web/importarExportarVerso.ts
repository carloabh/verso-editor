/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * Puente entre la app de escritorio y la web: traer .verso del disco al
 * album abierto (arrastrandolos a la ventana o con el comando "Importar
 * canciones"), y descargar la cancion abierta como .verso para llevarla
 * al escritorio.
 *
 * Se importa el texto del archivo tal cual (no se reescribe): asi las
 * claves que este editor no conoce viajan intactas, igual que en disco.
 */
import { estadoApp } from "../estado/estadoApp";
import * as archivos from "../persistencia/archivos";
import * as autosave from "../persistencia/autosave";
import { plataforma } from "../plataforma";
import { mostrarToast } from "../ui/toast";

const esVerso = (archivo: File) => archivo.name.toLowerCase().endsWith(".verso");

export async function importarArchivosVerso(lista: File[]): Promise<void> {
  const album = estadoApp.obtener().album;
  if (!album) return;
  const versos = lista.filter(esVerso);
  if (versos.length === 0) {
    mostrarToast("Solo se pueden importar archivos .verso");
    return;
  }

  await autosave.guardarInmediato();
  let importadas = 0;
  for (const archivo of versos) {
    const texto = await archivo.text();
    try {
      JSON.parse(texto);
    } catch {
      mostrarToast(`✗ «${archivo.name}» no es un .verso válido`);
      continue;
    }
    const nombre = await archivos.nombreUnicoDeCancion(album.ruta, archivo.name.slice(0, -".verso".length));
    // El titulo va siempre junto al nombre de archivo: si hubo que
    // desambiguarlo ("Coro 2"), el titulo de adentro se ajusta.
    const datos = JSON.parse(texto) as Record<string, unknown>;
    const contenido = datos.titulo === nombre ? texto : archivos.serializarVerso({ ...datos, titulo: nombre });
    await plataforma.crearCarpeta(album.ruta);
    await plataforma.escribirTexto(await archivos.rutaCancion(album.ruta, nombre), contenido);
    importadas++;
  }

  if (importadas > 0) {
    estadoApp.actualizarListaCanciones(await archivos.listarCanciones(album.ruta));
    mostrarToast(importadas === 1 ? "✓ 1 canción importada" : `✓ ${importadas} canciones importadas`);
  }
}

/** Selector de archivos del sistema (en el iPad, la app Archivos). */
export function elegirEImportar(): void {
  const entrada = document.createElement("input");
  entrada.type = "file";
  entrada.accept = ".verso";
  entrada.multiple = true;
  entrada.addEventListener("change", () => {
    void importarArchivosVerso([...(entrada.files ?? [])]);
  });
  entrada.click();
}

export async function descargarCancionActual(): Promise<void> {
  const album = estadoApp.obtener().album;
  if (!album) return;
  await autosave.guardarInmediato();
  await plataforma.guardarArchivo({
    titulo: "Descargar canción",
    contenido: await plataforma.leerTexto(album.cancionRuta),
    nombreSugerido: `${archivos.sanearNombreArchivo(album.cancionNombre)}.verso`,
    extension: "verso",
    nombreFiltro: "Canción de Verso",
    carpetaInicial: null,
  });
}

/** Soltar .verso en cualquier parte de la ventana los importa. */
export function activarArrastrarYSoltar(): void {
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    void importarArchivosVerso([...e.dataTransfer.files]);
  });
}
