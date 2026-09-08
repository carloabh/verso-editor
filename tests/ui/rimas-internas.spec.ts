import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Album de prueba, seccion "Verso":
 *   "Primera línea del verso.
 *    Siento que se acerca el viento,
 *    y respiro un poco más lento.
 *    bajo la luz del cielo."
 *
 * En modo Internas (submodo por defecto: consonante), "Siento" (linea 2),
 * "viento" (linea 2, misma linea que Siento) y "lento" (linea 3) forman
 * un unico grupo -- las tres terminan en "ento" desde la tonica. "el"
 * (atona, 2 letras) nunca participa.
 */

async function irAVersoYActivarInternas(page: import("@playwright/test").Page) {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".indicador-rima").click(); // Consonante
  await page.locator(".indicador-rima").click(); // Asonante
  await page.locator(".indicador-rima").click(); // Internas
  await expect(page.locator(".indicador-rima")).toHaveText("Rima: Internas");
}

test("modo Internas: dos palabras interiores que riman comparten color (Siento/viento/lento)", async ({ page }) => {
  await irAVersoYActivarInternas(page);
  await capturar(page, "rimas-internas-01-consonante");

  const marcas = page.locator(".cm-rima");
  await expect(marcas).toHaveCount(3);

  const textos = await marcas.allTextContents();
  expect(new Set(textos.map((t) => t.toLowerCase()))).toEqual(new Set(["siento", "viento", "lento"]));

  const claves = await marcas.evaluateAll((els) => els.map((el) => el.getAttribute("data-grupo-rima")));
  expect(new Set(claves)).toEqual(new Set([claves[0]])); // las tres, la misma clave

  const colores = await marcas.evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  expect(new Set(colores)).toEqual(new Set([colores[0]])); // mismo color

  // "Siento" y "viento" estan en la MISMA linea (interior de la linea, no
  // el final): confirma que el sombreado es por PALABRA, no por linea.
  const primeraLinea = page.locator(".cm-line", { hasText: "Siento que se acerca el viento," });
  await expect(primeraLinea.locator(".cm-rima")).toHaveCount(2);
});

test("modo Internas: una palabra atona ('el') nunca se pinta", async ({ page }) => {
  await irAVersoYActivarInternas(page);

  const textos = await page.locator(".cm-rima").allTextContents();
  expect(textos.map((t) => t.toLowerCase())).not.toContain("el");
});

test("modo Internas: el clic sobre una palabra resaltada la deja editable", async ({ page }) => {
  await irAVersoYActivarInternas(page);
  await expect(page.locator(".cm-rima")).toHaveCount(3);

  // En internas las marcas caen a mitad de linea, no solo al final: si el
  // clic las interceptara, editar una seccion resaltada seria imposible.
  const marca = page.locator(".cm-rima").first();
  await marca.click();
  await expect(page.locator(".cm-rima")).toHaveCount(3);

  const anclaDentro = await marca.evaluate((el) => {
    const seleccion = window.getSelection();
    return seleccion !== null && seleccion.anchorNode !== null && el.contains(seleccion.anchorNode);
  });
  expect(anclaDentro).toBe(true);

  // Y se puede escribir ahi mismo, que es lo que antes era imposible.
  await page.keyboard.type("X");
  await expect(page.locator(".cm-content")).toContainText("X");
  await capturar(page, "rimas-internas-02-clic-coloca-cursor");
});

test("modo Internas: submodo 'ambas' distingue consonante (pleno) de asonante (tenue)", async ({ page }) => {
  await irAVersoYActivarInternas(page);

  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: "Ambas" }).click();
  await page.keyboard.press("Escape");
  await capturar(page, "rimas-internas-03-ambas");

  // Consonante ("ento"): Siento/viento/lento -- prioridad, color pleno.
  // Asonante ("eo"): verso/Siento/viento/lento/cielo -- pero Siento,
  // viento y lento ya estan reclamadas por consonante, asi que solo
  // quedan verso+cielo (2, suficiente para seguir siendo "grupo"), en
  // tono tenue. Asonante ("ea"): Primera/acerca (2), tambien tenue.
  // Total: 3 (plenas) + 2 (tenues, "eo") + 2 (tenues, "ea") = 7.
  const marcas = page.locator(".cm-rima");
  await expect(marcas).toHaveCount(7);

  const textos = (await marcas.allTextContents()).map((t) => t.toLowerCase());
  expect(new Set(textos)).toEqual(new Set(["siento", "viento", "lento", "verso", "cielo", "primera", "acerca"]));

  const colorPleno = await page.locator(".cm-rima", { hasText: "Siento" }).evaluate((el) => getComputedStyle(el).backgroundColor);
  const colorTenue = await page.locator(".cm-rima", { hasText: "verso" }).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(colorPleno).not.toBe(colorTenue);
});
