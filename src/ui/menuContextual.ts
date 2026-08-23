export interface OpcionMenuContextual {
  etiqueta: string;
  accion: () => void;
  peligroso?: boolean;
}

/** Menu contextual minimo, posicionado en (x, y), que se cierra solo al
 * hacer click afuera, elegir una opcion, o Escape. Se monta directo en
 * document.body (no depende del sistema de overlays de la app: es
 * puntual y efimero). */
export function mostrarMenuContextual(x: number, y: number, opciones: OpcionMenuContextual[]): void {
  const existente = document.querySelector(".menu-contextual");
  existente?.remove();

  const menu = document.createElement("div");
  menu.className = "menu-contextual";
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;

  function cerrar(): void {
    menu.remove();
    document.removeEventListener("mousedown", alClicAfuera, true);
    document.removeEventListener("keydown", alTeclado, true);
  }

  function alClicAfuera(evento: MouseEvent): void {
    if (!menu.contains(evento.target as Node)) cerrar();
  }

  function alTeclado(evento: KeyboardEvent): void {
    if (evento.key === "Escape") {
      evento.preventDefault();
      cerrar();
    }
  }

  for (const opcion of opciones) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "item-menu-contextual";
    if (opcion.peligroso) item.classList.add("peligroso");
    item.textContent = opcion.etiqueta;
    item.addEventListener("click", () => {
      cerrar();
      opcion.accion();
    });
    menu.append(item);
  }

  document.body.append(menu);

  // Reajusta si se pasa del borde derecho/inferior de la ventana.
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth) menu.style.left = `${Math.max(4, window.innerWidth - rect.width - 4)}px`;
  if (rect.bottom > window.innerHeight) menu.style.top = `${Math.max(4, window.innerHeight - rect.height - 4)}px`;

  // Se registra en el siguiente tick: el mismo mousedown/contextmenu que
  // abrio el menu no debe cerrarlo de inmediato.
  setTimeout(() => {
    document.addEventListener("mousedown", alClicAfuera, true);
    document.addEventListener("keydown", alTeclado, true);
  }, 0);
}
