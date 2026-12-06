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
 * Donde guarda la version web sus archivos en el dispositivo: IndexedDB,
 * para que todo siga disponible sin conexion. Cada archivo es un registro
 * con lo que hace falta para sincronizarlo (ver ./sincronizacion.ts).
 */

export interface RegistroArchivo {
  ruta: string;
  /** null = borrado (se conserva el registro hasta que el servidor lo sepa). */
  contenido: string | null;
  /** Contenido de la ultima version del servidor que vio este dispositivo:
   * la base para combinar si el servidor cambio mientras tanto. */
  base: string | null;
  /** Version del servidor de la que parte `contenido` (0 = nunca subido). */
  version: number;
  /** Hay cambios locales que el servidor todavia no tiene. */
  pendiente: boolean;
}

export interface Almacen {
  todos(): Promise<RegistroArchivo[]>;
  poner(registro: RegistroArchivo): Promise<void>;
  quitar(ruta: string): Promise<void>;
  leerMeta<T>(clave: string): Promise<T | undefined>;
  ponerMeta(clave: string, valor: unknown): Promise<void>;
  vaciar(): Promise<void>;
}

const NOMBRE_DB = "verso-editor";
const ARCHIVOS = "archivos";
const META = "meta";

function promesa<T>(solicitud: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, rechazar) => {
    solicitud.onsuccess = () => resolver(solicitud.result);
    solicitud.onerror = () => rechazar(solicitud.error);
  });
}

export async function abrirAlmacenIndexedDb(): Promise<Almacen> {
  const apertura = indexedDB.open(NOMBRE_DB, 1);
  apertura.onupgradeneeded = () => {
    const db = apertura.result;
    db.createObjectStore(ARCHIVOS, { keyPath: "ruta" });
    db.createObjectStore(META);
  };
  const db = await promesa(apertura);

  const tienda = (nombre: string, modo: IDBTransactionMode) => db.transaction(nombre, modo).objectStore(nombre);

  return {
    todos: () => promesa(tienda(ARCHIVOS, "readonly").getAll() as IDBRequest<RegistroArchivo[]>),
    poner: async (registro) => {
      await promesa(tienda(ARCHIVOS, "readwrite").put(registro));
    },
    quitar: async (ruta) => {
      await promesa(tienda(ARCHIVOS, "readwrite").delete(ruta));
    },
    leerMeta: async <T>(clave: string) => (await promesa(tienda(META, "readonly").get(clave))) as T | undefined,
    ponerMeta: async (clave, valor) => {
      await promesa(tienda(META, "readwrite").put(valor, clave));
    },
    vaciar: async () => {
      await promesa(tienda(ARCHIVOS, "readwrite").clear());
      await promesa(tienda(META, "readwrite").clear());
    },
  };
}

/** Para las pruebas: lo mismo, en memoria. */
export function crearAlmacenEnMemoria(): Almacen {
  const archivos = new Map<string, RegistroArchivo>();
  const meta = new Map<string, unknown>();
  return {
    todos: async () => [...archivos.values()].map((r) => ({ ...r })),
    poner: async (r) => {
      archivos.set(r.ruta, { ...r });
    },
    quitar: async (ruta) => {
      archivos.delete(ruta);
    },
    leerMeta: async <T>(clave: string) => meta.get(clave) as T | undefined,
    ponerMeta: async (clave, valor) => {
      meta.set(clave, valor);
    },
    vaciar: async () => {
      archivos.clear();
      meta.clear();
    },
  };
}
