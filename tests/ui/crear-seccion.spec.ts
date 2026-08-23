import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

test("crear sección: + enfoca el campo de nombre, escribir y Enter la agrega a la barra", async ({ page }) => {
  await abrirApp(page);
  await capturar(page, "crear-seccion-01-inicial");

  await page.locator(".boton-nuevo-pie").click();

  const input = page.locator(".input-inline-seccion");
  await expect(input).toBeVisible();
  await expect(input).toBeFocused();
  await capturar(page, "crear-seccion-02-campo-enfocado");

  await input.fill("Puente");
  await capturar(page, "crear-seccion-03-nombre-escrito");

  await input.press("Enter");

  await expect(page.locator(".input-inline-seccion")).toHaveCount(0);
  await expect(page.locator(".item-seccion", { hasText: "Puente" })).toBeVisible();
  await capturar(page, "crear-seccion-04-en-la-barra");
});
