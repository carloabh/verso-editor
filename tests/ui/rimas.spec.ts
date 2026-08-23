import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Album de prueba (ver flujoAlbum.iniciarAlbumDePrueba): la sección
 * "Verso" tiene "...viento," / "...lento." (riman en consonante Y
 * asonante: "ento") y "...cielo." (riman solo en asonante con las otras
 * dos: "eo"). El indicador de modo empieza en "Apagado" -- un clic (o
 * Ctrl+R) lo pasa a "Consonante".
 */

test("dos líneas que riman se sombrean igual, y un clic silencia el grupo", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();

  // Apagado por defecto: sin sombreado todavia.
  await expect(page.locator(".cm-rima")).toHaveCount(0);

  await page.locator(".indicador-rima").click();
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Consonante");
  await capturar(page, "rimas-01-consonante");

  // Solo viento/lento consuenan ("ento") -- cielo NO (su consonante es "elo").
  const marcas = page.locator(".cm-rima");
  await expect(marcas).toHaveCount(2);
  const claveA = await marcas.nth(0).getAttribute("data-grupo-rima");
  const claveB = await marcas.nth(1).getAttribute("data-grupo-rima");
  expect(claveA).not.toBeNull();
  expect(claveA).toBe(claveB);

  const colorA = await marcas.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
  const colorB = await marcas.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(colorA).toBe(colorB);

  // Clic sobre el sombreado silencia el grupo: desaparece toda su tinta.
  await marcas.first().click();
  await expect(page.locator(".cm-rima")).toHaveCount(0);
  await capturar(page, "rimas-02-silenciado");
});

test("cambiar el modo cambia los grupos detectados", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();

  await page.locator(".indicador-rima").click();
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Consonante");
  await expect(page.locator(".cm-rima")).toHaveCount(2); // viento + lento

  await page.locator(".indicador-rima").click();
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Asonante");
  await capturar(page, "rimas-03-asonante");
  // En asonante, "verso" (primera linea) y "cielo" tambien asuenan ("eo"):
  // el grupo crece a las 4 lineas de la seccion.
  await expect(page.locator(".cm-rima")).toHaveCount(4);

  // Internas (4to estado, experimental): distinto sistema de sombreado
  // (por palabra, no por terminacion de linea) -- probado a fondo en
  // rimas-internas.spec.ts. Aca solo confirmamos que el ciclo pasa por el.
  await page.locator(".indicador-rima").click();
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Internas");

  await page.locator(".indicador-rima").click();
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Apagado");
  await expect(page.locator(".cm-rima")).toHaveCount(0);
});

test("Ctrl+R cicla entre los cuatro modos", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();

  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Apagado");

  await page.keyboard.press("Control+r");
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Consonante");

  await page.keyboard.press("Control+r");
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Asonante");

  await page.keyboard.press("Control+r");
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Internas");

  await page.keyboard.press("Control+r");
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Apagado");
});

test("reactivar todos los grupos (paleta de comandos) vuelve a mostrar lo silenciado", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".indicador-rima").click();
  await expect(page.locator(".cm-rima")).toHaveCount(2);

  await page.locator(".cm-rima").first().click();
  await expect(page.locator(".cm-rima")).toHaveCount(0);

  await page.keyboard.press("Control+Shift+p");
  await page.locator(".input-paleta").fill("Reactivar todos los grupos");
  await page.locator(".item-paleta").first().click();

  await expect(page.locator(".cm-rima")).toHaveCount(2);
});
