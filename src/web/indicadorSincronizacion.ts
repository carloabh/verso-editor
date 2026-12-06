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
 * Indicador discreto de la version web: si lo escrito ya esta en el
 * servidor, o si quedo en este dispositivo esperando conexion. Clic =
 * sincronizar ahora.
 */
import type { EstadoSincronizacion, Sincronizador } from "../plataforma/web/sincronizacion";

const TEXTOS: Record<EstadoSincronizacion, { texto: string; titulo: string }> = {
  sincronizado: { texto: "● Sincronizado", titulo: "Todo está guardado en el servidor" },
  pendiente: { texto: "○ Por subir", titulo: "Hay cambios guardados aquí que todavía no se suben" },
  sincronizando: { texto: "◐ Sincronizando…", titulo: "Subiendo y bajando cambios" },
  "sin-conexion": {
    texto: "○ Sin conexión",
    titulo: "Los cambios quedan guardados en este dispositivo y se suben solos al volver la conexión",
  },
  "sin-sesion": { texto: "○ Sesión cerrada", titulo: "Clic para volver a iniciar sesión" },
  error: { texto: "✗ Error al sincronizar", titulo: "Clic para reintentar. Los cambios siguen guardados en este dispositivo." },
};

export function montarIndicadorSincronizacion(sincronizador: Sincronizador, alPedirSesion: () => void): void {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "indicador-sincronizacion";
  document.body.append(boton);

  sincronizador.suscribirEstado((estado) => {
    const { texto, titulo } = TEXTOS[estado];
    boton.textContent = texto;
    boton.title = titulo;
    boton.dataset.estado = estado;
  });

  boton.addEventListener("click", () => {
    if (sincronizador.obtenerEstado() === "sin-sesion") alPedirSesion();
    else void sincronizador.sincronizar();
  });
}
