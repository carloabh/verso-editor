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
 * La plataforma en que corre la app: escritorio dentro de Tauri, web en
 * cualquier otro navegador. El resto de src/ usa `plataforma` sin saber
 * cual es (salvo la UI, que mira `plataforma.tipo` para ocultar lo que en
 * la web no existe, como "otra carpeta").
 */
import { isTauri } from "@tauri-apps/api/core";
import { plataformaTauri } from "./tauri";
import { plataformaWeb } from "./web";

export type { EntradaDirectorio, OpcionesGenerarPdf, OpcionesGuardarArchivo, Plataforma } from "./plataforma";

export const plataforma = isTauri() ? plataformaTauri : plataformaWeb;
