import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Orden esperado del banco (por inferencia de nombre): Intro, Verso, Coro.
 * Ctrl+↑/↓ debe recorrer exactamente lo que se ve en la barra lateral, de
 * arriba a abajo: el item fijo "Canción" (vista estructura) primero,
 * despues las tres secciones, con vuelta de punta a punta.
 */
test("Ctrl+↑/↓ recorre el orden del banco, con Estructura como primera parada", async ({ page }) => {
  await abrirApp(page);

  // El album de prueba arranca en la primera seccion de la estructura.
  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  await capturar(page, "navegacion-01-inicio-intro");

  await page.keyboard.press("Control+ArrowDown");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Verso");
  await capturar(page, "navegacion-02-verso");

  await page.keyboard.press("Control+ArrowDown");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Coro");
  await capturar(page, "navegacion-03-coro");

  // Coro -> siguiente (abajo) vuelve a Estructura (fin del banco).
  await page.keyboard.press("Control+ArrowDown");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");
  await capturar(page, "navegacion-04-estructura");

  // Estructura -> siguiente (abajo) es Intro otra vez (vuelta completa).
  await page.keyboard.press("Control+ArrowDown");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  await capturar(page, "navegacion-05-vuelta-a-intro");

  // Desde Intro, Ctrl+↑ (arriba) va a Estructura: primera parada tambien
  // recorriendo hacia arriba.
  await page.keyboard.press("Control+ArrowUp");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");
  await capturar(page, "navegacion-06-arriba-a-estructura");

  // Y de ahi, Ctrl+↑ otra vez envuelve a la ULTIMA seccion del banco (Coro).
  await page.keyboard.press("Control+ArrowUp");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Coro");
  await capturar(page, "navegacion-07-arriba-envuelve-a-coro");
});
