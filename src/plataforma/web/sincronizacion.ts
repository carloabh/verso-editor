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
 * Sincronizacion de los .verso entre este dispositivo y el servidor.
 *
 * Cada archivo lleva la version del servidor de la que parte. Al subir, el
 * servidor acepta solo si sigue en esa version; si otro dispositivo subio
 * algo antes, devuelve lo suyo y aca se combina contra la base (la ultima
 * version del servidor que este dispositivo vio) y se vuelve a subir. La
 * politica de combinacion la pone quien configura (ver
 * persistencia/combinarVerso.ts): este modulo no sabe que hay adentro de
 * un .verso.
 *
 * Al bajar, un archivo con cambios locales pendientes no se pisa: la
 * subida siguiente choca, combina y resuelve.
 */
import { SinConexion, SinSesion, type Servidor } from "./servidor";
import type { ArchivosWeb } from "./archivosWeb";

export type EstadoSincronizacion = "sincronizado" | "pendiente" | "sincronizando" | "sin-conexion" | "sin-sesion" | "error";

export interface ResolucionConflicto {
  contenido: string | null;
  /** Version remota que hay que conservar aparte, si la combinacion no
   * pudo quedarse con todo. */
  copia?: { ruta: string; contenido: string };
}

export type Resolver = (ruta: string, base: string | null, local: string | null, remoto: string | null) => ResolucionConflicto;

const CURSOR = "cursor";
const ESPERA_SUBIDA_MS = 1500;
const INTENTOS_POR_ARCHIVO = 5;

export class Sincronizador {
  private estado: EstadoSincronizacion = "sincronizado";
  private escuchasEstado = new Set<(e: EstadoSincronizacion) => void>();
  private escuchasCambios = new Set<(rutas: string[]) => void>();
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private enCurso: Promise<void> | null = null;
  private otraVuelta = false;

  constructor(
    private readonly archivos: ArchivosWeb,
    private readonly servidor: Servidor,
    private readonly leerCursor: () => Promise<number>,
    private readonly guardarCursor: (cursor: number) => Promise<void>,
    private resolver: Resolver
  ) {}

  configurarResolver(resolver: Resolver): void {
    this.resolver = resolver;
  }

  obtenerEstado(): EstadoSincronizacion {
    return this.estado;
  }

  suscribirEstado(fn: (e: EstadoSincronizacion) => void): () => void {
    this.escuchasEstado.add(fn);
    fn(this.estado);
    return () => this.escuchasEstado.delete(fn);
  }

  /** Rutas cuyo contenido cambio por algo que no hizo este dispositivo
   * (bajado del servidor o combinado). */
  suscribirCambios(fn: (rutas: string[]) => void): () => void {
    this.escuchasCambios.add(fn);
    return () => this.escuchasCambios.delete(fn);
  }

  private fijarEstado(e: EstadoSincronizacion): void {
    if (e === this.estado) return;
    this.estado = e;
    for (const fn of this.escuchasEstado) fn(e);
  }

  private avisarCambios(rutas: string[]): void {
    if (rutas.length === 0) return;
    for (const fn of this.escuchasCambios) fn(rutas);
  }

  /** Despues de un cambio local: espera un momento (para juntar varias
   * teclas en una subida) y sincroniza. */
  programar(): void {
    if (this.estado !== "sin-sesion") this.fijarEstado("pendiente");
    if (this.temporizador !== undefined) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.temporizador = undefined;
      void this.sincronizar();
    }, ESPERA_SUBIDA_MS);
  }

  /** Sube lo pendiente y baja lo nuevo. Si ya hay una vuelta en curso, se
   * encadena otra al terminar (lo que cambio mientras tanto no se pierde). */
  async sincronizar(): Promise<void> {
    if (this.enCurso) {
      this.otraVuelta = true;
      return this.enCurso;
    }
    this.enCurso = (async () => {
      try {
        do {
          this.otraVuelta = false;
          await this.unaVuelta();
        } while (this.otraVuelta);
      } finally {
        this.enCurso = null;
      }
    })();
    return this.enCurso;
  }

  private async unaVuelta(): Promise<void> {
    this.fijarEstado("sincronizando");
    try {
      await this.subir();
      await this.bajar();
      this.fijarEstado(this.archivos.pendientes().length > 0 ? "pendiente" : "sincronizado");
    } catch (error) {
      if (error instanceof SinConexion) this.fijarEstado("sin-conexion");
      else if (error instanceof SinSesion) this.fijarEstado("sin-sesion");
      else {
        console.error("Error al sincronizar:", error);
        this.fijarEstado("error");
      }
    }
  }

  /** Hasta que no quede nada nuevo: una combinacion puede crear una copia
   * de conflicto, que tambien hay que subir en esta misma vuelta. */
  private async subir(): Promise<void> {
    const hechas = new Set<string>();
    for (;;) {
      const siguientes = this.archivos.pendientes().filter((r) => !hechas.has(r.ruta));
      if (siguientes.length === 0) return;
      for (const pendiente of siguientes) {
        hechas.add(pendiente.ruta);
        await this.subirUno(pendiente.ruta);
      }
    }
  }

  private async subirUno(ruta: string): Promise<void> {
    for (let intento = 0; intento < INTENTOS_POR_ARCHIVO; intento++) {
      const registro = this.archivos.registro(ruta);
      if (!registro || !registro.pendiente) return;

      // Un borrado de algo que nunca llego al servidor no se avisa.
      if (registro.contenido === null && registro.version === 0) {
        await this.archivos.guardarRegistro({ ...registro, pendiente: false });
        return;
      }

      const enviado = registro.contenido;
      const resultado = await this.servidor.subir(ruta, enviado, registro.version);
      // Lo que se escribio mientras la subida viajaba sigue pendiente.
      const ahora = this.archivos.registro(ruta) ?? registro;

      if (resultado.ok) {
        await this.archivos.guardarRegistro({
          ...ahora,
          version: resultado.version,
          base: enviado,
          pendiente: ahora.contenido !== enviado,
        });
        return;
      }

      const remoto = resultado.remoto;
      const { contenido, copia } = this.resolver(ruta, ahora.base, ahora.contenido, remoto.contenido);
      await this.archivos.guardarRegistro({
        ruta,
        contenido,
        base: remoto.contenido,
        version: remoto.version,
        pendiente: contenido !== remoto.contenido,
      });
      if (copia) await this.archivos.escribirTexto(copia.ruta, copia.contenido);
      if (contenido !== ahora.contenido) this.avisarCambios(copia ? [ruta, copia.ruta] : [ruta]);
      else if (copia) this.avisarCambios([copia.ruta]);
    }
  }

  private async bajar(): Promise<void> {
    const desde = await this.leerCursor();
    const { cursor, archivos } = await this.servidor.cambios(desde);
    const cambiadas: string[] = [];
    for (const remoto of archivos) {
      const local = this.archivos.registro(remoto.ruta);
      if (local?.pendiente) continue; // la proxima subida combina
      if (local && local.version >= remoto.version) continue; // ya lo tiene (p. ej. lo subio este mismo)
      await this.archivos.guardarRegistro({
        ruta: remoto.ruta,
        contenido: remoto.contenido,
        base: remoto.contenido,
        version: remoto.version,
        pendiente: false,
      });
      if ((local?.contenido ?? null) !== remoto.contenido) cambiadas.push(remoto.ruta);
    }
    await this.guardarCursor(cursor);
    this.avisarCambios(cambiadas);
  }
}

export { CURSOR as CLAVE_CURSOR };
