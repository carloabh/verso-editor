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
 * Lo unico que la app necesita del entorno en que corre: guardar y leer
 * texto en rutas, dialogos de abrir/guardar y generar el libro-PDF.
 *
 * Existe para que la misma app corra en dos lados sin que src/persistencia
 * sepa en cual esta:
 * - escritorio (Tauri): rutas reales del disco, dialogos nativos, PDF por
 *   WebView2 -- ver ./tauri.ts;
 * - web: un album sigue siendo "una carpeta con archivos .verso", pero las
 *   rutas son virtuales y el contenido vive en el navegador y en el
 *   servidor.
 *
 * Las rutas son cadenas opacas para quien llama: solo se arman y se
 * desarman con unir / nombreBase / carpetaPadre de la propia plataforma,
 * nunca concatenando "/" a mano.
 */

export interface EntradaDirectorio {
  nombre: string;
  esArchivo: boolean;
  esCarpeta: boolean;
}

export interface OpcionesGuardarArchivo {
  /** Titulo del dialogo de guardado. */
  titulo: string;
  contenido: string;
  /** Nombre de archivo sugerido, con extension (p. ej. "Cancion.md"). */
  nombreSugerido: string;
  extension: string;
  /** Nombre del tipo de archivo mostrado en el filtro del dialogo. */
  nombreFiltro: string;
  /** Carpeta donde abre el dialogo; null = la que elija el sistema. */
  carpetaInicial: string | null;
}

export interface OpcionesGenerarPdf {
  /** HTML completo, con Paged.js ya incluido (ver armarHtmlParaImprimir). */
  html: string;
  nombreSugerido: string;
  carpetaInicial: string | null;
}

export interface Plataforma {
  /** Escritorio: carpetas reales y dialogos nativos. Web: albumes en el
   * navegador, sincronizados con el servidor; sin "otra carpeta". */
  readonly tipo: "escritorio" | "web";

  // --- Archivos ---
  existe(ruta: string): Promise<boolean>;
  listarDirectorio(ruta: string): Promise<EntradaDirectorio[]>;
  leerTexto(ruta: string): Promise<string>;
  escribirTexto(ruta: string, contenido: string): Promise<void>;
  /** Crea la carpeta y las que falten en el camino; no-op si ya existe. */
  crearCarpeta(ruta: string): Promise<void>;
  renombrar(rutaVieja: string, rutaNueva: string): Promise<void>;
  /** Manda el archivo a la papelera si el entorno la tiene; si no, lo borra. */
  eliminar(ruta: string): Promise<void>;
  /** Lo mismo para una carpeta entera, con todo lo que tiene adentro. */
  eliminarCarpeta(ruta: string): Promise<void>;

  // --- Rutas ---
  unir(...partes: string[]): Promise<string>;
  nombreBase(ruta: string): Promise<string>;
  carpetaPadre(ruta: string): Promise<string>;
  /** Donde vive config.json. */
  carpetaConfiguracion(): Promise<string>;
  /** Donde se crea por defecto la carpeta raiz de albumes. */
  carpetaDocumentos(): Promise<string>;

  // --- Dialogos y salidas ---
  /** null si el usuario cancelo. */
  elegirCarpeta(): Promise<string | null>;
  /** Guarda un texto donde elija el usuario. Devuelve la carpeta en que
   * quedo (para recordarla en la proxima exportacion; null si el entorno
   * no la conoce, p. ej. una descarga del navegador), o false si el
   * usuario cancelo. */
  guardarArchivo(opciones: OpcionesGuardarArchivo): Promise<{ carpeta: string | null } | false>;
  /** Misma convencion que guardarArchivo. */
  generarPdf(opciones: OpcionesGenerarPdf): Promise<{ carpeta: string | null } | false>;

  /** Avisa cuando archivos cambian por algo ajeno a esta ventana (en la
   * web: otro dispositivo, via el servidor). En escritorio no pasa. */
  suscribirCambiosExternos(fn: (rutas: string[]) => void): () => void;
}
