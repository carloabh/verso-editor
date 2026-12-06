import { estadoApp } from "../estado/estadoApp";
import { mostrarToast } from "./toast";

/** Si la cancion abierta esta bloqueada, lo avisa y devuelve true: quien
 * llama no sigue. */
export function avisarSiBloqueada(): boolean {
  if (!estadoApp.estaBloqueada()) return false;
  mostrarToast("🔒 La canción está bloqueada");
  return true;
}

export function alternarBloqueoCancion(): void {
  estadoApp.alternarBloqueo();
  mostrarToast(estadoApp.estaBloqueada() ? "🔒 Canción bloqueada" : "🔓 Canción desbloqueada");
}
