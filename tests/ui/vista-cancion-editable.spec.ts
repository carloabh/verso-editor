import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

/**
 * Album de prueba (ver flujoAlbum.iniciarAlbumDePrueba): estructura
 * [Intro, Verso, Coro, Verso, Coro] -- Verso y Coro aparecen dos veces
 * cada uno, lo que permite probar la propagacion en vivo entre
 * apariciones repetidas.
 */

test("editar una aparición de una sección repetida actualiza las demás apariciones y la sección misma", async ({
  page,
}) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Canción de prueba");
  await capturar(page, "cancion-editable-01-inicial");

  const versoLineas = page.locator(".cm-line", { hasText: "Primera línea del verso." });
  await expect(versoLineas).toHaveCount(2);

  await versoLineas.first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" (editado)");

  // Las DOS apariciones dentro del mismo render reflejan el cambio.
  await expect(page.locator(".cm-line", { hasText: "Primera línea del verso. (editado)" })).toHaveCount(2);
  await capturar(page, "cancion-editable-02-propagado-a-ambas-apariciones");

  // Y la seccion misma (VISTA SECCION) tiene el mismo texto -- mismo
  // dato, sin copias -- confirmando que el cambio llego al estado real.
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await expect(page.locator(".cm-content")).toContainText("Primera línea del verso. (editado)");
  await capturar(page, "cancion-editable-03-seccion-real-actualizada");
});

test("los encabezados son intocables: no se pueden editar, borrar ni partir, y un '#' en el cuerpo es texto literal", async ({
  page,
}) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");

  const primerEncabezadoCoro = page.locator(".cm-line", { hasText: "# Coro" }).first();
  await expect(primerEncabezadoCoro).toBeVisible();
  await capturar(page, "cancion-editable-04-antes-de-intentar-romper-encabezado");

  // (a) Escribir dentro del encabezado: no lo modifica.
  await primerEncabezadoCoro.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("XYZ");
  await expect(page.locator(".cm-line", { hasText: "# Coro" }).first()).toHaveText("# Coro");

  // (b) Backspace al inicio del cuerpo: no se come el encabezado (siguen
  // siendo dos lineas separadas).
  const primerCuerpoCoro = page.locator(".cm-line", { hasText: "Primera línea del coro." }).first();
  await primerCuerpoCoro.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect(page.locator(".cm-line", { hasText: "# Coro" }).first()).toBeVisible();
  await expect(page.locator(".cm-line", { hasText: "Primera línea del coro." }).first()).toBeVisible();
  await capturar(page, "cancion-editable-05-encabezado-sigue-intacto");

  // (c) Un "#" al inicio de una linea DENTRO de una seccion es texto
  // literal: no crea una seccion nueva.
  await primerCuerpoCoro.click();
  await page.keyboard.press("Home");
  await page.keyboard.type("# no es un encabezado\n");
  await expect(page.locator(".item-seccion", { hasText: "no es un encabezado" })).toHaveCount(0);
  await capturar(page, "cancion-editable-06-numeral-en-el-cuerpo-es-texto-literal");
});

test("Enter al final de un encabezado crea una línea en la sección, no un encabezado nuevo", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");

  const encabezadoIntro = page.locator(".cm-line", { hasText: "# Intro" });
  await encabezadoIntro.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Línea nueva al principio de la intro");

  // El encabezado sigue exactamente igual, y la linea nueva quedo como
  // parte del cuerpo de Intro (VISTA SECCION lo confirma).
  await expect(page.locator(".cm-line", { hasText: "# Intro" })).toHaveText("# Intro");
  await capturar(page, "cancion-editable-07-enter-al-final-del-encabezado");

  await page.locator(".item-seccion", { hasText: "Intro" }).click();
  await expect(page.locator(".cm-content")).toContainText("Línea nueva al principio de la intro");
});

test("los conteos de sílabas al margen se actualizan al editar", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");

  const marcadorIntro = page.locator(".cm-numero-silabas").first();
  const conteoInicial = await marcadorIntro.textContent();
  expect(conteoInicial).not.toBeNull();
  await capturar(page, "cancion-editable-08-silabas-antes");

  const lineaIntro = page.locator(".cm-line", { hasText: "Primera línea de la intro." });
  await lineaIntro.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" la la la");

  await expect(marcadorIntro).not.toHaveText(conteoInicial ?? "");
  await capturar(page, "cancion-editable-09-silabas-actualizadas");
});
