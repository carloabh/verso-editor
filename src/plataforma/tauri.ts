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
 * Plataforma de escritorio: disco real via los plugins fs y dialog de
 * Tauri 2, y los dos comandos nativos de src-tauri (papelera y PDF).
 * Es el unico modulo de src/ que importa @tauri-apps.
 */
import { exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from "@tauri-apps/plugin-fs";
import { open, save } from "@tauri-apps/plugin-dialog";
import { appConfigDir, basename, dirname, documentDir, join, tempDir } from "@tauri-apps/api/path";
import { invoke } from "@tauri-apps/api/core";
import type { Plataforma } from "./plataforma";

function rutaInicial(carpeta: string | null, nombre: string): string {
  return carpeta ? `${carpeta}/${nombre}` : nombre;
}

export const plataformaTauri: Plataforma = {
  tipo: "escritorio",

  async existe(ruta) {
    try {
      return await exists(ruta);
    } catch {
      return false;
    }
  },

  async listarDirectorio(ruta) {
    const entradas = await readDir(ruta);
    return entradas.map((e) => ({ nombre: e.name, esArchivo: e.isFile, esCarpeta: e.isDirectory }));
  },

  leerTexto: (ruta) => readTextFile(ruta),
  escribirTexto: (ruta, contenido) => writeTextFile(ruta, contenido),

  async crearCarpeta(ruta) {
    if (!(await plataformaTauri.existe(ruta))) await mkdir(ruta, { recursive: true });
  },

  renombrar: (rutaVieja, rutaNueva) => rename(rutaVieja, rutaNueva),

  /** Papelera del sistema via el comando nativo (crate `trash`); si por
   * algun motivo no esta disponible, borra directamente en vez de dejar la
   * cancion sin poder eliminarse. */
  async eliminar(ruta) {
    try {
      await invoke("mover_a_papelera", { ruta });
    } catch {
      await remove(ruta);
    }
  },

  /** La carpeta entera a la papelera (el crate `trash` acepta carpetas);
   * si no se puede, se borra con todo su contenido. */
  async eliminarCarpeta(ruta) {
    try {
      await invoke("mover_a_papelera", { ruta });
    } catch {
      await remove(ruta, { recursive: true });
    }
  },

  unir: (...partes) => join(...partes),
  nombreBase: (ruta) => basename(ruta),
  carpetaPadre: (ruta) => dirname(ruta),
  carpetaConfiguracion: () => appConfigDir(),
  carpetaDocumentos: () => documentDir(),

  async elegirCarpeta() {
    const resultado = await open({ directory: true, multiple: false });
    return typeof resultado === "string" ? resultado : null;
  },

  async guardarArchivo(o) {
    const ruta = await save({
      title: o.titulo,
      defaultPath: rutaInicial(o.carpetaInicial, o.nombreSugerido),
      filters: [{ name: o.nombreFiltro, extensions: [o.extension] }],
    });
    if (!ruta) return false;
    await writeTextFile(ruta, o.contenido);
    return { carpeta: await dirname(ruta) };
  },

  async generarPdf(o) {
    const rutaPdf = await save({
      title: "Exportar libro PDF",
      defaultPath: rutaInicial(o.carpetaInicial, o.nombreSugerido),
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!rutaPdf) return false;

    const rutaHtml = await join(await tempDir(), `verso-libro-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
    await writeTextFile(rutaHtml, o.html);
    try {
      await invoke("exportar_libro_pdf", { rutaHtml, rutaPdf });
    } finally {
      try {
        await remove(rutaHtml);
      } catch {
        // Best-effort: un temporal que no se pudo borrar no es motivo para
        // reportarle un error al usuario, el PDF ya se genero.
      }
    }
    return { carpeta: await dirname(rutaPdf) };
  },

  suscribirCambiosExternos: () => () => {},
};
