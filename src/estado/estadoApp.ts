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
 * Estado central de la app: album (carpeta + cancion actual + lista de
 * canciones + flag de guardado), proyecto (secciones + estructura +
 * titulo de la cancion actual) y estado de UI (vista activa, sidebar,
 * overlays, confirmaciones). Separado a proposito de los componentes de
 * UI, que solo leen (obtener/suscribir) y disparan acciones a traves de
 * este modulo.
 *
 * `estado.proyecto` mantiene exactamente el formato de ProyectoVerso: es lo
 * que se persiste tal cual en el archivo .verso de la cancion actual.
 *
 * Este modulo no toca disco: la orquestacion de lectura/escritura de
 * archivos vive en src/persistencia/. Aca solo se reciben los resultados
 * (rutas, listas, proyectos ya leidos) para actualizar el estado en
 * memoria.
 */
import { crearProyectoVacio, type AlcanceRima, type EntradaEstructura, type EstiloEncabezadoCancion, type ModoConteo, type ModoRima, type PaletaRima, type ProyectoVerso, type Seccion, type SubmodoRimasInternas, type TipoOverlay, type Vista } from "./modelo";
import { ordenarPorNombre } from "../util/ordenSecciones";
import { siguienteNombreCorrelativo } from "../util/nombresCorrelativos";

export interface EstadoAlbum {
  /** Carpeta del album en disco. */
  ruta: string;
  /** Nombre del album (== nombre de la carpeta). */
  nombre: string;
  /** Archivo .verso de la cancion actualmente cargada. */
  cancionRuta: string;
  /** Nombre de la cancion actual (== proyecto.titulo == nombre de archivo
   * sin extension: se mantienen siempre sincronizados). */
  cancionNombre: string;
  /** Nombres (sin extension) de todas las canciones del album, ordenados. */
  canciones: string[];
  sinGuardar: boolean;
}

export interface EstadoConfirmacion {
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  peligroso: boolean;
  onConfirmar: () => void;
}

export interface EstadoApp {
  /** null = todavia no se termino de resolver que album mostrar (instante
   * breve al arrancar la app). */
  album: EstadoAlbum | null;
  proyecto: ProyectoVerso;
  /** Sube cada vez que se carga un proyecto entero (abrir album, cambiar
   * de cancion, o recargarla porque cambio en otro dispositivo). Las
   * vistas toman su texto al montarse: este numero les dice que se
   * vuelvan a montar aunque la vista sea la misma. Las ediciones del
   * usuario no lo tocan. */
  cargaProyecto: number;
  vista: Vista;
  /** Vista a la que volver al alternar fuera de la VISTA CANCION (Ctrl+->). */
  vistaAntesDeCancion: Vista | null;
  sidebarVisible: boolean;
  overlay: TipoOverlay | null;
  /** Independiente de `overlay`: puede aparecer encima de cualquier otra
   * cosa (p. ej. confirmar el borrado de una cancion desde el propio
   * selector de canciones). */
  confirmacion: EstadoConfirmacion | null;
  /** Modo del resaltado de rimas (Consonante/Asonante/Internas/Apagado).
   * Persiste en config -- ver src/persistencia/configApp.ts. */
  modoRima: ModoRima;
  /** Alcance del analisis de rimas en la VISTA CANCION: por seccion (cada
   * ocurrencia por separado) o cancion completa. Sin efecto en la vista
   * seccion (ahi solo hay una seccion para analizar) ni en modo Internas
   * (siempre por seccion, sin excepcion). Persiste en config. */
  alcanceRima: AlcanceRima;
  /** Que tipo de coincidencia usa el modo Internas (experimental):
   * consonante, asonante o ambas. Persiste en config. */
  submodoRimasInternas: SubmodoRimasInternas;
  /** Metrico (con ley del acento final) o silabico (sin ese ajuste, lo que
   * se canta silaba por silaba). Persiste en config, aplicado en vivo. */
  modoConteo: ModoConteo;
  /** Paleta de colores del resaltado de rimas: estandar o accesible
   * (Okabe-Ito, pensada para daltonismo). Persiste en config. */
  paletaRima: PaletaRima;
  /** Refuerzo por forma (subrayado con estilo propio por grupo, ademas
   * del color): independiente de la paleta elegida. Off por defecto.
   * Persiste en config. */
  distinguirGruposPorForma: boolean;
  /** Formato de encabezado en la VISTA CANCION ("# Nombre" o "[Nombre]"):
   * afecta el render en vivo y todo lo que se copie/exporte desde esa
   * vista. Persiste en config. */
  estiloEncabezadoCancion: EstiloEncabezadoCancion;
}

type Escucha = (estado: EstadoApp) => void;

function vistaInicial(proyecto: ProyectoVerso): Vista {
  const primeraEntrada = proyecto.estructura.find((e) => e.tipo === "seccion");
  const id = primeraEntrada?.tipo === "seccion" ? primeraEntrada.id : ordenarPorNombre(proyecto.secciones)[0]?.id;
  return id ? { tipo: "seccion", seccionId: id } : { tipo: "estructura" };
}

class EstadoAppStore {
  private estado: EstadoApp;
  private readonly escuchas = new Set<Escucha>();

  constructor() {
    this.estado = {
      album: null,
      proyecto: crearProyectoVacio(""),
      cargaProyecto: 0,
      vista: { tipo: "estructura" },
      vistaAntesDeCancion: null,
      sidebarVisible: true,
      overlay: null,
      confirmacion: null,
      modoRima: "apagado",
      alcanceRima: "seccion",
      submodoRimasInternas: "consonante",
      modoConteo: "metrico",
      paletaRima: "estandar",
      distinguirGruposPorForma: false,
      estiloEncabezadoCancion: "numeral",
    };
  }

  obtener(): EstadoApp {
    return this.estado;
  }

  suscribir(fn: Escucha): () => void {
    this.escuchas.add(fn);
    return () => this.escuchas.delete(fn);
  }

  private set(parcial: Partial<EstadoApp>): void {
    this.estado = { ...this.estado, ...parcial };
    for (const fn of this.escuchas) fn(this.estado);
  }

  /** Toda edicion del contenido pasa por aca: con la cancion bloqueada no
   * cambia nada (la interfaz ya avisa; esto es la red de seguridad). */
  private setProyecto(parcial: Partial<ProyectoVerso>): void {
    if (this.estaBloqueada()) return;
    this.set({ proyecto: { ...this.estado.proyecto, ...parcial } });
  }

  // --- Consultas ------------------------------------------------------

  estaBloqueada(): boolean {
    return this.estado.proyecto.bloqueada === true;
  }

  obtenerSeccion(id: string): Seccion | undefined {
    return this.estado.proyecto.secciones.find((s) => s.id === id);
  }

  /** Secciones en el orden del banco (barra lateral): automatico, por
   * inferencia del nombre -- ver util/ordenSecciones.ts. Sin arrastre
   * manual ni campo de orden propio. */
  obtenerSeccionesEnOrdenBanco(): Seccion[] {
    return ordenarPorNombre(this.estado.proyecto.secciones);
  }

  /** Nombre unico contra una lista de secciones (por defecto, la actual
   * del proyecto). Recibe una lista explicita para poder usarse dentro de
   * un lote (p. ej. importarSecciones) donde varias entradas nuevas se
   * resuelven contra un estado "en construccion", no contra el guardado. */
  private nombreUnico(base: string, contraLista: readonly Seccion[] = this.estado.proyecto.secciones): string {
    const existentes = new Set(contraLista.map((s) => s.nombre.toLowerCase()));
    if (!existentes.has(base.toLowerCase())) return base;
    let n = 2;
    while (existentes.has(`${base} ${n}`.toLowerCase())) n++;
    return `${base} ${n}`;
  }

  /** "Sección N": el correlativo mas chico que no colisione con ningun
   * nombre existente. Usado para el nombre automatico al crear con "+". */
  private nombreCorrelativo(): string {
    const existentes = new Set(this.estado.proyecto.secciones.map((s) => s.nombre.toLowerCase()));
    let n = 1;
    while (existentes.has(`Sección ${n}`.toLowerCase())) n++;
    return `Sección ${n}`;
  }

  // --- Secciones -------------------------------------------------------

  /** Crea una seccion (el banco se reordena solo, por nombre). Sin nombre
   * explicito, usa el correlativo "Sección N" (pensado para editarse
   * inline de inmediato: crear = un solo gesto). Si el nombre coincide
   * con una linea roja (no resuelta) de la estructura, la resuelve. */
  crearSeccion(nombreDeseado?: string, textoInicial = ""): string | null {
    if (this.estaBloqueada()) return null;
    const id = crypto.randomUUID();
    const nombre = this.nombreUnico((nombreDeseado ?? "").trim() || this.nombreCorrelativo());
    const seccion: Seccion = { id, nombre, texto: textoInicial };
    const estructura = this.resolverLineasRojas(this.estado.proyecto.estructura, nombre, id);
    this.setProyecto({ secciones: [...this.estado.proyecto.secciones, seccion], estructura });
    return id;
  }

  /** Duplica una seccion (texto igual, nombre correlativo: "Verso" ->
   * "Verso 2", "Verso 2" -> "Verso 3", nunca anidado). Devuelve el id
   * nuevo, o null si `id` no existe. */
  duplicarSeccion(id: string): string | null {
    const original = this.obtenerSeccion(id);
    if (!original || this.estaBloqueada()) return null;

    const nuevoId = crypto.randomUUID();
    const nombre = siguienteNombreCorrelativo(
      original.nombre,
      this.estado.proyecto.secciones.map((s) => s.nombre)
    );
    const copia: Seccion = { id: nuevoId, nombre, texto: original.texto };
    const estructura = this.resolverLineasRojas(this.estado.proyecto.estructura, nombre, nuevoId);

    this.setProyecto({ secciones: [...this.estado.proyecto.secciones, copia], estructura });
    return nuevoId;
  }

  /** Convierte cualquier linea de texto suelto de la estructura que
   * coincida (sin importar mayusculas) con `nombre` en una referencia
   * resuelta a la seccion recien creada/duplicada. */
  private resolverLineasRojas(estructura: readonly EntradaEstructura[], nombre: string, id: string): EntradaEstructura[] {
    const clave = nombre.toLowerCase();
    return estructura.map((entrada) =>
      entrada.tipo === "texto" && entrada.texto.toLowerCase() === clave ? { tipo: "seccion" as const, id } : entrada
    );
  }

  actualizarTextoSeccion(id: string, texto: string): void {
    this.setProyecto({
      secciones: this.estado.proyecto.secciones.map((s) => (s.id === id ? { ...s, texto } : s)),
    });
  }

  /** Renombra una seccion (nombre unico dentro de la cancion). Es el
   * disparador real de "resolver lineas rojas" para el flujo habitual de
   * creacion (crear con nombre correlativo -> renombrar inline de
   * inmediato al nombre real). */
  renombrarSeccion(id: string, nuevoNombre: string): void {
    const limpio = nuevoNombre.trim();
    if (limpio.length === 0) return;
    const seccion = this.obtenerSeccion(id);
    if (!seccion || seccion.nombre === limpio) return;
    const nombre = this.nombreUnico(
      limpio,
      this.estado.proyecto.secciones.filter((s) => s.id !== id)
    );
    const estructura = this.resolverLineasRojas(this.estado.proyecto.estructura, nombre, id);
    this.setProyecto({
      secciones: this.estado.proyecto.secciones.map((s) => (s.id === id ? { ...s, nombre } : s)),
      estructura,
    });
  }

  /** Elimina la seccion del banco y todas sus apariciones resueltas en la
   * estructura (las lineas de texto suelto no se tocan). Si era la que
   * se estaba viendo, navega a otra (la primera del banco, o a la
   * estructura si no queda ninguna). */
  eliminarSeccion(id: string): void {
    if (this.estaBloqueada()) return;
    const secciones = this.estado.proyecto.secciones.filter((s) => s.id !== id);
    const estructura = this.estado.proyecto.estructura.filter((e) => !(e.tipo === "seccion" && e.id === id));

    let vista = this.estado.vista;
    if (vista.tipo === "seccion" && vista.seccionId === id) {
      const siguiente = ordenarPorNombre(secciones)[0];
      vista = siguiente ? { tipo: "seccion", seccionId: siguiente.id } : { tipo: "estructura" };
    }

    this.set({ proyecto: { ...this.estado.proyecto, secciones, estructura }, vista });
  }

  /** Cuantas veces aparece una seccion en la estructura (para el aviso de
   * confirmacion antes de borrarla). */
  usosEnEstructura(id: string): number {
    return this.estado.proyecto.estructura.filter((e) => e.tipo === "seccion" && e.id === id).length;
  }

  /** Bloquea o desbloquea la cancion abierta. Se guarda como cualquier
   * otro cambio (autosave). */
  alternarBloqueo(): void {
    const { bloqueada: _, ...resto } = this.estado.proyecto;
    this.set({ proyecto: this.estaBloqueada() ? resto : { ...resto, bloqueada: true } });
  }

  // --- Estructura ------------------------------------------------------

  /** Resuelve una lista de nombres de linea (tal como los escribe el
   * usuario en la VISTA ESTRUCTURA) contra las secciones existentes:
   * cada linea que coincide se guarda como referencia resuelta (por id,
   * sobrevive a un renombrado); cada linea sin coincidencia se guarda tal
   * cual como texto suelto -- no se pierde, se conserva en rojo entre
   * sesiones y se resuelve sola en cuanto se crea una seccion con ese
   * nombre. */
  establecerEstructuraDesdeNombres(nombres: string[]): void {
    const { secciones } = this.estado.proyecto;
    const estructura: EntradaEstructura[] = nombres.map((nombre) => {
      const seccion = secciones.find((s) => s.nombre.toLowerCase() === nombre.trim().toLowerCase());
      return seccion ? { tipo: "seccion", id: seccion.id } : { tipo: "texto", texto: nombre };
    });
    this.setProyecto({ estructura });
  }

  /**
   * Importa el resultado de "despiezar" una cancion en una sola mutacion
   * atomica. `secciones` trae solo las entradas UNICAS a crear o
   * actualizar (si trae `reemplazarId`, actualiza el texto de esa seccion
   * existente en vez de crear una nueva). `ordenEstructura` es la lista
   * completa de nombres en el orden en que aparecieron en el texto
   * pegado -- incluidas las repeticiones -- y se resuelve a IDs despues de
   * crear/actualizar las secciones, para que una seccion repetida sin
   * texto (o con texto identico) sume una aparicion mas en la estructura
   * en vez de una seccion nueva.
   */
  importarSecciones(
    secciones: ReadonlyArray<{ nombre: string; texto: string; reemplazarId?: string }>,
    ordenEstructura: readonly string[]
  ): void {
    let listaSecciones = this.estado.proyecto.secciones;
    const idPorNombre = new Map<string, string>();

    for (const seccion of secciones) {
      if (seccion.reemplazarId) {
        listaSecciones = listaSecciones.map((s) => (s.id === seccion.reemplazarId ? { ...s, texto: seccion.texto } : s));
        idPorNombre.set(seccion.nombre.toLowerCase(), seccion.reemplazarId);
        continue;
      }

      const id = crypto.randomUUID();
      const nombre = this.nombreUnico(seccion.nombre.trim() || "Sin nombre", listaSecciones);
      listaSecciones = [...listaSecciones, { id, nombre, texto: seccion.texto }];
      idPorNombre.set(seccion.nombre.toLowerCase(), id);
    }

    const estructura: EntradaEstructura[] = ordenEstructura
      .map((nombre) => idPorNombre.get(nombre.toLowerCase()))
      .filter((id): id is string => id !== undefined)
      .map((id) => ({ tipo: "seccion", id }));

    this.setProyecto({ secciones: listaSecciones, estructura });
  }

  // --- Album / persistencia ------------------------------------------------
  //
  // Estos metodos solo actualizan el estado en memoria a partir de datos
  // ya leidos/escritos a disco por src/persistencia/flujoAlbum.ts: este
  // modulo no sabe nada de archivos.

  /** Album recien abierto (o recien creado): reemplaza todo -- proyecto,
   * vista, cualquier overlay abierto. */
  cargarAlbum(
    ruta: string,
    nombre: string,
    canciones: string[],
    cancionRuta: string,
    cancionNombre: string,
    proyecto: ProyectoVerso
  ): void {
    this.set({
      album: { ruta, nombre, cancionRuta, cancionNombre, canciones, sinGuardar: false },
      proyecto,
      cargaProyecto: this.estado.cargaProyecto + 1,
      vista: vistaInicial(proyecto),
      vistaAntesDeCancion: null,
      overlay: null,
    });
  }

  /** Cambia a otra cancion del mismo album (ya guardada la anterior por
   * quien llama). */
  cambiarCancionActual(cancionRuta: string, cancionNombre: string, proyecto: ProyectoVerso): void {
    if (!this.estado.album) return;
    this.set({
      album: { ...this.estado.album, cancionRuta, cancionNombre, sinGuardar: false },
      proyecto,
      cargaProyecto: this.estado.cargaProyecto + 1,
      vista: vistaInicial(proyecto),
      vistaAntesDeCancion: null,
      overlay: null,
    });
  }

  /** Titulo (== nombre de archivo) de la cancion actual cambiado tras un
   * rename en disco ya realizado por quien llama. */
  renombrarCancionActual(nuevoTitulo: string, nuevaRuta: string, canciones: string[]): void {
    if (!this.estado.album) return;
    this.set({
      proyecto: { ...this.estado.proyecto, titulo: nuevoTitulo },
      album: { ...this.estado.album, cancionRuta: nuevaRuta, cancionNombre: nuevoTitulo, canciones },
    });
  }

  /** Nombre/ruta del album cambiados tras un rename de carpeta en disco ya
   * realizado por quien llama (la ruta de la cancion actual cambia con
   * ella, mismo archivo, nuevo padre). */
  renombrarAlbumActual(nuevoNombre: string, nuevaRuta: string, nuevaCancionRuta: string): void {
    if (!this.estado.album) return;
    this.set({ album: { ...this.estado.album, nombre: nuevoNombre, ruta: nuevaRuta, cancionRuta: nuevaCancionRuta } });
  }

  /** La cancion abierta cambio por fuera (otro dispositivo): se reemplaza
   * su contenido sin moverse de vista, salvo que la vista mire una seccion
   * que ya no existe. */
  reemplazarProyectoActual(proyecto: ProyectoVerso): void {
    if (!this.estado.album) return;
    const vista = this.estado.vista;
    const vistaSigue = vista.tipo !== "seccion" || proyecto.secciones.some((s) => s.id === vista.seccionId);
    this.set({ proyecto, cargaProyecto: this.estado.cargaProyecto + 1, vista: vistaSigue ? vista : vistaInicial(proyecto) });
  }

  actualizarListaCanciones(canciones: string[]): void {
    if (!this.estado.album) return;
    this.set({ album: { ...this.estado.album, canciones } });
  }

  marcarSinGuardar(): void {
    if (!this.estado.album || this.estado.album.sinGuardar) return;
    this.set({ album: { ...this.estado.album, sinGuardar: true } });
  }

  marcarGuardado(): void {
    if (!this.estado.album || !this.estado.album.sinGuardar) return;
    this.set({ album: { ...this.estado.album, sinGuardar: false } });
  }

  // --- Navegacion --------------------------------------------------------

  irASeccion(id: string): void {
    this.set({ vista: { tipo: "seccion", seccionId: id } });
  }

  irAEstructura(): void {
    this.set({ vista: { tipo: "estructura" } });
  }

  /** Ctrl+Flecha derecha: alterna entre la vista actual y la vista cancion. */
  alternarVistaCancion(): void {
    if (this.estado.vista.tipo === "cancion") {
      this.set({ vista: this.estado.vistaAntesDeCancion ?? { tipo: "estructura" }, vistaAntesDeCancion: null });
    } else {
      this.set({ vistaAntesDeCancion: this.estado.vista, vista: { tipo: "cancion" } });
    }
  }

  /** Ctrl+Flecha arriba/abajo: recorre exactamente lo que se ve en la
   * barra lateral, de arriba a abajo -- el item fijo "Canción" (vista
   * estructura) primero, despues las secciones del banco en su orden
   * automatico -- con vuelta de punta a punta. No sigue la estructura
   * (que repite y omite secciones, lo que hacia esa navegacion
   * impredecible). */
  irAItemAdyacente(direccion: 1 | -1): void {
    const banco = this.obtenerSeccionesEnOrdenBanco();
    const secuencia: Vista[] = [{ tipo: "estructura" }, ...banco.map((s): Vista => ({ tipo: "seccion", seccionId: s.id }))];

    const actual = this.estado.vista;
    const indiceActual = secuencia.findIndex((v) =>
      v.tipo === "seccion" ? actual.tipo === "seccion" && actual.seccionId === v.seccionId : actual.tipo === "estructura"
    );
    const siguiente =
      indiceActual === -1
        ? direccion === 1
          ? 0
          : secuencia.length - 1
        : (indiceActual + direccion + secuencia.length) % secuencia.length;
    this.set({ vista: secuencia[siguiente] });
  }

  // --- Sidebar / overlays / confirmaciones --------------------------------

  alternarSidebar(): void {
    this.set({ sidebarVisible: !this.estado.sidebarVisible });
  }

  abrirOverlay(overlay: TipoOverlay): void {
    this.set({ overlay });
  }

  cerrarOverlay(): void {
    this.set({ overlay: null });
  }

  pedirConfirmacion(datos: EstadoConfirmacion): void {
    this.set({ confirmacion: datos });
  }

  cerrarConfirmacion(): void {
    this.set({ confirmacion: null });
  }

  // --- Rimas -------------------------------------------------------------

  /** Ctrl+R: Consonante -> Asonante -> Internas -> Apagado -> Consonante...
   * Quien llama es responsable de persistir el nuevo modo en config. */
  ciclarModoRima(): void {
    const orden: ModoRima[] = ["consonante", "asonante", "internas", "apagado"];
    const siguiente = orden[(orden.indexOf(this.estado.modoRima) + 1) % orden.length];
    this.set({ modoRima: siguiente });
  }

  establecerModoRima(modo: ModoRima): void {
    if (modo === this.estado.modoRima) return;
    this.set({ modoRima: modo });
  }

  establecerAlcanceRima(alcance: AlcanceRima): void {
    if (alcance === this.estado.alcanceRima) return;
    this.set({ alcanceRima: alcance });
  }

  establecerSubmodoRimasInternas(submodo: SubmodoRimasInternas): void {
    if (submodo === this.estado.submodoRimasInternas) return;
    this.set({ submodoRimasInternas: submodo });
  }

  establecerPaletaRima(paleta: PaletaRima): void {
    if (paleta === this.estado.paletaRima) return;
    this.set({ paletaRima: paleta });
  }

  establecerDistinguirGruposPorForma(activo: boolean): void {
    if (activo === this.estado.distinguirGruposPorForma) return;
    this.set({ distinguirGruposPorForma: activo });
  }

  // --- Conteo de silabas ---------------------------------------------------

  establecerModoConteo(modo: ModoConteo): void {
    if (modo === this.estado.modoConteo) return;
    this.set({ modoConteo: modo });
  }

  // --- Vista Cancion ---------------------------------------------------

  establecerEstiloEncabezadoCancion(estilo: EstiloEncabezadoCancion): void {
    if (estilo === this.estado.estiloEncabezadoCancion) return;
    this.set({ estiloEncabezadoCancion: estilo });
  }
}

export const estadoApp = new EstadoAppStore();
