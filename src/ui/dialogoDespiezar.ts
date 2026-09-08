import { estadoApp } from "../estado/estadoApp";
import { EditorDespiece } from "../editor/EditorDespiece";
import {
  detectarConflictos,
  detectarConflictosInternos,
  partirPorEncabezados,
  resolverMenciones,
  resumirDespiece,
  type ConflictoInterno,
  type DecisionConflictoInterno,
  type MencionDespiece,
} from "../util/despiezar";

type DecisionExterna = "reemplazar" | "nuevo";

/** Ctrl+I (o desde Ctrl+Shift+P): pegar una cancion completa, marcarla con
 * lineas "# Nombre" y despiezarla en secciones + estructura. Hasta tres
 * pasos dentro del mismo overlay: el editor de pegado; si algun encabezado
 * se repite con texto distinto, resolver eso; y si algun nombre choca con
 * una seccion ya existente en la cancion, resolver eso tambien. Esc en
 * cualquier paso cancela todo. */
export function crearDialogoDespiezar(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay capa-despiezar";
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-despiezar";
  capa.append(panel);
  raiz.append(capa);

  let editorActual: EditorDespiece | null = null;
  let resumenEl: HTMLElement | null = null;

  /**
   * Resumen en vivo debajo del editor. Antes no habia ninguna señal de si
   * los encabezados se estaban reconociendo: la unica pista era que las
   * lineas reconocidas se pintan MAS TENUES que el texto normal, que se
   * lee como "esto importa menos", no como "esto lo entendi". Y si no se
   * reconocia ninguno, Ctrl+Enter no hacia absolutamente nada, en silencio.
   */
  function pintarResumen(texto: string): void {
    if (!resumenEl) return;
    const { secciones, apariciones, lineasDescartadas } = resumirDespiece(texto);

    resumenEl.classList.toggle("vacio", secciones === 0);

    if (secciones === 0) {
      resumenEl.textContent =
        texto.trim().length === 0
          ? "Todavía no hay nada pegado."
          : "Ningún encabezado reconocido. Marcá cada sección con «# Nombre», «[Nombre]» o «Nombre:» en su propia línea.";
      return;
    }

    const partes = [secciones === 1 ? "1 sección" : `${secciones} secciones`];
    if (apariciones !== secciones) partes.push(apariciones === 1 ? "1 aparición" : `${apariciones} apariciones`);
    if (lineasDescartadas > 0) {
      partes.push(
        lineasDescartadas === 1
          ? "se descartará 1 línea antes del primer encabezado"
          : `se descartarán ${lineasDescartadas} líneas antes del primer encabezado`
      );
    }
    resumenEl.textContent = partes.join("  ·  ");
  }

  /** Ctrl+Enter sin nada que importar: el mensaje ya esta ahi, pero la
   * tecla tiene que acusar recibo o parece que la app se colgo. */
  function llamarLaAtencion(): void {
    if (!resumenEl) return;
    resumenEl.classList.remove("alerta");
    void resumenEl.offsetWidth; // reinicia la animacion
    resumenEl.classList.add("alerta");
  }

  function obtenerSugerencias(): string[] {
    return estadoApp.obtener().proyecto.secciones.map((s) => s.nombre);
  }

  function montarEditor(textoPrevio: string): void {
    editorActual?.destruir();
    editorActual = null;
    panel.innerHTML = "";

    const titulo = document.createElement("div");
    titulo.className = "titulo-overlay";
    titulo.textContent = "Despiezar canción";

    const instrucciones = document.createElement("div");
    instrucciones.className = "instrucciones-despiezar";
    instrucciones.textContent =
      'Pegá el texto completo y marcá cada sección con un encabezado en su propia línea: "# Nombre", "[Nombre]" o "Nombre:". Ctrl+Enter para importar, Esc para cancelar.';

    const zonaEditor = document.createElement("div");
    zonaEditor.className = "zona-editor zona-editor-despiezar";

    resumenEl = document.createElement("div");
    resumenEl.className = "resumen-despiece";

    panel.append(titulo, instrucciones, zonaEditor, resumenEl);

    editorActual = new EditorDespiece(zonaEditor, textoPrevio, {
      obtenerSugerencias,
      onConfirmar: manejarConfirmacion,
      onCancelar: () => estadoApp.cerrarOverlay(),
      onCambiar: pintarResumen,
    });

    pintarResumen(textoPrevio);

    requestAnimationFrame(() => editorActual?.enfocar());
  }

  function manejarConfirmacion(texto: string): void {
    const menciones = partirPorEncabezados(texto);
    if (menciones.length === 0) {
      llamarLaAtencion();
      return;
    }

    const conflictosInternos = detectarConflictosInternos(menciones);
    if (conflictosInternos.length > 0) {
      mostrarConflictosInternos(texto, menciones, conflictosInternos);
      return;
    }

    continuarConExternos(texto, menciones, new Map());
  }

  function continuarConExternos(
    textoPrevio: string,
    menciones: MencionDespiece[],
    decisionesInternas: Map<number, DecisionConflictoInterno>
  ): void {
    const { secciones, ordenEstructura } = resolverMenciones(menciones, decisionesInternas);
    const conflictosExternos = detectarConflictos(secciones, estadoApp.obtener().proyecto.secciones);

    if (conflictosExternos.size === 0) {
      importar(secciones, ordenEstructura, new Map());
      estadoApp.cerrarOverlay();
      return;
    }

    mostrarConflictosExternos(textoPrevio, secciones, ordenEstructura, conflictosExternos);
  }

  function importar(
    secciones: MencionDespiece[],
    ordenEstructura: string[],
    resolucionesExternas: Map<string, { decision: DecisionExterna; idExistente: string }>
  ): void {
    const resueltas = secciones.map((seccion) => {
      const resolucion = resolucionesExternas.get(seccion.nombre.toLowerCase());
      if (resolucion && resolucion.decision === "reemplazar") {
        return { nombre: seccion.nombre, texto: seccion.texto, reemplazarId: resolucion.idExistente };
      }
      return { nombre: seccion.nombre, texto: seccion.texto };
    });
    estadoApp.importarSecciones(resueltas, ordenEstructura);
  }

  // --- Paso 2: conflictos internos (mismo nombre, texto distinto, DENTRO
  // del texto pegado) ------------------------------------------------------

  function mostrarConflictosInternos(textoPrevio: string, menciones: MencionDespiece[], conflictos: ConflictoInterno[]): void {
    editorActual?.destruir();
    editorActual = null;
    resumenEl = null;
    panel.innerHTML = "";

    const titulo = document.createElement("div");
    titulo.className = "titulo-overlay";
    titulo.textContent = "Nombres repetidos con texto distinto";

    const info = document.createElement("div");
    info.className = "instrucciones-despiezar";
    info.textContent = "Estos encabezados se repiten con un texto distinto al de su primera aparición. Elegí qué hacer con cada uno.";

    const lista = document.createElement("div");
    lista.className = "lista-conflictos";

    const decisiones = new Map<number, DecisionConflictoInterno>();

    for (const conflicto of conflictos) {
      decisiones.set(conflicto.indiceMencion, "renombrar");

      const fila = document.createElement("div");
      fila.className = "fila-conflicto";

      const nombreEl = document.createElement("span");
      nombreEl.className = "nombre-conflicto";
      nombreEl.textContent = conflicto.nombre;

      const grupoBotones = document.createElement("div");
      grupoBotones.className = "grupo-opciones-conflicto";

      const opcionRenombrar = document.createElement("button");
      opcionRenombrar.type = "button";
      opcionRenombrar.className = "opcion-conflicto";
      opcionRenombrar.textContent = `Renombrar a "${conflicto.nombre} 2"`;

      const opcionReemplazar = document.createElement("button");
      opcionReemplazar.type = "button";
      opcionReemplazar.className = "opcion-conflicto";
      opcionReemplazar.textContent = "Reemplazar la primera";

      function actualizarEstado(): void {
        const decision = decisiones.get(conflicto.indiceMencion);
        opcionRenombrar.classList.toggle("activo", decision === "renombrar");
        opcionReemplazar.classList.toggle("activo", decision === "reemplazar");
      }

      opcionRenombrar.addEventListener("click", () => {
        decisiones.set(conflicto.indiceMencion, "renombrar");
        actualizarEstado();
      });
      opcionReemplazar.addEventListener("click", () => {
        decisiones.set(conflicto.indiceMencion, "reemplazar");
        actualizarEstado();
      });
      actualizarEstado();

      grupoBotones.append(opcionRenombrar, opcionReemplazar);
      fila.append(nombreEl, grupoBotones);
      lista.append(fila);
    }

    const acciones = document.createElement("div");
    acciones.className = "acciones-despiezar";

    const botonVolver = document.createElement("button");
    botonVolver.type = "button";
    botonVolver.className = "boton-secundario";
    botonVolver.textContent = "Volver";
    botonVolver.addEventListener("click", () => montarEditor(textoPrevio));

    const botonContinuar = document.createElement("button");
    botonContinuar.type = "button";
    botonContinuar.className = "boton-primario";
    botonContinuar.textContent = "Continuar";
    botonContinuar.addEventListener("click", () => continuarConExternos(textoPrevio, menciones, decisiones));

    acciones.append(botonVolver, botonContinuar);
    panel.append(titulo, info, lista, acciones);
  }

  // --- Paso 3: conflictos externos (nombre choca con una seccion que ya
  // existe en la cancion) --------------------------------------------------

  function mostrarConflictosExternos(
    textoPrevio: string,
    secciones: MencionDespiece[],
    ordenEstructura: string[],
    conflictos: Map<string, string>
  ): void {
    editorActual?.destruir();
    editorActual = null;
    resumenEl = null;
    panel.innerHTML = "";

    const titulo = document.createElement("div");
    titulo.className = "titulo-overlay";
    titulo.textContent = "Nombres repetidos";

    const info = document.createElement("div");
    info.className = "instrucciones-despiezar";
    info.textContent = "Estas secciones coinciden con secciones que ya existen en la canción. Elegí qué hacer con cada una.";

    const lista = document.createElement("div");
    lista.className = "lista-conflictos";

    const decisiones = new Map<string, DecisionExterna>();

    for (const [nombreLower] of conflictos) {
      decisiones.set(nombreLower, "nuevo");
      const seccion = secciones.find((s) => s.nombre.toLowerCase() === nombreLower);
      if (!seccion) continue;

      const fila = document.createElement("div");
      fila.className = "fila-conflicto";

      const nombreEl = document.createElement("span");
      nombreEl.className = "nombre-conflicto";
      nombreEl.textContent = seccion.nombre;

      const grupoBotones = document.createElement("div");
      grupoBotones.className = "grupo-opciones-conflicto";

      const opcionReemplazar = document.createElement("button");
      opcionReemplazar.type = "button";
      opcionReemplazar.className = "opcion-conflicto";
      opcionReemplazar.textContent = "Reemplazar texto";

      const opcionNuevo = document.createElement("button");
      opcionNuevo.type = "button";
      opcionNuevo.className = "opcion-conflicto";
      opcionNuevo.textContent = "Crear nueva";

      function actualizarEstado(): void {
        const decision = decisiones.get(nombreLower);
        opcionReemplazar.classList.toggle("activo", decision === "reemplazar");
        opcionNuevo.classList.toggle("activo", decision === "nuevo");
      }

      opcionReemplazar.addEventListener("click", () => {
        decisiones.set(nombreLower, "reemplazar");
        actualizarEstado();
      });
      opcionNuevo.addEventListener("click", () => {
        decisiones.set(nombreLower, "nuevo");
        actualizarEstado();
      });
      actualizarEstado();

      grupoBotones.append(opcionReemplazar, opcionNuevo);
      fila.append(nombreEl, grupoBotones);
      lista.append(fila);
    }

    const acciones = document.createElement("div");
    acciones.className = "acciones-despiezar";

    const botonVolver = document.createElement("button");
    botonVolver.type = "button";
    botonVolver.className = "boton-secundario";
    botonVolver.textContent = "Volver";
    botonVolver.addEventListener("click", () => montarEditor(textoPrevio));

    const botonConfirmar = document.createElement("button");
    botonConfirmar.type = "button";
    botonConfirmar.className = "boton-primario";
    botonConfirmar.textContent = "Importar";
    botonConfirmar.addEventListener("click", () => {
      const resoluciones = new Map<string, { decision: DecisionExterna; idExistente: string }>();
      for (const [nombreLower, idExistente] of conflictos) {
        resoluciones.set(nombreLower, { decision: decisiones.get(nombreLower) ?? "nuevo", idExistente });
      }
      importar(secciones, ordenEstructura, resoluciones);
      estadoApp.cerrarOverlay();
    });

    acciones.append(botonVolver, botonConfirmar);
    panel.append(titulo, info, lista, acciones);
  }

  montarEditor("");

  return {
    destruir: () => {
      editorActual?.destruir();
      editorActual = null;
    },
  };
}
