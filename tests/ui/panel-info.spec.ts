import { expect, test } from "@playwright/test";
import { abrirApp, capturar, itemEstructura } from "./helpers";

test("el panel de info muestra el texto por defecto y reacciona al pasar el mouse sobre distintos elementos", async ({
  page,
}) => {
  await abrirApp(page);

  const titulo = page.locator(".panel-info-titulo");

  await expect(titulo).toHaveText("Verso Editor");
  await capturar(page, "panel-info-01-por-defecto");

  await page.locator(".input-album").hover();
  await expect(titulo).toHaveText("Nombre del álbum");
  await capturar(page, "panel-info-02-hover-album");

  await page.locator(".item-titulo").hover();
  await expect(titulo).toHaveText("Canción actual");
  await capturar(page, "panel-info-03-hover-cancion");

  await itemEstructura(page).hover();
  await expect(titulo).toHaveText("Estructura");
  await capturar(page, "panel-info-04-hover-estructura");

  await page.locator(".item-seccion", { hasText: /^Intro$/ }).hover();
  await expect(titulo).toHaveText("Sección");
  await capturar(page, "panel-info-05-hover-seccion");

  // Un elemento SIN data-info (ni ancestro con uno) vuelve al texto por defecto.
  await page.locator(".etiqueta-vista").hover();
  await expect(titulo).toHaveText("Verso Editor");
  await capturar(page, "panel-info-06-vuelta-a-defecto");
});

test("colapsar y expandir el panel de info", async ({ page }) => {
  await abrirApp(page);

  const panel = page.locator(".panel-info");
  const descripcion = page.locator(".panel-info-descripcion");
  const boton = page.locator(".panel-info-colapsar");

  await expect(panel).not.toHaveClass(/colapsado/);
  await expect(descripcion).toBeVisible();
  await capturar(page, "panel-info-07-expandido");

  await boton.click();
  await expect(panel).toHaveClass(/colapsado/);
  await expect(descripcion).toBeHidden();
  await capturar(page, "panel-info-08-colapsado");

  // Sigue colapsado a pesar de otras interacciones (hover sobre otro elemento).
  await page.locator(".input-album").hover();
  await expect(panel).toHaveClass(/colapsado/);
  await expect(descripcion).toBeHidden();

  await boton.click();
  await expect(panel).not.toHaveClass(/colapsado/);
  await expect(descripcion).toBeVisible();
  await capturar(page, "panel-info-09-expandido-de-nuevo");
});
