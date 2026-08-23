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
 * Acceso a disco: un album es una carpeta, cada cancion es un archivo
 * .verso (JSON indentado, inspeccionable/versionable). Todo el acceso a
 * disco de la app pasa por aca -- via los plugins fs y dialog de Tauri 2.
 * No importa nada del motor: es pura lectura/escritura de archivos.
 */
import { exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from "@tauri-apps/plugin-fs";
import { open } from "@tauri-apps/plugin-dialog";
import { basename, dirname, join } from "@tauri-apps/api/path";
import { invoke } from "@tauri-apps/api/core";
import type { EntradaEstructura, ProyectoVerso, Seccion } from "../estado/modelo";

const EXTENSION = ".verso";

/** Diálogo nativo para elegir una carpeta: usado para "abrir álbum en otra
 * carpeta" (fuera de la raíz) y para elegir la carpeta raíz de álbumes en
 * Configuración. Reservado para exportar en el futuro -- no se usa para
 * "nuevo álbum", que ya no necesita diálogo. */
export async function elegirCarpeta(): Promise<string | null> {
  const resultado = await open({ directory: true, multiple: false });
  return typeof resultado === "string" ? resultado : null;
}

export async function existeCarpeta(ruta: string): Promise<boolean> {
  try {
    return await exists(ruta);
  } catch {
    return false;
  }
}

/** Nombre de archivo/carpeta valido a partir de un titulo: sin caracteres
 * que los sistemas de archivos no toleran. El titulo y el nombre de
 * archivo (sin extension) se mantienen siempre sincronizados. */
export function sanearNombreArchivo(nombre: string): string {
  const limpio = nombre.trim().replace(/[/\\?%*:|"<>]/g, "-").replace(/\s+/g, " ");
  return limpio.length > 0 ? limpio : "Sin título";
}

export async function rutaCancion(carpetaAlbum: string, nombre: string): Promise<string> {
  return join(carpetaAlbum, `${sanearNombreArchivo(nombre)}${EXTENSION}`);
}

export async function rutaAlbum(carpetaRaiz: string, nombre: string): Promise<string> {
  return join(carpetaRaiz, sanearNombreArchivo(nombre));
}

/** Nombre de un album a partir de su ruta (el nombre de su carpeta). */
export async function nombreDeAlbum(ruta: string): Promise<string> {
  return basename(ruta);
}

/** Nombres (sin extension) de las canciones de un album, ordenados. Si la
 * carpeta todavia no existe en disco (album virtual sin guardar todavia),
 * devuelve una lista vacia en vez de fallar. */
export async function listarCanciones(carpetaAlbum: string): Promise<string[]> {
  if (!(await existeCarpeta(carpetaAlbum))) return [];
  const entradas = await readDir(carpetaAlbum);
  return entradas
    .filter((e) => e.isFile && e.name.toLowerCase().endsWith(EXTENSION))
    .map((e) => e.name.slice(0, -EXTENSION.length))
    .sort((a, b) => a.localeCompare(b));
}

/** Nombres de las subcarpetas de la carpeta raiz de albumes (cada una es
 * un album). Vacia si la raiz todavia no existe. */
export async function listarAlbumes(carpetaRaiz: string): Promise<string[]> {
  if (!(await existeCarpeta(carpetaRaiz))) return [];
  const entradas = await readDir(carpetaRaiz);
  return entradas
    .filter((e) => e.isDirectory)
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
}

/** Nombre unico (sin colisionar con canciones existentes de la carpeta),
 * ignorando opcionalmente el nombre actual (para renombrar sin chocar
 * contra si mismo). "Coro" -> "Coro 2" si ya existe, etc. */
export async function nombreUnicoDeCancion(carpetaAlbum: string, base: string, ignorarNombre?: string): Promise<string> {
  const limpio = sanearNombreArchivo(base);
  const existentes = new Set(
    (await listarCanciones(carpetaAlbum))
      .filter((n) => n.toLowerCase() !== ignorarNombre?.toLowerCase())
      .map((n) => n.toLowerCase())
  );
  if (!existentes.has(limpio.toLowerCase())) return limpio;
  let n = 2;
  while (existentes.has(`${limpio} ${n}`.toLowerCase())) n++;
  return `${limpio} ${n}`;
}

/** Igual que nombreUnicoDeCancion pero contra los albumes de la carpeta
 * raiz: evita que "Nuevo álbum" pise silenciosamente una carpeta
 * existente con el mismo nombre. */
export async function nombreUnicoDeAlbum(carpetaRaiz: string, base: string): Promise<string> {
  const limpio = sanearNombreArchivo(base);
  const existentes = new Set((await listarAlbumes(carpetaRaiz)).map((n) => n.toLowerCase()));
  if (!existentes.has(limpio.toLowerCase())) return limpio;
  let n = 2;
  while (existentes.has(`${limpio} ${n}`.toLowerCase())) n++;
  return `${limpio} ${n}`;
}

/** Formato viejo (previo a las secciones planas): bloques con "tipo" y un
 * catalogo. Se migra en lectura -- "tipo" se ignora sin romper nada. El
 * banco ya no tiene orden propio (se infiere del nombre), asi que un
 * eventual "ordenBanco" del archivo simplemente se ignora. */
interface ProyectoVersoViejo {
  titulo?: unknown;
  bloques?: Array<{ id?: unknown; nombre?: unknown; texto?: unknown }>;
  estructura?: unknown;
}

/** Una entrada de estructura vieja es un string (id de seccion/bloque,
 * de antes de que la estructura guardara lineas no resueltas como
 * texto). Un id que ya no existe se conserva como texto suelto en vez de
 * perderse. Una entrada ya en el formato nuevo se valida y se deja
 * pasar; cualquier otra cosa (dato corrupto) se descarta. */
function migrarEntradaEstructura(entrada: unknown, idsValidos: ReadonlySet<string>): EntradaEstructura | null {
  if (typeof entrada === "string") {
    return idsValidos.has(entrada) ? { tipo: "seccion", id: entrada } : { tipo: "texto", texto: entrada };
  }
  if (entrada && typeof entrada === "object") {
    const e = entrada as { tipo?: unknown; id?: unknown; texto?: unknown };
    if (e.tipo === "seccion" && typeof e.id === "string" && idsValidos.has(e.id)) {
      return { tipo: "seccion", id: e.id };
    }
    if (e.tipo === "texto" && typeof e.texto === "string" && e.texto.length > 0) {
      return { tipo: "texto", texto: e.texto };
    }
  }
  return null;
}

function migrarProyecto(datos: unknown): ProyectoVerso {
  const crudo = (datos ?? {}) as ProyectoVersoViejo & { secciones?: unknown };

  const secciones: Seccion[] = Array.isArray(crudo.secciones)
    ? (crudo.secciones as unknown[]).map((s) => {
        const seccion = s as { id?: unknown; nombre?: unknown; texto?: unknown };
        return {
          id: typeof seccion.id === "string" ? seccion.id : crypto.randomUUID(),
          nombre: typeof seccion.nombre === "string" ? seccion.nombre : "Sin nombre",
          texto: typeof seccion.texto === "string" ? seccion.texto : "",
        };
      })
    : Array.isArray(crudo.bloques)
      ? crudo.bloques.map((b) => ({
          id: typeof b.id === "string" ? b.id : crypto.randomUUID(),
          nombre: typeof b.nombre === "string" ? b.nombre : "Sin nombre",
          texto: typeof b.texto === "string" ? b.texto : "",
        }))
      : [];

  const idsValidos = new Set(secciones.map((s) => s.id));
  const estructura: EntradaEstructura[] = Array.isArray(crudo.estructura)
    ? (crudo.estructura as unknown[])
        .map((e) => migrarEntradaEstructura(e, idsValidos))
        .filter((e): e is EntradaEstructura => e !== null)
    : [];

  return {
    titulo: typeof crudo.titulo === "string" ? crudo.titulo : "Sin título",
    secciones,
    estructura,
  };
}

export async function leerCancion(ruta: string): Promise<ProyectoVerso> {
  const texto = await readTextFile(ruta);
  return migrarProyecto(JSON.parse(texto));
}

/**
 * JSON indentado a proposito: los .verso deben ser legibles/versionables.
 * Crea la carpeta del album si todavia no existe (recursive:true es un
 * no-op si ya esta ahi): asi un album "virtual" que nunca toco disco se
 * materializa solo, en su primer guardado real, sin ningun paso previo
 * explicito de "crear carpeta".
 */
export async function guardarCancion(carpetaAlbum: string, ruta: string, proyecto: ProyectoVerso): Promise<void> {
  if (!(await existeCarpeta(carpetaAlbum))) await mkdir(carpetaAlbum, { recursive: true });
  await writeTextFile(ruta, JSON.stringify(proyecto, null, 2));
}

export async function renombrarCancion(carpetaAlbum: string, rutaVieja: string, nuevoNombre: string): Promise<string> {
  const rutaNueva = await rutaCancion(carpetaAlbum, nuevoNombre);
  if (rutaNueva !== rutaVieja) await rename(rutaVieja, rutaNueva);
  return rutaNueva;
}

/** Renombra la carpeta del album (queda dentro del mismo padre en el que
 * ya estaba, sea o no la carpeta raiz configurada). Si ya existe una
 * carpeta con el nombre destino, no renombra -- devuelve `ok:false` para
 * que quien llama avise en vez de pisarla o fusionarla. */
export async function renombrarAlbum(rutaVieja: string, nuevoNombre: string): Promise<{ ok: true; ruta: string } | { ok: false }> {
  const carpetaPadre = await dirname(rutaVieja);
  const rutaNueva = await join(carpetaPadre, sanearNombreArchivo(nuevoNombre));
  if (rutaNueva === rutaVieja) return { ok: true, ruta: rutaVieja };
  if (await existeCarpeta(rutaNueva)) return { ok: false };
  await rename(rutaVieja, rutaNueva);
  return { ok: true, ruta: rutaNueva };
}

/** Mueve el archivo a la papelera del sistema via el comando nativo
 * (crate `trash`); si por algun motivo no esta disponible, borra
 * directamente en vez de dejar la cancion sin poder eliminarse. */
export async function eliminarCancion(ruta: string): Promise<void> {
  try {
    await invoke("mover_a_papelera", { ruta });
  } catch {
    await remove(ruta);
  }
}
