import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

test("duplicar con Ctrl+D genera el nombre correlativo y continúa la serie sin anidar", async ({ page }) => {
  await abrirApp(page);

  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Verso");
  await capturar(page, "duplicar-01-verso-activa");

  await page.keyboard.press("Control+d");

  const input = page.locator(".input-inline-seccion");
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("Verso 2");
  await capturar(page, "duplicar-02-nombre-correlativo");

  await input.press("Enter");
  await expect(page.locator(".item-seccion", { hasText: "Verso 2" })).toBeVisible();
  await capturar(page, "duplicar-03-verso-2-en-la-barra");

  // Duplicar de nuevo la seccion ORIGINAL "Verso": debe continuar la serie
  // a "Verso 3" -- nunca anidar como "Verso 2 2".
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.keyboard.press("Control+d");

  await expect(page.locator(".input-inline-seccion")).toHaveValue("Verso 3");
  await capturar(page, "duplicar-04-siguiente-correlativo");
});
