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
 * Cliente de la API del servidor de Verso (ver servidor/app/api.py). La
 * sesion va en una cookie HttpOnly que pone el servidor; toda solicitud
 * que modifica algo lleva la cabecera X-Verso (proteccion CSRF).
 */

export interface Usuario {
  id: string;
  correo: string;
  nombre: string;
}

export interface ArchivoRemoto {
  ruta: string;
  contenido: string | null;
  version: number;
}

/** El servidor no respondio (sin red, o la Pi apagada). */
export class SinConexion extends Error {}
/** No hay sesion, o expiro. */
export class SinSesion extends Error {}

export class ErrorServidor extends Error {
  constructor(
    readonly estado: number,
    mensaje: string
  ) {
    super(mensaje);
  }
}

export type ResultadoSubida = { ok: true; version: number } | { ok: false; remoto: ArchivoRemoto };

export interface Servidor {
  yo(): Promise<Usuario>;
  iniciarSesion(correo: string, clave: string): Promise<Usuario>;
  cerrarSesion(): Promise<void>;
  /** Archivos que cambiaron en el servidor despues del cursor `desde`. */
  cambios(desde: number): Promise<{ cursor: number; archivos: ArchivoRemoto[] }>;
  /** Sube un archivo (null = borrarlo) si el servidor sigue en `versionBase`;
   * si no, devuelve lo que tiene el servidor para combinar. */
  subir(ruta: string, contenido: string | null, versionBase: number): Promise<ResultadoSubida>;
}

async function pedir(metodo: string, url: string, cuerpo?: unknown): Promise<Response> {
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      method: metodo,
      credentials: "same-origin",
      headers: { "X-Verso": "1", ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      cache: "no-store",
    });
  } catch {
    throw new SinConexion("Sin conexión con el servidor");
  }
  if (respuesta.status === 401) throw new SinSesion("Inicia sesión");
  // Cloudflare devuelve 502-504 cuando el tunel no llega a la Pi.
  if (respuesta.status >= 502 && respuesta.status <= 504) throw new SinConexion("El servidor no responde");
  return respuesta;
}

async function detalle(respuesta: Response): Promise<string> {
  try {
    const datos = (await respuesta.json()) as { detail?: unknown };
    if (typeof datos.detail === "string") return datos.detail;
  } catch {
    // sin cuerpo JSON
  }
  return `Error ${respuesta.status}`;
}

async function json<T>(respuesta: Response): Promise<T> {
  if (!respuesta.ok) throw new ErrorServidor(respuesta.status, await detalle(respuesta));
  return (await respuesta.json()) as T;
}

export const servidorHttp: Servidor = {
  yo: async () => json<Usuario>(await pedir("GET", "/api/yo")),

  iniciarSesion: async (correo, clave) => json<Usuario>(await pedir("POST", "/api/sesion", { correo, clave })),

  cerrarSesion: async () => {
    await pedir("DELETE", "/api/sesion");
  },

  cambios: async (desde) => json(await pedir("GET", `/api/archivos?desde=${encodeURIComponent(desde)}`)),

  subir: async (ruta, contenido, versionBase) => {
    const respuesta = await pedir("PUT", "/api/archivo", { ruta, contenido, version_base: versionBase });
    if (respuesta.status === 409) return { ok: false, remoto: (await respuesta.json()) as ArchivoRemoto };
    const { version } = await json<{ version: number }>(respuesta);
    return { ok: true, version };
  },
};
