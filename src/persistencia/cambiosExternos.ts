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
 * Lleva a la pantalla lo que cambio en otro dispositivo (version web):
 * - la lista de canciones del album abierto se relee;
 * - la cancion abierta se recarga, pero solo si aca no hay nada sin
 *   guardar. Si lo hay, se deja como esta: al subirse choca con la version
 *   del servidor y se combina (ver plataforma/web/sincronizacion.ts), y esa
 *   combinacion vuelve por aca.
 */
import { estadoApp } from "../estado/estadoApp";
import { plataforma } from "../plataforma";
import { mostrarToast } from "../ui/toast";
import * as archivos from "./archivos";
import * as autosave from "./autosave";
import * as flujoAlbum from "./flujoAlbum";

async function aplicar(rutas: string[]): Promise<void> {
  const estado = estadoApp.obtener();
  const album = estado.album;
  if (!album) return;

  const delAlbum = await Promise.all(rutas.map(async (r) => (await plataforma.carpetaPadre(r)) === album.ruta));
  if (!delAlbum.some(Boolean)) return;

  const canciones = await archivos.listarCanciones(album.ruta);
  const actualCambio = rutas.includes(album.cancionRuta);
  const libre = !album.sinGuardar && !autosave.ocupado();

  if (actualCambio && libre) {
    if (await plataforma.existe(album.cancionRuta)) {
      const { proyecto } = await archivos.leerCancion(album.cancionRuta);
      autosave.sinContarComoEdicion(() => estadoApp.reemplazarProyectoActual(proyecto));
    } else if (canciones.length > 0) {
      // La borraron (o la renombraron) en otro dispositivo.
      const siguiente = canciones[0];
      const ruta = await archivos.rutaCancion(album.ruta, siguiente);
      const { proyecto } = await archivos.leerCancion(ruta);
      autosave.cancelarPendiente();
      autosave.sinContarComoEdicion(() => estadoApp.cambiarCancionActual(ruta, siguiente, proyecto));
      mostrarToast(`«${album.cancionNombre}» ya no está en el álbum`);
    } else {
      // No quedo ninguna: el album entero se elimino en otro dispositivo.
      autosave.cancelarPendiente();
      await flujoAlbum.abrirPrimerAlbumOVacio(album.ruta);
      mostrarToast(`El álbum «${album.nombre}» se eliminó en otro dispositivo`);
      return;
    }
  }

  const antes = estadoApp.obtener().album;
  if (antes && antes.canciones.join("\n") !== canciones.join("\n")) {
    autosave.sinContarComoEdicion(() => estadoApp.actualizarListaCanciones(canciones));
  }
}

let cola: Promise<void> = Promise.resolve();

export function iniciarCambiosExternos(): void {
  plataforma.suscribirCambiosExternos((rutas) => {
    // En orden: dos avisos seguidos no deben pisarse a medio leer.
    cola = cola.then(() => aplicar(rutas)).catch((error) => console.error("No se pudo aplicar un cambio remoto:", error));
  });
}
