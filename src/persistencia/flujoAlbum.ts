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
 * Orquestacion de alto nivel: abrir/crear album, cambiar/crear/eliminar
 * cancion, renombrar cancion/album. Combina src/persistencia/archivos
 * (IO), src/persistencia/autosave (flush antes de cambiar de contexto) y
 * las acciones sincronas de estadoApp. La UI llama a estas funciones en
 * vez de tocar disco directamente.
 *
 * Filosofia "cero dialogos": un album nuevo (el del primer arranque, o el
 * que crea Ctrl+Shift+N) arranca puramente en memoria -- ni su carpeta ni
 * su primer .verso existen en disco todavia. Se materializan solos en el
 * primer guardado real (ver archivos.guardarCancion), disparado por el
 * autosave normal o Ctrl+S. Nada de esto pide confirmar una carpeta.
 */
import { estadoApp } from "../estado/estadoApp";
import { crearProyectoVacio, VERSION_VERSO, type EntradaEstructura, type ProyectoVerso, type Seccion } from "../estado/modelo";
import { obtenerOcurrenciasResueltas } from "../util/exportarCancion";
import { esModoE2E } from "../util/entornoE2E";
import { mostrarToast } from "../ui/toast";
import type { CancionParaLibro } from "../util/generarLibro";
import * as archivos from "./archivos";
import * as autosave from "./autosave";
import { leerConfigApp, obtenerCarpetaRaiz, recordarUltimoAlbum } from "./configApp";

const NOMBRE_POR_DEFECTO = "Sin título";

/** Unico punto por el que se carga una cancion desde disco: aca se
 * desempaqueta el resultado de leerCancion y se le avisa al usuario si el
 * archivo traia algo que hubo que arreglar. Se notifica desde este modulo
 * (orquestacion) y no desde archivos.ts, que es IO puro y no conoce la UI. */
async function cargarCancion(carpetaAlbum: string, nombreCancion: string) {
  const ruta = await archivos.rutaCancion(carpetaAlbum, nombreCancion);
  const { proyecto, avisos } = await archivos.leerCancion(ruta);
  if (avisos.length > 0) mostrarToast(`⚠ ${avisos[0]}`);
  return { ruta, proyecto };
}

/** Arma un album en memoria sin tocar disco: ni la carpeta ni el .verso
 * existen todavia. Se materializan solos en el primer guardado. Usado en
 * el primer arranque de la app (o si la carpeta recordada ya no esta
 * disponible) y por "Nuevo álbum". */
async function iniciarAlbumVirtual(carpeta: string, nombreCancion: string): Promise<void> {
  const nombreAlbum = await archivos.nombreDeAlbum(carpeta);
  const ruta = await archivos.rutaCancion(carpeta, nombreCancion);
  const proyecto = crearProyectoVacio(nombreCancion);
  estadoApp.cargarAlbum(carpeta, nombreAlbum, [nombreCancion], ruta, nombreCancion, proyecto);
}

/** Abre una carpeta que YA existe (o que se acaba de elegir): a diferencia
 * del album virtual, aca el usuario ya señalo una carpeta real de forma
 * explicita, asi que si esta vacia se le crea una primera cancion de
 * una vez (en vez de quedar lazy). */
async function abrirAlbumEn(carpetaAlbum: string, opciones: { guardarElActual?: boolean } = {}): Promise<void> {
  // Recien borrado el album actual, guardar "lo pendiente" lo volveria a
  // crear: quien borra pide no guardar.
  if (opciones.guardarElActual !== false) await autosave.guardarInmediato();

  let canciones = await archivos.listarCanciones(carpetaAlbum);

  if (canciones.length === 0) {
    const ruta = await archivos.rutaCancion(carpetaAlbum, NOMBRE_POR_DEFECTO);
    await archivos.guardarCancion(carpetaAlbum, ruta, crearProyectoVacio(NOMBRE_POR_DEFECTO));
    canciones = [NOMBRE_POR_DEFECTO];
  }

  const primera = canciones[0];
  const nombreAlbum = await archivos.nombreDeAlbum(carpetaAlbum);
  const { ruta, proyecto } = await cargarCancion(carpetaAlbum, primera);

  estadoApp.cargarAlbum(carpetaAlbum, nombreAlbum, canciones, ruta, primera, proyecto);
  await recordarUltimoAlbum(carpetaAlbum, primera);
}

/** Llamar una vez al bootstrapear la app: reabre el ultimo album/cancion
 * si la carpeta sigue existiendo en disco; si no (primer arranque, o la
 * carpeta ya no esta), arranca un album virtual "Sin título" listo para
 * escribir -- sin dialogos ni tocar disco todavia. */
export async function inicializar(): Promise<void> {
  const config = await leerConfigApp();

  if (config.ultimoAlbum && (await archivos.existeCarpeta(config.ultimoAlbum))) {
    try {
      await abrirAlbumEn(config.ultimoAlbum);
      const estado = estadoApp.obtener();
      // Preferimos la cancion puntual que se habia guardado (si sigue
      // existiendo) por sobre la primera alfabetica que abrirAlbumEn ya
      // dejo cargada por defecto.
      if (
        config.ultimaCancion &&
        estado.album &&
        config.ultimaCancion !== estado.album.cancionNombre &&
        estado.album.canciones.includes(config.ultimaCancion)
      ) {
        await cambiarCancion(config.ultimaCancion);
      }
      return;
    } catch {
      // Carpeta invalida/sin permisos: cae al album virtual de abajo.
    }
  }

  const raiz = await obtenerCarpetaRaiz(config);

  // Sin album recordado pero con albumes ya escritos (un dispositivo nuevo
  // en la web, que acaba de bajarlos del servidor; o una configuracion
  // borrada en escritorio): se abre el primero en vez de uno vacio.
  const existentes = await archivos.listarAlbumes(raiz);
  if (existentes.length > 0) {
    try {
      await abrirAlbumEn(await archivos.rutaAlbum(raiz, existentes[0]));
      return;
    } catch {
      // Ilegible o sin permisos: cae al album virtual de abajo.
    }
  }

  const carpeta = await archivos.rutaAlbum(raiz, NOMBRE_POR_DEFECTO);
  await iniciarAlbumVirtual(carpeta, NOMBRE_POR_DEFECTO);
}

/** Nombre del segundo álbum falso de e2e (ver listarAlbumesConocidos y
 * abrirAlbumPorNombre): existe solo para que tests/ui/selector-albumes.spec.ts
 * pueda ejercer el flujo completo de Ctrl+Shift+O (listar -> elegir ->
 * queda cargado) sin backend de Tauri. */
const NOMBRE_SEGUNDO_ALBUM_E2E = "Segundo álbum de prueba";

function segundoProyectoDePruebaE2E(): ProyectoVerso {
  const secciones: Seccion[] = [{ id: "e2e-2-verso", nombre: "Verso", texto: "Una línea de otro álbum." }];
  return { version: VERSION_VERSO, titulo: "Otra canción", secciones, estructura: [{ tipo: "seccion", id: "e2e-2-verso" }] };
}

/** Nombres de albumes que el selector (Ctrl+Shift+O) puede ofrecer: en
 * modo de pruebas, una lista fija de dos nombres falsos -- ver
 * abrirAlbumPorNombre, que sabe "abrir" cualquiera de los dos sin tocar
 * disco. */
export async function listarAlbumesConocidos(): Promise<string[]> {
  if (esModoE2E()) return ["Álbum de prueba", NOMBRE_SEGUNDO_ALBUM_E2E];
  const config = await leerConfigApp();
  const raiz = await obtenerCarpetaRaiz(config);
  return archivos.listarAlbumes(raiz);
}

/** Arranca la app con un album de prueba fabricado en memoria -- CERO
 * llamadas a APIs de Tauri (ni fs, ni path, ni dialog). Usado solo por la
 * suite de Playwright (tests/ui/), que corre `npm run dev` en un
 * navegador comun sin backend de Tauri: `inicializar()` normal se
 * colgaria ahi (varias de sus llamadas no estan protegidas contra la
 * ausencia de Tauri). Ver src/main.ts, activado por `?e2e` en la URL. */
export function iniciarAlbumDePrueba(): void {
  const secciones: Seccion[] = [
    { id: "e2e-intro", nombre: "Intro", texto: "Primera línea de la intro." },
    // Verso y Coro tienen un segundo/tercer verso que RIMAN entre si
    // (viento/lento, corazón/canción) -- usado por tests/ui/rimas.spec.ts.
    {
      id: "e2e-verso",
      nombre: "Verso",
      texto:
        "Primera línea del verso.\nSiento que se acerca el viento,\ny respiro un poco más lento.\nbajo la luz del cielo.",
    },
    { id: "e2e-coro", nombre: "Coro", texto: "Primera línea del coro.\nVuelve a mi corazón,\ncomo un eco en mi canción." },
  ];
  const estructura: EntradaEstructura[] = [
    { tipo: "seccion", id: "e2e-intro" },
    { tipo: "seccion", id: "e2e-verso" },
    { tipo: "seccion", id: "e2e-coro" },
    { tipo: "seccion", id: "e2e-verso" },
    { tipo: "seccion", id: "e2e-coro" },
  ];
  const proyecto: ProyectoVerso = { version: VERSION_VERSO, titulo: "Canción de prueba", secciones, estructura };

  estadoApp.cargarAlbum(
    "e2e://album-de-prueba",
    "Álbum de prueba",
    ["Canción de prueba"],
    "e2e://album-de-prueba/Canción de prueba.verso",
    "Canción de prueba",
    proyecto
  );
}

/** Catalogo fijo de "álbum completo" para el libro-PDF en modo de pruebas
 * (ver obtenerCancionesParaLibro): bastantes canciones como para que un
 * paginado prematuro (ver imprenta.rs) las corte de verdad, y una sin
 * ninguna estructura resuelta -- para verificar que una canción "vacía"
 * (todo lineas rojas) aparezca igual como su propia página, en vez de
 * omitirse entera. Nada de esto pasa por disco: es independiente del
 * álbum de prueba de un solo tema que usa el resto de la suite (ver
 * iniciarAlbumDePrueba) para no arriesgar sus assertions.
 */
function catalogoLibroE2E(): CancionParaLibro[] {
  const canciones: CancionParaLibro[] = Array.from({ length: 6 }, (_, i) => ({
    titulo: `Canción ${i + 1} de prueba`,
    ocurrencias: [
      { seccionId: `e2e-libro-${i}-verso`, nombreSeccion: "Verso", texto: `Primera línea de la canción ${i + 1}.\nSegunda línea de la canción ${i + 1}.` },
      { seccionId: `e2e-libro-${i}-coro`, nombreSeccion: "Coro", texto: `Estribillo de la canción ${i + 1}.` },
    ],
  }));
  // Ultima cancion: SIN estructura resuelta (solo una linea roja) -- debe
  // seguir apareciendo como su propia pagina, con titulo y sin letra.
  canciones.push({ titulo: "Canción sin estructura resuelta", ocurrencias: [] });
  return canciones;
}

/** Todas las canciones del album, listas para el libro-PDF (Ctrl+Shift+E):
 * la actual sale del estado en memoria (puede tener cambios sin guardar
 * todavia); el resto se lee de disco. Vuelca primero el autosave pendiente
 * para que ese resto quede al dia -- salvo en modo de pruebas, donde no hay
 * disco real al que escribir (ahi se usa el catalogo fijo de arriba). */
/** Los proyectos del album, en el orden que muestra la UI (alfabetico por
 * localeCompare, ver archivos.listarCanciones), con el autosave ya volcado
 * a disco: lo que se lee es el texto guardado, no uno a medio escribir. */
async function leerObrasDelAlbum(): Promise<ProyectoVerso[]> {
  const estado = estadoApp.obtener();
  if (!estado.album) return [];
  await autosave.guardarInmediato();

  const obras: ProyectoVerso[] = [];
  for (const nombre of estado.album.canciones) {
    obras.push(
      nombre === estado.album.cancionNombre ? estado.proyecto : (await cargarCancion(estado.album.ruta, nombre)).proyecto
    );
  }
  return obras;
}

export async function obtenerCancionesParaLibro(): Promise<CancionParaLibro[]> {
  if (esModoE2E()) return catalogoLibroE2E();
  return (await leerObrasDelAlbum()).map((proyecto) => ({
    titulo: proyecto.titulo,
    ocurrencias: obtenerOcurrenciasResueltas(proyecto),
  }));
}

/**
 * Igual que obtenerCancionesParaLibro, pero contando ademas cuantas
 * entradas de estructura quedaron afuera. Son las lineas que la estructura
 * todavia no resolvio ("lineas rojas", `tipo:"texto"`) mas cualquier
 * referencia colgada. Se cuenta por diferencia -- estructura menos
 * ocurrencias resueltas -- para que sea literalmente "lo que se descarto",
 * sin tener que enumerar los motivos.
 *
 * El .cali lo informa: es una foto para un consumidor externo, y sin el
 * numero no habria forma de notar que la foto tiene menos entradas que la
 * cancion.
 */
export async function obtenerAlbumParaCali(): Promise<{ canciones: CancionParaLibro[]; noResueltas: number }> {
  if (esModoE2E()) return { canciones: catalogoLibroE2E(), noResueltas: 0 };

  const obras = await leerObrasDelAlbum();
  let noResueltas = 0;
  const canciones = obras.map((proyecto) => {
    const ocurrencias = obtenerOcurrenciasResueltas(proyecto);
    noResueltas += proyecto.estructura.length - ocurrencias.length;
    return { titulo: proyecto.titulo, ocurrencias };
  });
  return { canciones, noResueltas };
}

/** Ctrl+Shift+O -> elegir uno de la lista (ver ui/selectorAlbumes.ts). */
export async function abrirAlbumPorNombre(nombre: string): Promise<void> {
  if (esModoE2E()) {
    if (nombre === NOMBRE_SEGUNDO_ALBUM_E2E) {
      const proyecto = segundoProyectoDePruebaE2E();
      estadoApp.cargarAlbum(
        "e2e://segundo-album",
        NOMBRE_SEGUNDO_ALBUM_E2E,
        [proyecto.titulo],
        `e2e://segundo-album/${proyecto.titulo}.verso`,
        proyecto.titulo,
        proyecto
      );
    } else {
      iniciarAlbumDePrueba();
    }
    return;
  }

  const config = await leerConfigApp();
  const raiz = await obtenerCarpetaRaiz(config);
  const carpeta = await archivos.rutaAlbum(raiz, nombre);
  await abrirAlbumEn(carpeta);
}

/** Ctrl+Shift+O -> "otra carpeta...": el unico caso que todavia usa el
 * dialogo nativo para abrir (fuera de la carpeta raiz). */
export async function abrirAlbumEnOtraCarpeta(): Promise<void> {
  const carpeta = await archivos.elegirCarpeta();
  if (!carpeta) return;
  await abrirAlbumEn(carpeta);
}

/** Ctrl+Shift+N: pide solo el nombre. La carpeta [raiz]/Nombre se crea
 * recien al primer guardado (album virtual), igual que en el primer
 * arranque -- cero dialogos. */
export async function crearAlbumNuevo(nombre: string): Promise<void> {
  await autosave.guardarInmediato();

  const config = await leerConfigApp();
  const raiz = await obtenerCarpetaRaiz(config);
  const nombreUnico = await archivos.nombreUnicoDeAlbum(raiz, nombre);
  const carpeta = await archivos.rutaAlbum(raiz, nombreUnico);
  await iniciarAlbumVirtual(carpeta, NOMBRE_POR_DEFECTO);
}

/** Albumes de la carpeta raiz con cuantas canciones tiene cada uno, para el
 * selector (Ctrl+Shift+O). En modo de pruebas, los dos albumes falsos. */
export async function listarAlbumesConCanciones(): Promise<Array<{ nombre: string; canciones: number }>> {
  if (esModoE2E()) return [{ nombre: "Álbum de prueba", canciones: 1 }, { nombre: NOMBRE_SEGUNDO_ALBUM_E2E, canciones: 1 }];
  const config = await leerConfigApp();
  const raiz = await obtenerCarpetaRaiz(config);
  const nombres = await archivos.listarAlbumes(raiz);
  return Promise.all(
    nombres.map(async (nombre) => ({
      nombre,
      canciones: (await archivos.listarCanciones(await archivos.rutaAlbum(raiz, nombre))).length,
    }))
  );
}

/**
 * Elimina el album abierto entero (en escritorio, su carpeta va a la
 * papelera; en la web se borra de todos los dispositivos) y abre el
 * primero de los que quedan. Si no queda ninguno, arranca uno vacio, igual
 * que el primer uso de la app.
 */
export async function eliminarAlbumActual(): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album) return;
  const ruta = estado.album.ruta;
  const nombre = estado.album.nombre;

  // Lo pendiente se escribe antes, y despues no se escribe mas: un guardado
  // tardio recrearia el album recien borrado.
  await autosave.guardarInmediato();
  autosave.cancelarPendiente();

  if (esModoE2E()) {
    await abrirAlbumPorNombre(nombre === NOMBRE_SEGUNDO_ALBUM_E2E ? "Álbum de prueba" : NOMBRE_SEGUNDO_ALBUM_E2E);
    mostrarToast(`Álbum «${nombre}» eliminado`);
    return;
  }

  if (await archivos.existeCarpeta(ruta)) await archivos.eliminarAlbum(ruta);
  await abrirPrimerAlbumOVacio(ruta);
  mostrarToast(`Álbum «${nombre}» eliminado`);
}

/** Abre el primer album de la carpeta raiz (salvo `excepto`, el que se
 * acaba de borrar) sin guardar el actual; si no hay ninguno, uno vacio. */
export async function abrirPrimerAlbumOVacio(excepto?: string): Promise<void> {
  const config = await leerConfigApp();
  const raiz = await obtenerCarpetaRaiz(config);
  for (const nombre of await archivos.listarAlbumes(raiz)) {
    const carpeta = await archivos.rutaAlbum(raiz, nombre);
    if (carpeta === excepto) continue;
    await abrirAlbumEn(carpeta, { guardarElActual: false });
    return;
  }
  const carpeta = await archivos.rutaAlbum(raiz, NOMBRE_POR_DEFECTO);
  await iniciarAlbumVirtual(carpeta, NOMBRE_POR_DEFECTO);
}

/** Renombrar el album renombra su carpeta en disco. Si ya existe una
 * carpeta con el nombre destino (en el mismo padre), no hace nada y
 * devuelve false para que la UI avise -- no se pisa ni se fusiona. */
export async function renombrarAlbumActual(nuevoNombre: string): Promise<boolean> {
  const estado = estadoApp.obtener();
  if (!estado.album) return true;
  const limpio = nuevoNombre.trim();
  if (limpio.length === 0 || limpio === estado.album.nombre) return true;

  await autosave.guardarInmediato();

  const resultado = await archivos.renombrarAlbum(estado.album.ruta, limpio);
  if (!resultado.ok) return false;

  const nuevaCancionRuta = await archivos.rutaCancion(resultado.ruta, estado.album.cancionNombre);
  const nombreFinal = await archivos.nombreDeAlbum(resultado.ruta);
  estadoApp.renombrarAlbumActual(nombreFinal, resultado.ruta, nuevaCancionRuta);
  await recordarUltimoAlbum(resultado.ruta, estado.album.cancionNombre);
  return true;
}

export async function cambiarCancion(nombre: string): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album || nombre === estado.album.cancionNombre) return;

  await autosave.guardarInmediato();

  const { ruta, proyecto } = await cargarCancion(estado.album.ruta, nombre);
  estadoApp.cambiarCancionActual(ruta, nombre, proyecto);
  await recordarUltimoAlbum(estado.album.ruta, nombre);
}

export async function crearCancionNueva(): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album) return;

  await autosave.guardarInmediato();

  const nombre = await archivos.nombreUnicoDeCancion(estado.album.ruta, NOMBRE_POR_DEFECTO);
  const ruta = await archivos.rutaCancion(estado.album.ruta, nombre);
  const proyecto = crearProyectoVacio(nombre);
  await archivos.guardarCancion(estado.album.ruta, ruta, proyecto);

  const canciones = await archivos.listarCanciones(estado.album.ruta);
  estadoApp.cambiarCancionActual(ruta, nombre, proyecto);
  estadoApp.actualizarListaCanciones(canciones);
  await recordarUltimoAlbum(estado.album.ruta, nombre);
}

/** Renombrar el titulo de la cancion actual renombra el archivo (se
 * mantienen siempre sincronizados). Si el nombre elegido ya existe, se
 * uniquifica ("Coro" -> "Coro 2") en vez de pisar otra cancion. */
export async function renombrarCancionActual(nuevoTitulo: string): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album || estado.proyecto.bloqueada) return;
  const limpio = nuevoTitulo.trim();
  if (limpio.length === 0 || limpio === estado.album.cancionNombre) return;

  await autosave.guardarInmediato();

  const nombreFinal = await archivos.nombreUnicoDeCancion(estado.album.ruta, limpio, estado.album.cancionNombre);
  const nuevaRuta = await archivos.renombrarCancion(estado.album.ruta, estado.album.cancionRuta, nombreFinal);
  const canciones = await archivos.listarCanciones(estado.album.ruta);

  estadoApp.renombrarCancionActual(nombreFinal, nuevaRuta, canciones);
  await recordarUltimoAlbum(estado.album.ruta, nombreFinal);
}

/** Elimina (mueve a la papelera del sistema) la cancion `nombre`. Si era
 * la cancion actual, pasa a la siguiente restante en la MISMA POSICION
 * (la que ocupa su lugar tras el borrado; envuelve a la anterior si era
 * la ultima), o crea una nueva vacia si no quedaba ninguna. */
export async function eliminarCancion(nombre: string): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album) return;
  if (nombre === estado.album.cancionNombre && estado.proyecto.bloqueada) return;

  const eraLaActual = nombre === estado.album.cancionNombre;
  const indicePrevio = estado.album.canciones.indexOf(nombre);
  // Si habia un autosave pendiente para esta misma cancion, cancelarlo
  // ANTES de borrar: si se ejecutara despues de mover el archivo a la
  // papelera, lo reescribiria en la misma ruta.
  if (eraLaActual) autosave.cancelarPendiente();

  const ruta = await archivos.rutaCancion(estado.album.ruta, nombre);
  await archivos.eliminarCancion(ruta);

  let canciones = await archivos.listarCanciones(estado.album.ruta);

  if (canciones.length === 0) {
    const nuevaRuta = await archivos.rutaCancion(estado.album.ruta, NOMBRE_POR_DEFECTO);
    await archivos.guardarCancion(estado.album.ruta, nuevaRuta, crearProyectoVacio(NOMBRE_POR_DEFECTO));
    canciones = [NOMBRE_POR_DEFECTO];
  }

  if (eraLaActual) {
    const indiceSiguiente = Math.min(Math.max(indicePrevio, 0), canciones.length - 1);
    const siguiente = canciones[indiceSiguiente];
    const { ruta: rutaSiguiente, proyecto } = await cargarCancion(estado.album.ruta, siguiente);
    estadoApp.cambiarCancionActual(rutaSiguiente, siguiente, proyecto);
    estadoApp.actualizarListaCanciones(canciones);
    await recordarUltimoAlbum(estado.album.ruta, siguiente);
  } else {
    estadoApp.actualizarListaCanciones(canciones);
  }
}
