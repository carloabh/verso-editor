import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

test("despiezar con un encabezado repetido y texto idéntico deduplica (no crea una sección extra)", async ({
  page,
}) => {
  await abrirApp(page);

  await page.keyboard.press("Control+i");
  await expect(page.locator(".titulo-overlay")).toHaveText("Despiezar canción");

  const editor = page.locator(".zona-editor-despiezar .cm-content");
  await editor.click();
  await page.keyboard.type("# Estribillo\nLetra del estribillo\n\n# Estribillo\nLetra del estribillo");
  await capturar(page, "despiezar-01-texto-pegado-con-repetido-identico");

  await page.keyboard.press("Control+Enter");

  await expect(page.locator(".capa-despiezar")).toHaveCount(0);
  await capturar(page, "despiezar-02-overlay-cerrado-sin-conflictos");

  await expect(page.locator(".item-seccion", { hasText: "Estribillo" })).toHaveCount(1);
  await capturar(page, "despiezar-03-una-sola-seccion-deduplicada");
});

test("el resumen en vivo dice cuántas secciones se reconocieron mientras se escribe", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+i");

  const resumen = page.locator(".resumen-despiece");
  await expect(resumen).toHaveText("Todavía no hay nada pegado.");

  const editor = page.locator(".zona-editor-despiezar .cm-content");
  await editor.click();

  // El error que motivó el contador: creer que el nombre va entre comillas.
  // No es ninguno de los tres formatos, así que no se reconoce nada.
  await page.keyboard.type('"Verso"\nCamino sin mirar atrás.');
  await expect(resumen).toContainText("Ningún encabezado reconocido");
  await expect(resumen).toHaveClass(/vacio/);
  await capturar(page, "despiezar-04-sin-encabezados-reconocidos");

  // Ctrl+Enter no importa nada -- pero ahora la tecla acusa recibo en vez
  // de no hacer absolutamente nada en silencio.
  await page.keyboard.press("Control+Enter");
  await expect(resumen).toHaveClass(/alerta/);
  await expect(page.locator(".capa-despiezar")).toHaveCount(1);

  // Con el formato correcto, el contador sube.
  await page.keyboard.press("Control+a");
  await page.keyboard.type("# Verso\nCamino sin mirar atrás.\n\n# Coro\nY todo lo que fue.");
  await expect(resumen).toHaveText("2 secciones");
  await expect(resumen).not.toHaveClass(/vacio/);
});

test("el resumen avisa de las líneas que se van a descartar antes del primer encabezado", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+i");

  const editor = page.locator(".zona-editor-despiezar .cm-content");
  await editor.click();
  await page.keyboard.type("Letra de prueba\npor alguien\n\n# Verso\nCamino sin mirar atrás.");

  const resumen = page.locator(".resumen-despiece");
  await expect(resumen).toContainText("1 sección");
  await expect(resumen).toContainText("se descartarán 2 líneas antes del primer encabezado");
  await capturar(page, "despiezar-05-lineas-descartadas");
});

test("el resumen distingue secciones de apariciones cuando hay repetidos", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+i");

  const editor = page.locator(".zona-editor-despiezar .cm-content");
  await editor.click();
  await page.keyboard.type("# Verso\na\n\n# Coro\nb\n\n# Verso\na");

  await expect(page.locator(".resumen-despiece")).toHaveText("2 secciones  ·  3 apariciones");
});
