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
 * Fase de exportación 2a: arma el HTML autónomo del libro (portada + índice
 * + canciones, ver util/generarLibro.ts), le agrega Paged.js (embebido
 * entero -- sin red, para que el HTML sea de verdad autónomo) y un script
 * que numera el pie de página y completa los números del índice recién
 * cuando Paged.js termina de paginar. Ese HTML final se escribe a un
 * archivo temporal y se manda a imprimir a PDF vía el comando nativo
 * `exportar_libro_pdf` (ventana de WebView2 oculta + PrintToPdf -- ver
 * src-tauri/src/imprenta.rs).
 *
 * En modo de pruebas (`?e2e`, sin backend de Tauri) no hay forma de
 * generar el PDF real -- cae a descargar el HTML ya armado (con Paged.js
 * incluido) como un .html, para que Playwright pueda al menos verificar
 * la estructura/paginación abriendo ese archivo. La verificación del PDF
 * en sí se hace corriendo la app real.
 */
import { save } from "@tauri-apps/plugin-dialog";
import { remove, writeTextFile } from "@tauri-apps/plugin-fs";
import { dirname, join, tempDir } from "@tauri-apps/api/path";
import { invoke } from "@tauri-apps/api/core";
// Ruta relativa (no un specifier de paquete): el "exports" map de pagedjs
// no expone ./dist/*.js como subpath importable, asi que un import "pagedjs/dist/..."
// falla en el build aunque funcione en dev -- una ruta relativa a
// node_modules esquiva esa resolucion y apunta directo al archivo.
import pagedjsSource from "../../node_modules/pagedjs/dist/paged.polyfill.js?raw";
import { estadoApp } from "../estado/estadoApp";
import { esModoE2E } from "../util/entornoE2E";
import { construirHtmlLibro, type CancionParaLibro, type OpcionesLibro } from "../util/generarLibro";
import { actualizarConfigApp, leerConfigApp } from "./configApp";

// Un "</script" literal dentro del propio codigo de Paged.js cerraria
// nuestro <script> antes de tiempo si no se escapa -- HTML, no JS, lo
// interpreta como texto.
const PAGEDJS_ESCAPADO = pagedjsSource.replace(/<\/script/gi, "<\\/script");

/**
 * Corre DESPUES de que Paged.js termina de paginar (window.PagedConfig.after
 * -- ver dist/paged.polyfill.js): completa el pie de pagina de cada pagina
 * real y los numeros de pagina del indice, buscando en que `.pagedjs_page`
 * quedo cada marcador de cancion (ver `idCancion` en generarLibro.ts). La
 * portada (si existe) nunca lleva numero; el indice cuenta como pagina 1.
 *
 * La señal de "listo para imprimir" es `window.__versoPaginacionLista`, un
 * booleano PLANO (nunca una Promise) que Rust sondea con ExecuteScript
 * cada 200ms (ver imprenta.rs) -- ninguna otra via es segura:
 *  - Una Promise no sirve: ExecuteScript de WebView2 no espera a que se
 *    resuelva -- limitacion documentada de la API. Con eso, PrintToPdf se
 *    disparaba casi de inmediato, con el documento a medio paginar (el bug
 *    real detras de "el PDF del álbum sale incompleto").
 *  - `window.chrome.webview.postMessage(...)` tampoco: wry registra su
 *    propio handler interno de WebMessageReceived en cada webview, que
 *    hace panic (y tumba la app entera) si la URL de origen del mensaje
 *    -- un `file://` en nuestro caso -- no pasa su parser de URI. No hay
 *    forma de evitarlo desde este lado sin dejar de usar postMessage.
 *
 * `window.__versoListoParaImprimir` (Promise) se mantiene ademas, solo
 * para quien abra este HTML fuera de WebView2 (Playwright en modo de
 * pruebas, o abrirlo a mano para depurar).
 */
const SCRIPT_NUMERACION = `
window.__versoPaginacionLista = false;
window.__versoListoParaImprimir = new Promise(function (resolve) {
  window.PagedConfig = {
    after: function (flow) {
      var paginas = document.querySelectorAll(".pagedjs_page");
      var conPortada = document.querySelector(".portada") !== null;
      paginas.forEach(function (pagina, indice) {
        if (conPortada && indice === 0) return;
        var numero = conPortada ? indice : indice + 1;
        var pie = document.createElement("div");
        pie.className = "pie-pagina";
        pie.textContent = String(numero);
        pagina.appendChild(pie);
      });
      document.querySelectorAll("[data-toc-target]").forEach(function (fila) {
        var el = document.getElementById(fila.getAttribute("data-toc-target"));
        if (!el) return;
        var pagina = el.closest(".pagedjs_page");
        if (!pagina) return;
        var indice = Array.prototype.indexOf.call(paginas, pagina);
        var numero = conPortada ? indice : indice + 1;
        var num = fila.querySelector(".fila-indice-num");
        if (num) num.textContent = String(numero);
      });
      window.__versoPaginacionLista = true;
      resolve(true);
    }
  };
});
`;

/** Nunca pasar esto como STRING de reemplazo a String.replace: contiene
 * "$'" (parte del codigo de Paged.js), que String.replace interpretaria
 * como un patron especial ("el resto del string despues del match") y
 * corromperia el HTML resultante -- de ahi la funcion como reemplazo. */
/** Exportada (ademas de usada internamente) para poder generar HTML de
 * verificacion real fuera del panel de exportacion -- ver
 * src-tauri/examples/probar_impresion.rs, que la ejercita para probar el
 * mecanismo nativo de impresion sin pasar por la UI. */
export function armarHtmlParaImprimir(canciones: CancionParaLibro[], opciones: OpcionesLibro): string {
  const html = construirHtmlLibro(canciones, opciones);
  return html.replace("</body>", () => `<script>${SCRIPT_NUMERACION}</script><script>${PAGEDJS_ESCAPADO}</script></body>`);
}

function descargarEnNavegador(contenido: string, nombreArchivo: string): void {
  const blob = new Blob([contenido], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}

/** true si se genero (o descargo) el PDF; false si el usuario cancelo el
 * dialogo nativo de guardado. */
export async function exportarLibroPdf(
  canciones: CancionParaLibro[],
  opciones: OpcionesLibro,
  nombreSugerido: string
): Promise<boolean> {
  const htmlFinal = armarHtmlParaImprimir(canciones, opciones);

  if (esModoE2E()) {
    descargarEnNavegador(htmlFinal, nombreSugerido.replace(/\.pdf$/i, ".html"));
    return true;
  }

  const config = await leerConfigApp();
  const carpetaInicial = config.ultimaCarpetaExportacion ?? estadoApp.obtener().album?.ruta ?? null;
  const defaultPath = carpetaInicial ? `${carpetaInicial}/${nombreSugerido}` : nombreSugerido;

  const rutaPdf = await save({
    title: "Exportar libro PDF",
    defaultPath,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!rutaPdf) return false;

  const rutaHtml = await join(await tempDir(), `verso-libro-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  await writeTextFile(rutaHtml, htmlFinal);
  try {
    await invoke("exportar_libro_pdf", { rutaHtml, rutaPdf });
  } finally {
    try {
      await remove(rutaHtml);
    } catch {
      // Best-effort: un temporal que no se pudo borrar no es motivo para
      // reportarle un error al usuario, el PDF ya se genero.
    }
  }

  await actualizarConfigApp({ ultimaCarpetaExportacion: await dirname(rutaPdf) });
  return true;
}
