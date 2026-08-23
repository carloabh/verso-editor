import { expect, test } from "@playwright/test";
import { abrirApp, capturar, itemEstructura } from "./helpers";

test("una línea no resuelta de la estructura persiste entre vistas y se resuelve al crear la sección", async ({
  page,
}) => {
  await abrirApp(page);

  await itemEstructura(page).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");

  const editor = page.locator(".zona-editor .cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Bridge X");

  const lineaRoja = page.locator(".zona-editor .cm-line", { hasText: "Bridge X" });
  await expect(lineaRoja).toHaveClass(/cm-linea-no-resuelta/);
  await capturar(page, "estructura-01-linea-roja");

  // Cambiar de vista (a una seccion) y volver a la estructura.
  await page.locator(".item-seccion", { hasText: "Intro" }).click();
  await itemEstructura(page).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");

  const lineaTrasVolver = page.locator(".zona-editor .cm-line", { hasText: "Bridge X" });
  await expect(lineaTrasVolver).toBeVisible();
  await expect(lineaTrasVolver).toHaveClass(/cm-linea-no-resuelta/);
  await capturar(page, "estructura-02-persiste-tras-volver");

  // Crear la seccion con ese nombre exacto: la linea se resuelve sola.
  await page.locator(".boton-nuevo-pie").click();
  const inputNombre = page.locator(".input-inline-seccion");
  await inputNombre.fill("Bridge X");
  await inputNombre.press("Enter");

  await itemEstructura(page).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");

  const lineaResuelta = page.locator(".zona-editor .cm-line", { hasText: "Bridge X" });
  await expect(lineaResuelta).toBeVisible();
  await expect(lineaResuelta).not.toHaveClass(/cm-linea-no-resuelta/);
  await capturar(page, "estructura-03-linea-resuelta");
});
