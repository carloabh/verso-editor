/**
 * Configuracion de la app (no de un album puntual): ultimo album/cancion
 * abiertos, carpeta raiz donde viven los albumes, y preferencias de
 * edicion (fuente). Guardada como JSON en la carpeta de configuracion de
 * la plataforma (en escritorio, el app config dir de Tauri).
 */
import { plataforma } from "../plataforma";
import type { AlcanceRima, EstiloEncabezadoCancion, ModoConteo, ModoRima, PaletaRima, SubmodoRimasInternas } from "../estado/modelo";

export type FuenteEditor = "monoespaciada" | "proporcional";

export interface ConfigApp {
  ultimoAlbum: string | null;
  ultimaCancion: string | null;
  /** null = todavia no se eligio una explicitamente: se usa
   * carpetaRaizPorDefecto(). */
  carpetaRaizAlbumes: string | null;
  fuenteEditor: FuenteEditor;
  /** Para las exportaciones futuras (no se usa todavia en ningun .verso ni
   * export real). */
  nombreArtista: string;
  /** Estado colapsado/expandido del panel de informacion (barra lateral). */
  panelInfoColapsado: boolean;
  /** Modo del resaltado de rimas (Consonante/Asonante/Internas/Apagado). */
  modoRima: ModoRima;
  /** Alcance del analisis de rimas en la vista Cancion (por seccion o
   * cancion completa). */
  alcanceRima: AlcanceRima;
  /** Tipo de coincidencia del modo Internas (experimental): consonante,
   * asonante o ambas. */
  submodoRimasInternas: SubmodoRimasInternas;
  /** Metrico (con ley del acento final) o silabico (sin ese ajuste). */
  modoConteo: ModoConteo;
  /** Paleta de colores del resaltado de rimas: estandar o accesible. */
  paletaRima: PaletaRima;
  /** Refuerzo por forma (subrayado propio por grupo) ademas del color. */
  distinguirGruposPorForma: boolean;
  /** Formato de encabezado en la vista Cancion ("# Nombre" o "[Nombre]"). */
  estiloEncabezadoCancion: EstiloEncabezadoCancion;
  /** Ultima carpeta usada para exportar un archivo (.md/.txt o el libro
   * PDF) -- null si todavia no se exporto nunca. */
  ultimaCarpetaExportacion: string | null;
  /** Año mostrado en la portada del libro-PDF (Fase de exportación 2a).
   * El año actual por defecto -- el usuario lo cambia si corresponde
   * (p. ej. un álbum que se termina de escribir el año siguiente). */
  anioPortada: number;
}

const CONFIG_VACIA: ConfigApp = {
  ultimoAlbum: null,
  ultimaCancion: null,
  carpetaRaizAlbumes: null,
  fuenteEditor: "monoespaciada",
  nombreArtista: "",
  panelInfoColapsado: false,
  modoRima: "apagado",
  alcanceRima: "seccion",
  submodoRimasInternas: "consonante",
  modoConteo: "metrico",
  paletaRima: "estandar",
  distinguirGruposPorForma: false,
  estiloEncabezadoCancion: "numeral",
  ultimaCarpetaExportacion: null,
  anioPortada: new Date().getFullYear(),
};

async function rutaConfig(): Promise<string> {
  const dir = await plataforma.carpetaConfiguracion();
  await plataforma.crearCarpeta(dir);
  return plataforma.unir(dir, "config.json");
}

export async function leerConfigApp(): Promise<ConfigApp> {
  try {
    const ruta = await rutaConfig();
    const texto = await plataforma.leerTexto(ruta);
    return { ...CONFIG_VACIA, ...(JSON.parse(texto) as Partial<ConfigApp>) };
  } catch {
    return CONFIG_VACIA;
  }
}

export async function guardarConfigApp(config: ConfigApp): Promise<void> {
  const ruta = await rutaConfig();
  await plataforma.escribirTexto(ruta, JSON.stringify(config, null, 2));
}

/** Lee-modifica-escribe: `guardarConfigApp` reemplaza el archivo entero,
 * asi que actualizar solo un campo (p. ej. el ultimo album) sin pasar por
 * aca pisaria silenciosamente el resto (carpeta raiz, fuente) con sus
 * valores por defecto. */
export async function actualizarConfigApp(cambios: Partial<ConfigApp>): Promise<void> {
  const actual = await leerConfigApp();
  await guardarConfigApp({ ...actual, ...cambios });
}

/** Documentos/VersoEditor: el default si el usuario nunca eligio una
 * carpeta raiz de albumes explicita. */
export async function carpetaRaizPorDefecto(): Promise<string> {
  const documentos = await plataforma.carpetaDocumentos();
  return plataforma.unir(documentos, "VersoEditor");
}

export async function obtenerCarpetaRaiz(config: ConfigApp): Promise<string> {
  return config.carpetaRaizAlbumes ?? (await carpetaRaizPorDefecto());
}

/** Recuerda donde quedo el usuario, para reabrirlo al iniciar. Vive aca
 * (no en flujoAlbum.ts) para que autosave.ts tambien pueda llamarlo
 * despues de un guardado exitoso sin crear un import circular. */
export async function recordarUltimoAlbum(carpetaAlbum: string, nombreCancion: string): Promise<void> {
  await actualizarConfigApp({ ultimoAlbum: carpetaAlbum, ultimaCancion: nombreCancion });
}
