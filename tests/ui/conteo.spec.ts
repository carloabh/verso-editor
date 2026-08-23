import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Album de prueba (ver flujoAlbum.iniciarAlbumDePrueba): la sección
 * "Coro" tiene "...coro." (llana, sin ajuste), "...corazón," (aguda, sin
 * sinalefa aplicada) y "...canción." (aguda, con dos sinalefas
 * aplicadas: como‿un, eco‿en) -- variedad suficiente para probar el
 * cambio de modo en vivo y el desglose al hover.
 */

async function abrirConfigYElegirConteo(page: import("@playwright/test").Page, etiqueta: "Métrico" | "Silábico") {
  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: etiqueta }).click();
  await page.keyboard.press("Escape");
}

test("cambiar el modo de conteo actualiza los números en vivo (métrico vs silábico)", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Coro$/ }).click();

  const numeros = page.locator(".cm-numero-silabas");
  await expect(numeros).toHaveCount(3);

  const [coroMetrico, corazonMetrico, cancionMetrico] = await numeros.allTextContents();
  expect(corazonMetrico).toBe("8"); // "corazón": 7 + 1 (aguda)
  expect(cancionMetrico).toBe("8"); // "canción": 7 + 1 (aguda)
  await capturar(page, "conteo-01-metrico");

  await abrirConfigYElegirConteo(page, "Silábico");
  await capturar(page, "conteo-02-silabico");

  const [coroSilabico, corazonSilabico, cancionSilabico] = await numeros.allTextContents();
  // Llana: el modo no cambia nada (ajuste 0).
  expect(coroSilabico).toBe(coroMetrico);
  // Agudas: baja exactamente el ajuste (+1) al sacar la ley del acento final.
  expect(corazonSilabico).toBe("7");
  expect(cancionSilabico).toBe("7");

  // Vuelta a metrico: se restaura.
  await abrirConfigYElegirConteo(page, "Métrico");
  const [, corazonDeVuelta] = await numeros.allTextContents();
  expect(corazonDeVuelta).toBe(corazonMetrico);
});

test("hover sobre un número de sílabas muestra el desglose correcto", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Coro$/ }).click();

  const numeros = page.locator(".cm-numero-silabas");

  // Modo metrico (por defecto): "canción" tiene dos sinalefas aplicadas.
  await numeros.nth(2).hover();
  await expect(page.locator(".panel-info-titulo")).toHaveText("canción");
  await expect(page.locator(".panel-info-descripcion")).toHaveText("7 sílabas + 1 (aguda) = 8 · sinalefa: como‿un, eco‿en");
  await capturar(page, "conteo-03-hover-metrico");

  // "corazón" no tiene ninguna sinalefa aplicada: sin ese segmento.
  await numeros.nth(1).hover();
  await expect(page.locator(".panel-info-titulo")).toHaveText("corazón");
  await expect(page.locator(".panel-info-descripcion")).toHaveText("7 sílabas + 1 (aguda) = 8");

  // Modo silabico: sin el ajuste, con la referencia al metrico entre parentesis.
  await abrirConfigYElegirConteo(page, "Silábico");
  await numeros.nth(2).hover();
  await expect(page.locator(".panel-info-titulo")).toHaveText("canción");
  await expect(page.locator(".panel-info-descripcion")).toHaveText("7 sílabas (métrico: 8) · sinalefa: como‿un, eco‿en");
  await capturar(page, "conteo-04-hover-silabico");
});
