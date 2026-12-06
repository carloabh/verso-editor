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
 * La plataforma en que corre la app. Hoy solo existe la de escritorio; la
 * web se elige aca cuando exista, sin que el resto de src/ cambie.
 */
import { plataformaTauri } from "./tauri";

export type { EntradaDirectorio, OpcionesGenerarPdf, OpcionesGuardarArchivo, Plataforma } from "./plataforma";

export const plataforma = plataformaTauri;
