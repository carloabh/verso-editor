import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

test("despiezar con un encabezado repetido y texto idéntico deduplica (no crea una sección extra)", async ({
  page,
}) => {
  await abrirApp(page);

  await page.keyboard.press("Control+i");
  await expect(page.locator(".titulo-overlay")).toHaveText("Despiezar canción");

  const editor = page.locator(".zona-editor-despiezar .cm-content");
  await editor.click();
  await page.keyboard.type("# Estribillo\nLetra del estribillo\n\n# Estribillo\nLetra del estribillo");
  await capturar(page, "despiezar-01-texto-pegado-con-repetido-identico");

  await page.keyboard.press("Control+Enter");

  await expect(page.locator(".capa-despiezar")).toHaveCount(0);
  await capturar(page, "despiezar-02-overlay-cerrado-sin-conflictos");

  await expect(page.locator(".item-seccion", { hasText: "Estribillo" })).toHaveCount(1);
  await capturar(page, "despiezar-03-una-sola-seccion-deduplicada");
});
