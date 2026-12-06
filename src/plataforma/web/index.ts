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
 * Plataforma web: los albumes viven en el navegador (IndexedDB) y se
 * sincronizan con el servidor de Verso. Las rutas son virtuales:
 * /documentos/VersoEditor/<album>/<cancion>.verso, igual que en escritorio
 * pero sin disco detras.
 *
 * Hay que llamar a prepararPlataformaWeb antes de usarla (ver main.ts).
 */
import type { Plataforma } from "../plataforma";
import type { Almacen } from "./almacen";
import { ArchivosWeb, carpetaPadreRuta, nombreBaseRuta, unirRutas } from "./archivosWeb";
import { servidorHttp, type Servidor } from "./servidor";
import { CLAVE_CURSOR, Sincronizador, type Resolver } from "./sincronizacion";

interface Web {
  archivos: ArchivosWeb;
  sincronizador: Sincronizador;
  almacen: Almacen;
}

let web: Web | null = null;

function requerir(): Web {
  if (!web) throw new Error("La plataforma web no se preparó (ver prepararPlataformaWeb).");
  return web;
}

/** Sin politica configurada, ante un choque se queda lo local y lo remoto
 * se guarda aparte: nunca se pierde nada. */
const resolverPorDefecto: Resolver = (ruta, _base, local, remoto) =>
  remoto === null || local === null
    ? { contenido: local ?? remoto }
    : { contenido: local, copia: { ruta: `${ruta}.remoto`, contenido: remoto } };

export async function prepararPlataformaWeb(almacen: Almacen, servidor: Servidor = servidorHttp): Promise<Web> {
  const archivos = new ArchivosWeb(almacen);
  await archivos.cargar();
  const sincronizador = new Sincronizador(
    archivos,
    servidor,
    async () => (await almacen.leerMeta<number>(CLAVE_CURSOR)) ?? 0,
    (cursor) => almacen.ponerMeta(CLAVE_CURSOR, cursor),
    resolverPorDefecto
  );
  archivos.alCambiarLocal(() => sincronizador.programar());
  web = { archivos, sincronizador, almacen };
  return web;
}

export function obtenerWeb(): Web {
  return requerir();
}

function descargar(contenido: string, nombre: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const LIMITE_PAGINACION_MS = 45_000;

/** El libro se arma en un marco fuera de la vista (Paged.js pagina ahi) y
 * se manda al dialogo de impresion del navegador, donde se elige "Guardar
 * como PDF". No se abre una pestaña nueva: los bloqueadores de ventanas
 * la frenarian, porque llega despues de leer el album. */
async function imprimirLibro(html: string): Promise<void> {
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  Object.assign(marco.style, { position: "fixed", left: "-10000px", top: "0", width: "1200px", height: "900px", border: "0" });
  document.body.append(marco);
  try {
    const ventana = marco.contentWindow;
    if (!ventana) throw new Error("No se pudo preparar la impresión");
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();

    const inicio = Date.now();
    while (!(ventana as unknown as { __versoPaginacionLista?: boolean }).__versoPaginacionLista) {
      if (Date.now() - inicio > LIMITE_PAGINACION_MS) throw new Error("El libro tardó demasiado en paginarse");
      await new Promise((r) => setTimeout(r, 200));
    }
    ventana.focus();
    ventana.print();
  } finally {
    // En Safari print() vuelve antes de cerrar el dialogo: se espera un
    // poco antes de quitar el marco.
    setTimeout(() => marco.remove(), 60_000);
  }
}

export const plataformaWeb: Plataforma = {
  tipo: "web",

  existe: async (ruta) => requerir().archivos.existe(ruta),
  listarDirectorio: async (ruta) => requerir().archivos.listarDirectorio(ruta),
  leerTexto: async (ruta) => requerir().archivos.leerTexto(ruta),
  escribirTexto: (ruta, contenido) => requerir().archivos.escribirTexto(ruta, contenido),
  crearCarpeta: async (ruta) => requerir().archivos.crearCarpeta(ruta),
  renombrar: (vieja, nueva) => requerir().archivos.renombrar(vieja, nueva),
  eliminar: (ruta) => requerir().archivos.eliminar(ruta),
  eliminarCarpeta: (ruta) => requerir().archivos.eliminarCarpeta(ruta),

  unir: async (...partes) => unirRutas(...partes),
  nombreBase: async (ruta) => nombreBaseRuta(ruta),
  carpetaPadre: async (ruta) => carpetaPadreRuta(ruta),
  carpetaConfiguracion: async () => "/config",
  carpetaDocumentos: async () => "/documentos",

  elegirCarpeta: async () => null,

  async guardarArchivo(o) {
    descargar(o.contenido, o.nombreSugerido, "text/plain;charset=utf-8");
    return { carpeta: null };
  },

  async generarPdf(o) {
    await imprimirLibro(o.html);
    return { carpeta: null };
  },

  suscribirCambiosExternos: (fn) => requerir().sincronizador.suscribirCambios(fn),
};
