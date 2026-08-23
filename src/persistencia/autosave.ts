/**
 * Autosave con debounce ~1s: sin dialogos, sin friccion. Ctrl+S fuerza el
 * guardado inmediato. El punto de la barra lateral que indica "cambios sin
 * guardar" lee `estado.album.sinGuardar`, que este modulo es el unico
 * responsable de togglear.
 */
import { estadoApp } from "../estado/estadoApp";
import type { EstadoApp } from "../estado/estadoApp";
import type { ProyectoVerso } from "../estado/modelo";
import { guardarCancion } from "./archivos";
import { recordarUltimoAlbum } from "./configApp";

const DEBOUNCE_MS = 1000;

let temporizador: ReturnType<typeof setTimeout> | undefined;
let escribiendo = false;
let reintentarAlTerminar = false;

let ultimaRutaVista: string | null = null;
let ultimoProyectoVisto: ProyectoVerso | null = null;

function programarGuardado(): void {
  if (temporizador !== undefined) clearTimeout(temporizador);
  temporizador = setTimeout(() => {
    temporizador = undefined;
    void guardarPendiente();
  }, DEBOUNCE_MS);
}

async function guardarPendiente(): Promise<void> {
  const estado = estadoApp.obtener();
  if (!estado.album) return;

  if (escribiendo) {
    reintentarAlTerminar = true;
    return;
  }

  escribiendo = true;
  try {
    await guardarCancion(estado.album.ruta, estado.album.cancionRuta, estado.proyecto);
    estadoApp.marcarGuardado();
    // Cubre el caso de un album virtual (primer arranque, o "Nuevo album")
    // en el que el usuario nunca navego explicitamente: el primer
    // guardado real es lo que lo materializa como "el ultimo usado".
    await recordarUltimoAlbum(estado.album.ruta, estado.album.cancionNombre);
  } finally {
    escribiendo = false;
  }

  if (reintentarAlTerminar) {
    reintentarAlTerminar = false;
    await guardarPendiente();
  }
}

function alCambiarEstado(estado: EstadoApp): void {
  if (!estado.album) return;

  if (estado.album.cancionRuta !== ultimaRutaVista) {
    // Se acaba de cargar/cambiar de cancion (no una edicion del usuario):
    // sincronizamos la referencia sin programar guardado ni marcar dirty.
    ultimaRutaVista = estado.album.cancionRuta;
    ultimoProyectoVisto = estado.proyecto;
    if (temporizador !== undefined) {
      clearTimeout(temporizador);
      temporizador = undefined;
    }
    return;
  }

  if (estado.proyecto === ultimoProyectoVisto) return;
  ultimoProyectoVisto = estado.proyecto;
  estadoApp.marcarSinGuardar();
  programarGuardado();
}

/** Llamar una vez al bootstrapear la app (antes o despues de cargar el
 * album, da igual: se re-sincroniza con el estado actual al suscribirse). */
export function iniciar(): void {
  const inicial = estadoApp.obtener();
  ultimaRutaVista = inicial.album?.cancionRuta ?? null;
  ultimoProyectoVisto = inicial.proyecto;
  estadoApp.suscribir(alCambiarEstado);
}

/** Ctrl+S, y tambien usado internamente antes de cambiar de cancion (para
 * no perder cambios pendientes de la que se deja). */
export async function guardarInmediato(): Promise<void> {
  if (temporizador !== undefined) {
    clearTimeout(temporizador);
    temporizador = undefined;
  }
  await guardarPendiente();
}

/** Cancela un guardado pendiente SIN escribirlo. Usado antes de eliminar
 * la cancion actual: si hubiera un debounce pendiente, un guardado
 * ejecutandose despues de mover el archivo a la papelera lo "resucitaria"
 * reescribiendolo en la misma ruta. */
export function cancelarPendiente(): void {
  if (temporizador !== undefined) {
    clearTimeout(temporizador);
    temporizador = undefined;
  }
}
