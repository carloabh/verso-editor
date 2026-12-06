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
 * Sistema de archivos virtual de la version web: rutas con "/" sobre los
 * registros del almacen. Las carpetas no se guardan: existen mientras
 * tengan algun archivo adentro (o si se crearon en esta sesion, para el
 * instante entre crearCarpeta y el primer archivo).
 *
 * Solo los .verso se sincronizan; el resto (config.json) es de este
 * dispositivo.
 */
import type { Almacen, RegistroArchivo } from "./almacen";
import type { EntradaDirectorio } from "../plataforma";

export const sincroniza = (ruta: string): boolean => ruta.toLowerCase().endsWith(".verso");

export function unirRutas(...partes: string[]): string {
  const unida = partes.filter((p) => p.length > 0).join("/");
  return unida.replace(/\/+/g, "/").replace(/(.)\/$/, "$1");
}

export function nombreBaseRuta(ruta: string): string {
  return ruta.slice(ruta.lastIndexOf("/") + 1);
}

export function carpetaPadreRuta(ruta: string): string {
  const i = ruta.lastIndexOf("/");
  return i <= 0 ? "/" : ruta.slice(0, i);
}

export class ArchivosWeb {
  private registros = new Map<string, RegistroArchivo>();
  private carpetas = new Set<string>();
  private alEscribirLocal: () => void = () => {};

  constructor(private readonly almacen: Almacen) {}

  async cargar(): Promise<void> {
    this.registros.clear();
    for (const r of await this.almacen.todos()) this.registros.set(r.ruta, r);
  }

  /** Avisa cada vez que un .verso cambia en este dispositivo (para
   * programar la subida). */
  alCambiarLocal(fn: () => void): void {
    this.alEscribirLocal = fn;
  }

  // --- Para la sincronizacion ---

  registro(ruta: string): RegistroArchivo | undefined {
    const r = this.registros.get(ruta);
    return r ? { ...r } : undefined;
  }

  pendientes(): RegistroArchivo[] {
    return [...this.registros.values()].filter((r) => r.pendiente).map((r) => ({ ...r }));
  }

  async guardarRegistro(registro: RegistroArchivo): Promise<void> {
    this.registros.set(registro.ruta, { ...registro });
    await this.almacen.poner(registro);
  }

  // --- Operaciones de Plataforma ---

  private vivo(ruta: string): boolean {
    return (this.registros.get(ruta)?.contenido ?? null) !== null;
  }

  private rutasVivasBajo(carpeta: string): string[] {
    const prefijo = carpeta === "/" ? "/" : `${carpeta}/`;
    return [...this.registros.values()].filter((r) => r.contenido !== null && r.ruta.startsWith(prefijo)).map((r) => r.ruta);
  }

  existe(ruta: string): boolean {
    return this.vivo(ruta) || this.carpetas.has(ruta) || this.rutasVivasBajo(ruta).length > 0;
  }

  listarDirectorio(carpeta: string): EntradaDirectorio[] {
    const prefijo = carpeta === "/" ? "/" : `${carpeta}/`;
    const entradas = new Map<string, EntradaDirectorio>();
    const agregar = (ruta: string, esArchivoSiHoja: boolean) => {
      const resto = ruta.slice(prefijo.length);
      if (resto.length === 0) return;
      const corte = resto.indexOf("/");
      if (corte === -1) {
        entradas.set(resto, { nombre: resto, esArchivo: esArchivoSiHoja, esCarpeta: !esArchivoSiHoja });
      } else {
        const nombre = resto.slice(0, corte);
        entradas.set(nombre, { nombre, esArchivo: false, esCarpeta: true });
      }
    };
    for (const ruta of this.rutasVivasBajo(carpeta)) agregar(ruta, true);
    for (const c of this.carpetas) if (c.startsWith(prefijo)) agregar(c, false);
    return [...entradas.values()];
  }

  leerTexto(ruta: string): string {
    const contenido = this.registros.get(ruta)?.contenido ?? null;
    if (contenido === null) throw new Error(`No existe: ${ruta}`);
    return contenido;
  }

  async escribirTexto(ruta: string, contenido: string): Promise<void> {
    const actual = this.registros.get(ruta);
    // Guardar lo mismo que ya hay (cambiar de cancion guarda siempre la que
    // se deja) no es un cambio: no se sube.
    if (actual?.contenido === contenido) return;
    const nuevo: RegistroArchivo = {
      ruta,
      contenido,
      base: actual?.base ?? null,
      version: actual?.version ?? 0,
      pendiente: sincroniza(ruta),
    };
    await this.guardarRegistro(nuevo);
    if (nuevo.pendiente) this.alEscribirLocal();
  }

  crearCarpeta(ruta: string): void {
    this.carpetas.add(ruta);
  }

  async eliminar(ruta: string): Promise<void> {
    const actual = this.registros.get(ruta);
    if (!actual || actual.contenido === null) return;
    if (actual.version === 0) {
      // Nunca llego al servidor: no hay nada que avisarle.
      this.registros.delete(ruta);
      await this.almacen.quitar(ruta);
      return;
    }
    await this.guardarRegistro({ ...actual, contenido: null, pendiente: sincroniza(ruta) });
    if (sincroniza(ruta)) this.alEscribirLocal();
  }

  /** Cada archivo de adentro se borra como si se borrara uno por uno: asi
   * los demas dispositivos se enteran al sincronizar. */
  async eliminarCarpeta(carpeta: string): Promise<void> {
    for (const ruta of this.rutasVivasBajo(carpeta)) await this.eliminar(ruta);
    for (const c of [...this.carpetas]) {
      if (c === carpeta || c.startsWith(`${carpeta}/`)) this.carpetas.delete(c);
    }
  }

  async renombrar(rutaVieja: string, rutaNueva: string): Promise<void> {
    if (this.vivo(rutaVieja)) {
      await this.escribirTexto(rutaNueva, this.leerTexto(rutaVieja));
      await this.eliminar(rutaVieja);
      return;
    }
    // Una carpeta: se mueve cada archivo que tiene adentro.
    for (const ruta of this.rutasVivasBajo(rutaVieja)) {
      const destino = rutaNueva + ruta.slice(rutaVieja.length);
      await this.escribirTexto(destino, this.leerTexto(ruta));
      await this.eliminar(ruta);
    }
    for (const c of [...this.carpetas]) {
      if (c === rutaVieja || c.startsWith(`${rutaVieja}/`)) {
        this.carpetas.delete(c);
        this.carpetas.add(rutaNueva + c.slice(rutaVieja.length));
      }
    }
  }

  async vaciar(): Promise<void> {
    this.registros.clear();
    this.carpetas.clear();
    await this.almacen.vaciar();
  }
}
