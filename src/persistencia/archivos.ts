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

/** Claves que este editor SI entiende. Todo lo demas se conserva sin
 * interpretarlo (ver ClavesDesconocidas en estado/modelo.ts). */
const CLAVES_PROYECTO = new Set(["titulo", "secciones", "estructura"]);
const CLAVES_SECCION = new Set(["id", "nombre", "texto"]);

/** Las claves de `objeto` que no estan en `conocidas`, tal cual. undefined
 * si no hay ninguna, para no ensuciar el modelo con objetos vacios. */
function extraerDesconocidas(objeto: Record<string, unknown>, conocidas: ReadonlySet<string>): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {};
  let hay = false;
  for (const clave of Object.keys(objeto)) {
    if (conocidas.has(clave)) continue;
    extra[clave] = objeto[clave];
    hay = true;
  }
  return hay ? extra : undefined;
}

/**
 * Un id que no es string pero SI sirve como identidad (numero, booleano)
 * se convierte con String() en vez de regenerarse, y las entradas de
 * estructura reciben exactamente la misma conversion: asi la referencia
 * sobrevive. Regenerar la romperia, y romperla no se ve --
 * migrarEntradaEstructura descarta (null) toda entrada {tipo:"seccion"}
 * cuyo id ya no exista, de modo que esa linea desaparece de la estructura
 * sin dejar rastro.
 *
 * Solo se regenera lo que no puede funcionar como identidad: ausente,
 * null, objeto, array, o una cadena vacia (dos secciones con "" serian
 * indistinguibles entre si). Eso se informa al usuario en vez de hacerse
 * en silencio -- ver `avisos` en leerCancion.
 */
function normalizarId(valor: unknown): { id: string; regenerado: boolean } {
  if (typeof valor === "string" && valor.trim().length > 0) return { id: valor, regenerado: false };
  if (typeof valor === "number" || typeof valor === "boolean") return { id: String(valor), regenerado: false };
  return { id: crypto.randomUUID(), regenerado: true };
}

/** Una entrada de estructura vieja es un string (id de seccion/bloque,
 * de antes de que la estructura guardara lineas no resueltas como
 * texto). Un id que ya no existe se conserva como texto suelto en vez de
 * perderse. Una entrada ya en el formato nuevo se valida y se deja
 * pasar; cualquier otra cosa (dato corrupto) se descarta. */
function migrarEntradaEstructura(entrada: unknown, idsValidos: ReadonlySet<string>): EntradaEstructura | null {
  // Misma conversion que normalizarId aplica a los ids de seccion: si el
  // archivo trae el id como numero en los dos lados, la referencia se
  // resuelve igual.
  if (typeof entrada === "string" || typeof entrada === "number" || typeof entrada === "boolean") {
    const id = String(entrada);
    return idsValidos.has(id) ? { tipo: "seccion", id } : { tipo: "texto", texto: id };
  }
  if (entrada && typeof entrada === "object") {
    const e = entrada as { tipo?: unknown; id?: unknown; texto?: unknown };
    if (e.tipo === "seccion" && (typeof e.id === "string" || typeof e.id === "number" || typeof e.id === "boolean")) {
      const id = String(e.id);
      if (idsValidos.has(id)) return { tipo: "seccion", id };
    }
    if (e.tipo === "texto" && typeof e.texto === "string" && e.texto.length > 0) {
      return { tipo: "texto", texto: e.texto };
    }
  }
  return null;
}

export interface ProyectoLeido {
  proyecto: ProyectoVerso;
  /** Problemas encontrados al leer que el usuario deberia saber. Vacio en
   * el caso normal. Hoy solo se reportan los ids regenerados: son el unico
   * arreglo que puede corromper la cancion (rompe las referencias de
   * estructura). */
  avisos: string[];
}

function migrarSeccion(crudo: Record<string, unknown>, avisos: string[]): Seccion {
  const { id, regenerado } = normalizarId(crudo.id);
  const nombre = typeof crudo.nombre === "string" ? crudo.nombre : "Sin nombre";
  if (regenerado) {
    avisos.push(`La sección «${nombre}» tenía un identificador inválido y se le asignó uno nuevo. Si aparecía en la estructura, revisá que siga ahí.`);
  }
  return {
    id,
    nombre,
    texto: typeof crudo.texto === "string" ? crudo.texto : "",
    desconocido: extraerDesconocidas(crudo, CLAVES_SECCION),
  };
}

function migrarProyecto(datos: unknown): ProyectoLeido {
  const crudo = (datos ?? {}) as ProyectoVersoViejo & { secciones?: unknown };
  const avisos: string[] = [];

  const secciones: Seccion[] = Array.isArray(crudo.secciones)
    ? (crudo.secciones as unknown[]).map((s) => migrarSeccion((s ?? {}) as Record<string, unknown>, avisos))
    : Array.isArray(crudo.bloques)
      ? crudo.bloques.map((b) => migrarSeccion((b ?? {}) as unknown as Record<string, unknown>, avisos))
      : [];

  const idsValidos = new Set(secciones.map((s) => s.id));
  const estructura: EntradaEstructura[] = Array.isArray(crudo.estructura)
    ? (crudo.estructura as unknown[])
        .map((e) => migrarEntradaEstructura(e, idsValidos))
        .filter((e): e is EntradaEstructura => e !== null)
    : [];

  // El formato viejo guardaba las secciones en "bloques": si venimos de
  // ahi, esa clave ya se consumio y no es "desconocida". "ordenBanco" del
  // formato viejo tampoco: se ignora a proposito (ver ProyectoVersoViejo).
  const conocidasRaiz = Array.isArray(crudo.secciones)
    ? CLAVES_PROYECTO
    : new Set([...CLAVES_PROYECTO, "bloques", "ordenBanco"]);

  return {
    proyecto: {
      titulo: typeof crudo.titulo === "string" ? crudo.titulo : "Sin título",
      secciones,
      estructura,
      desconocido: extraerDesconocidas(crudo as Record<string, unknown>, conocidasRaiz),
    },
    avisos,
  };
}

export async function leerCancion(ruta: string): Promise<ProyectoLeido> {
  const texto = await readTextFile(ruta);
  return migrarProyecto(JSON.parse(texto));
}

/**
 * JSON indentado a proposito: los .verso deben ser legibles/versionables.
 * La indentacion la pone serializarVerso y no JSON.stringify, que expande
 * cada par [inicio, fin) del analisis prosodico a cuatro lineas y haria
 * ilegible justamente lo que este comentario promete.
 *
 * Crea la carpeta del album si todavia no existe (recursive:true es un
 * no-op si ya esta ahi): asi un album "virtual" que nunca toco disco se
 * materializa solo, en su primer guardado real, sin ningun paso previo
 * explicito de "crear carpeta".
 */
/**
 * Convierte el proyecto en el objeto que se escribe al .verso. Existe para
 * que `desconocido` NUNCA aparezca como clave propia en el archivo: sus
 * claves se re-expanden en el nivel al que pertenecen, y la propia
 * `desconocido` desaparece.
 *
 * Nunca serializar un ProyectoVerso con JSON.stringify directo: eso
 * escribiria `"desconocido": {...}` anidado y, al releerlo, esa clave
 * pasaria a ser "desconocida" a su vez, anidandose una vez mas en cada
 * guardado.
 *
 * Las claves conocidas van primero para que el archivo mantenga su orden
 * canonico; las desconocidas se agregan al final. No pueden pisarse entre
 * si: extraerDesconocidas justamente excluye las conocidas.
 */
function aObjetoDeArchivo(proyecto: ProyectoVerso): Record<string, unknown> {
  return {
    titulo: proyecto.titulo,
    secciones: proyecto.secciones.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      texto: s.texto,
      ...s.desconocido,
    })),
    estructura: proyecto.estructura,
    ...proyecto.desconocido,
  };
}

/**
 * Ancho maximo de una linea colapsada. Si se pasa, ese arreglo se expande
 * como lo haria JSON.stringify(_, null, 2).
 *
 * 200 y no 80/120 porque el modo de fallar importa mas que el ancho: al
 * expandirse, un arreglo de pares ocupa CUATRO lineas por par, asi que el
 * umbral castiga justo a los versos mas largos, que es donde mas duele.
 * Medido sobre el corpus real (94 versos), la linea de silabas mas larga
 * da 111 columnas y la mediana 69: con 200 no se expande ningun verso
 * real, y queda margen de sobra para poesia de verso largo. Por encima de
 * eso ya no se esta mirando un verso sino una linea patologica (un parrafo
 * pegado de una sola vez), y ahi expandir es mas inspeccionable.
 *
 * Una linea colapsada sigue siendo UNA linea en el diff: cambiar una
 * silaba reescribe el verso entero, que es exactamente la unidad
 * semantica que uno quiere ver cambiar junta.
 */
const ANCHO_MAXIMO_COLAPSADO = 200;

function esNumeroFinito(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

/** Solo se colapsan los arreglos de numeros y los de arreglos de numeros
 * (los pares [inicio, fin) del analisis prosodico). Nada mas: un arreglo
 * de objetos o de strings se sigue indentando como siempre. */
function esColapsable(valor: unknown): valor is unknown[] {
  if (!Array.isArray(valor) || valor.length === 0) return false;
  return valor.every(esNumeroFinito) || valor.every((v) => Array.isArray(v) && v.length > 0 && v.every(esNumeroFinito));
}

function colapsar(arreglo: unknown[]): string {
  const pieza = (v: unknown) => (Array.isArray(v) ? `[${v.map((n) => JSON.stringify(n)).join(",")}]` : JSON.stringify(v));
  return `[${arreglo.map(pieza).join(",")}]`;
}

/**
 * JSON con la misma indentacion de dos espacios que JSON.stringify(_,
 * null, 2) -- byte a byte identico para cualquier estructura sin arreglos
 * numericos, que es todo lo que hay hoy en un .verso -- pero colapsando a
 * una sola linea los arreglos de numeros.
 *
 * Existe por lo que viene: los pares [inicio, fin) del analisis prosodico
 * ocupan cuatro lineas cada uno con la indentacion por defecto, lo que
 * rompe la premisa de que un .verso sea legible y versionable a mano
 * (ver el comentario de guardarCancion).
 *
 * `columna` es donde arranca el valor en su linea, contando la sangria y
 * la clave: sin eso el umbral se mediria mal justo en los casos anidados.
 */
function serializarVerso(valor: unknown, sangria = "", columna = 0): string {
  if (valor === null || typeof valor !== "object") return JSON.stringify(valor) ?? "null";

  if (Array.isArray(valor)) {
    if (valor.length === 0) return "[]";
    if (esColapsable(valor)) {
      const linea = colapsar(valor);
      if (columna + linea.length <= ANCHO_MAXIMO_COLAPSADO) return linea;
    }
    const dentro = `${sangria}  `;
    const elementos = valor.map((v) => dentro + serializarVerso(v, dentro, dentro.length));
    return `[\n${elementos.join(",\n")}\n${sangria}]`;
  }

  const objeto = valor as Record<string, unknown>;
  const claves = Object.keys(objeto).filter((k) => objeto[k] !== undefined);
  if (claves.length === 0) return "{}";
  const dentro = `${sangria}  `;
  const entradas = claves.map((clave) => {
    const prefijo = `${dentro}${JSON.stringify(clave)}: `;
    return prefijo + serializarVerso(objeto[clave], dentro, prefijo.length);
  });
  return `{\n${entradas.join(",\n")}\n${sangria}}`;
}

export async function guardarCancion(carpetaAlbum: string, ruta: string, proyecto: ProyectoVerso): Promise<void> {
  if (!(await existeCarpeta(carpetaAlbum))) await mkdir(carpetaAlbum, { recursive: true });
  await writeTextFile(ruta, serializarVerso(aObjetoDeArchivo(proyecto)));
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
