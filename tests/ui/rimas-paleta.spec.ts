import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Album de prueba, seccion "Verso": "...viento," / "...lento." consuenan
 * ("ento"). Sirve para probar que cambiar de paleta cambia el color, y
 * que activar "distinguir por forma" agrega el subrayado -- sin afectar
 * que las dos lineas sigan siendo del MISMO grupo (mismo color/forma
 * entre si, ambos cambian juntos).
 */

test("cambiar la paleta de rimas cambia el color en vivo", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".indicador-rima").click(); // Consonante

  const marca = page.locator(".cm-rima").first();
  await expect(marca).toBeVisible();
  const colorEstandar = await marca.evaluate((el) => getComputedStyle(el).backgroundColor);

  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: "Accesible" }).click();
  await page.keyboard.press("Escape");
  await capturar(page, "rimas-paleta-01-accesible");

  const colorAccesible = await marca.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(colorAccesible).not.toBe(colorEstandar);

  // Las dos lineas del grupo siguen compartiendo color entre si.
  const marcas = page.locator(".cm-rima");
  await expect(marcas).toHaveCount(2);
  const colorA = await marcas.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
  const colorB = await marcas.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(colorA).toBe(colorB);
});

test("activar 'distinguir por forma' agrega un subrayado a los grupos de rima", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".indicador-rima").click(); // Consonante

  const marca = page.locator(".cm-rima").first();
  await expect(marca).toBeVisible();

  const sinForma = await marca.evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(sinForma).toBe("none");

  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: /^Activado$/ }).click();
  await page.keyboard.press("Escape");
  await capturar(page, "rimas-paleta-02-formas");

  const conForma = await marca.evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(conForma).toContain("underline");
  const estilo = await marca.evaluate((el) => getComputedStyle(el).textDecorationStyle);
  expect(["solid", "dotted", "dashed", "double", "wavy"]).toContain(estilo);

  // Las dos lineas del grupo comparten el mismo estilo de subrayado.
  const marcas = page.locator(".cm-rima");
  const estiloA = await marcas.nth(0).evaluate((el) => getComputedStyle(el).textDecorationStyle);
  const estiloB = await marcas.nth(1).evaluate((el) => getComputedStyle(el).textDecorationStyle);
  expect(estiloA).toBe(estiloB);
});

test("paleta y forma persisten y se aplican juntas", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".indicador-rima").click(); // Consonante

  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: "Accesible" }).click();
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: /^Activado$/ }).click();
  await page.keyboard.press("Escape");

  const marca = page.locator(".cm-rima").first();
  const conForma = await marca.evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(conForma).toContain("underline");
  await capturar(page, "rimas-paleta-03-accesible-y-formas");
});
