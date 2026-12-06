import { estadoApp } from "../estado/estadoApp";

interface GrupoAtajos {
  titulo: string;
  atajos: Array<[string, string]>;
}

const GRUPOS: GrupoAtajos[] = [
  {
    titulo: "Navegación",
    atajos: [
      ["Ctrl+→", "Alternar con la vista canción"],
      ["Ctrl+↑ / Ctrl+↓", "Sección anterior / siguiente (según el banco)"],
      ["Ctrl+P", "Ir a una sección o canción por nombre"],
      ["Ctrl+Shift+P", "Ejecutar un comando"],
      ["Ctrl+E", "Ir a la estructura"],
      ["Ctrl+B", "Mostrar / ocultar la barra lateral"],
      ["Ctrl+,", "Configuración"],
      ["? , Ctrl+/ o Ctrl+H", "Esta ayuda"],
    ],
  },
  {
    titulo: "Edición",
    atajos: [
      ["Ctrl+N", "Crear una sección nueva"],
      ["Ctrl+D", "Duplicar la sección actual"],
      ["Ctrl+I", "Despiezar una canción completa"],
      ["Ctrl+R", "Ciclar el modo de resaltado de rimas (Consonante / Asonante / Internas / Apagado)"],
      ["Supr", "Eliminar la sección seleccionada"],
    ],
  },
  {
    titulo: "Canciones y álbum",
    atajos: [
      ["Ctrl+O", "Ir a otra canción del álbum"],
      ["Ctrl+1 … Ctrl+9", "Saltar a la canción N del álbum"],
      ["Ctrl+S", "Guardar ahora (el autosave ya guarda solo)"],
      ["Ctrl+Shift+N", "Nuevo álbum"],
      ["Ctrl+Shift+O", "Abrir álbum"],
      ["Ctrl+Shift+L", "Bloquear o desbloquear la canción actual"],
      ["Ctrl+Shift+Supr", "Eliminar la canción actual (con confirmación)"],
    ],
  },
  {
    titulo: "Exportación",
    atajos: [
      ["Ctrl+Shift+C", "Copiar la canción completa (desde cualquier vista)"],
      ["Ctrl+Shift+E", "Exportar la canción o el álbum (.md, .txt o libro PDF)"],
    ],
  },
];

/** ? o Ctrl+/: lista completa de atajos, agrupada por categoría. */
export function crearAyudaAtajos(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay";
  capa.tabIndex = -1;
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });
  capa.addEventListener("keydown", (evento) => {
    evento.preventDefault();
    estadoApp.cerrarOverlay();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-ayuda";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Atajos";
  panel.append(titulo);

  const tabla = document.createElement("div");
  tabla.className = "tabla-atajos";
  for (const grupo of GRUPOS) {
    const tituloGrupo = document.createElement("div");
    tituloGrupo.className = "titulo-grupo-atajos";
    tituloGrupo.textContent = grupo.titulo;
    tabla.append(tituloGrupo);

    for (const [tecla, descripcion] of grupo.atajos) {
      const fila = document.createElement("div");
      fila.className = "fila-atajo";

      const teclaEl = document.createElement("span");
      teclaEl.className = "tecla-atajo";
      teclaEl.textContent = tecla;

      const descEl = document.createElement("span");
      descEl.textContent = descripcion;

      fila.append(teclaEl, descEl);
      tabla.append(fila);
    }
  }
  panel.append(tabla);

  capa.append(panel);
  raiz.append(capa);

  requestAnimationFrame(() => capa.focus());

  return { destruir: () => {} };
}
