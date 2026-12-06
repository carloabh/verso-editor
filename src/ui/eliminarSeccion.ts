import { estadoApp } from "../estado/estadoApp";
import { avisarSiBloqueada } from "./bloqueo";

/** Flujo compartido por el menu contextual de la barra lateral y la tecla
 * Supr: pide confirmacion (con aviso especifico si la seccion esta en uso
 * en la estructura) antes de eliminarla. */
export function pedirEliminarSeccion(id: string): void {
  const seccion = estadoApp.obtenerSeccion(id);
  if (!seccion || avisarSiBloqueada()) return;

  const usos = estadoApp.usosEnEstructura(id);
  const mensaje =
    usos > 0
      ? `"${seccion.nombre}" está usada ${usos} ${usos === 1 ? "vez" : "veces"} en la estructura: se quitará de ella y su texto se perderá.`
      : `¿Eliminar la sección "${seccion.nombre}"? Su texto se perderá.`;

  estadoApp.pedirConfirmacion({
    titulo: "Eliminar sección",
    mensaje,
    textoConfirmar: "Eliminar",
    peligroso: true,
    onConfirmar: () => estadoApp.eliminarSeccion(id),
  });
}
