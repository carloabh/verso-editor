import { actualizarConfigApp, leerConfigApp } from "../persistencia/configApp";
import { INFO_DEFECTO, INFO_PANEL, partirInfo } from "../textosInfo";

/** Panel de informacion estilo Ableton Live, fijo al pie de la barra
 * lateral: un unico listener global de mouseover lee el atributo
 * `data-info="titulo|descripcion"` del elemento mas cercano bajo el
 * cursor (propio o de un ancestro) y lo muestra -- reaccion inmediata,
 * sin delay de tooltip. Sin nada significativo bajo el cursor, muestra un
 * texto de bienvenida por defecto. Agregarle info a un elemento nuevo es
 * una sola linea: `elemento.dataset.info = MI_TEXTO` (ver
 * src/textosInfo.ts). Colapsable; el estado se recuerda en la config. */
export class PanelInfo {
  readonly elemento: HTMLElement;
  private readonly tituloEl: HTMLElement;
  private readonly descripcionEl: HTMLElement;
  private readonly botonColapsar: HTMLButtonElement;
  private colapsado = false;

  constructor() {
    this.elemento = document.createElement("div");
    this.elemento.className = "panel-info";
    this.elemento.dataset.info = INFO_PANEL;

    const cabecera = document.createElement("div");
    cabecera.className = "panel-info-cabecera";

    this.tituloEl = document.createElement("span");
    this.tituloEl.className = "panel-info-titulo";

    this.botonColapsar = document.createElement("button");
    this.botonColapsar.type = "button";
    this.botonColapsar.className = "panel-info-colapsar";
    this.botonColapsar.title = "Colapsar / expandir";
    this.botonColapsar.addEventListener("click", () => this.alternarColapso());

    cabecera.append(this.tituloEl, this.botonColapsar);

    this.descripcionEl = document.createElement("div");
    this.descripcionEl.className = "panel-info-descripcion";

    this.elemento.append(cabecera, this.descripcionEl);

    this.mostrarPorDefecto();
    this.aplicarColapsado(false);

    document.addEventListener("mouseover", this.alPasarElMouse);

    void (async () => {
      const config = await leerConfigApp();
      this.aplicarColapsado(config.panelInfoColapsado);
    })();
  }

  private readonly alPasarElMouse = (evento: MouseEvent): void => {
    const objetivo = evento.target instanceof HTMLElement ? evento.target.closest<HTMLElement>("[data-info]") : null;
    if (!objetivo) {
      this.mostrarPorDefecto();
      return;
    }
    const { titulo, descripcion } = partirInfo(objetivo.dataset.info ?? "");
    this.tituloEl.textContent = titulo;
    this.descripcionEl.textContent = descripcion;
  };

  private mostrarPorDefecto(): void {
    const { titulo, descripcion } = partirInfo(INFO_DEFECTO);
    this.tituloEl.textContent = titulo;
    this.descripcionEl.textContent = descripcion;
  }

  private alternarColapso(): void {
    this.aplicarColapsado(!this.colapsado);
    void actualizarConfigApp({ panelInfoColapsado: this.colapsado });
  }

  private aplicarColapsado(colapsado: boolean): void {
    this.colapsado = colapsado;
    this.elemento.classList.toggle("colapsado", colapsado);
    this.botonColapsar.textContent = colapsado ? "⌄" : "⌃";
  }
}
