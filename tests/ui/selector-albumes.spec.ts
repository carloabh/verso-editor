import { expect, test } from "@playwright/test";
import { abrirApp } from "./helpers";

/**
 * En modo de pruebas hay dos albumes falsos disponibles (ver
 * flujoAlbum.listarAlbumesConocidos/abrirAlbumPorNombre): "Álbum de
 * prueba" (el que carga abrirApp) y "Segundo álbum de prueba" -- sin
 * ninguna llamada real a disco.
 */

test("Ctrl+Shift+O: elegir un álbum de la lista lo deja cargado con sus canciones", async ({ page }) => {
  await abrirApp(page);
  await expect(page.locator(".input-album")).toHaveValue("Álbum de prueba");

  await page.keyboard.press("Control+Shift+o");
  const filaSegundoAlbum = page.locator(".item-paleta", { hasText: "Segundo álbum de prueba" });
  await expect(filaSegundoAlbum).toBeVisible();

  await filaSegundoAlbum.click();

  await expect(page.locator(".input-album")).toHaveValue("Segundo álbum de prueba");
  await expect(page.locator(".input-identidad-cancion")).toHaveValue("Otra canción");
  await expect(page.locator(".item-seccion", { hasText: "Verso" })).toBeVisible();
});

test("Ctrl+Shift+O: también funciona con Enter tras filtrar por texto", async ({ page }) => {
  await abrirApp(page);

  await page.keyboard.press("Control+Shift+o");
  await page.locator(".input-paleta").fill("Segundo");
  await page.keyboard.press("Enter");

  await expect(page.locator(".input-album")).toHaveValue("Segundo álbum de prueba");
  await expect(page.locator(".panel-paleta")).toHaveCount(0);
});

test("Ctrl+Shift+O: elegir el álbum ya abierto no rompe nada y el overlay se cierra", async ({ page }) => {
  await abrirApp(page);

  await page.keyboard.press("Control+Shift+o");
  await page.locator(".item-paleta > span:first-child", { hasText: /^Álbum de prueba$/ }).click();

  await expect(page.locator(".panel-paleta")).toHaveCount(0);
  await expect(page.locator(".input-album")).toHaveValue("Álbum de prueba");
});

test("el ▾ junto al álbum abre el gestor, y eliminar el álbum pide su nombre exacto", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".boton-albumes").click();
  await expect(page.locator(".item-paleta", { hasText: "Álbum de prueba" }).first()).toContainText("actual");

  await page.locator(".item-paleta-peligroso", { hasText: "Eliminar álbum actual" }).click();
  const boton = page.locator(".boton-peligroso");
  await expect(boton).toBeDisabled();
  await page.locator(".input-dialogo").fill("Álbum de");
  await expect(boton).toBeDisabled();
  await page.locator(".input-dialogo").fill("Álbum de prueba");
  await page.keyboard.press("Enter");

  await expect(page.locator(".input-album")).toHaveValue("Segundo álbum de prueba");
});

test("Supr + Enter sobre una sección no la borra: el diálogo parte en Cancelar", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: "Coro" }).click();
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Delete");
  await expect(page.locator(".panel-confirmacion")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".panel-confirmacion")).toHaveCount(0);
  await expect(page.locator(".item-seccion", { hasText: "Coro" })).toBeVisible();

  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Delete");
  await expect(page.locator(".panel-confirmacion .boton-secundario")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator(".item-seccion", { hasText: "Coro" })).toHaveCount(0);
});
