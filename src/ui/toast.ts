/**
 * Aviso flotante, breve y no intrusivo (p. ej. "Copiado"): pensado para
 * confirmar una accion que no tiene un lugar propio donde mostrar
 * feedback (Ctrl+Shift+C desde cualquier vista, copiar una seccion desde
 * el menu contextual de la barra lateral). El boton de copiar de la
 * vista Cancion tiene su propio feedback inline (icono que cambia) --
 * este toast es para todo lo demas. Un solo toast a la vez: uno nuevo
 * reemplaza al anterior en vez de apilarse.
 */
let elementoActual: HTMLElement | null = null;
let temporizador: ReturnType<typeof setTimeout> | undefined;

export function mostrarToast(mensaje: string): void {
  elementoActual?.remove();
  if (temporizador !== undefined) window.clearTimeout(temporizador);

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = mensaje;
  toast.setAttribute("role", "status");
  document.body.append(toast);
  elementoActual = toast;

  // Un frame antes de animar: si se agrega la clase en el mismo tick que
  // se monta el elemento, el navegador puede saltarse la transicion.
  requestAnimationFrame(() => toast.classList.add("visible"));

  temporizador = window.setTimeout(() => {
    toast.classList.remove("visible");
    window.setTimeout(() => {
      if (elementoActual === toast) elementoActual = null;
      toast.remove();
    }, 200);
  }, 1600);
}
