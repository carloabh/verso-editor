import { expect, test } from "@playwright/test";
import { abrirApp, capturar, itemEstructura } from "./helpers";

/**
 * Tope de la barra lateral: tres elementos, de arriba a abajo.
 * (1) Nombre del álbum (".input-album"): clic entra en modo edición.
 * (2) Identidad de la CANCIÓN actual (icono ♪ + ".input-identidad-cancion"):
 *     muestra el nombre REAL de la canción (no un texto fijo "Canción"),
 *     clic en cualquier parte de la fila entra en modo edición (renombra
 *     el .verso).
 * (3) Item fijo "Estructura" (".item-seccion", primer elemento de esa
 *     lista, misma tipografía que Verso/Coro): clic abre la vista
 *     estructura sin activar ningún renombrado -- ni el del álbum, ni el
 *     de la canción, ni el de ninguna sección.
 */
test("álbum y canción son editables; el item fijo Estructura no activa ningún renombrado", async ({ page }) => {
  await abrirApp(page);

  // (1) Nombre del album.
  const inputAlbum = page.locator(".input-album");
  await expect(inputAlbum).toHaveValue("Álbum de prueba");
  await inputAlbum.click();
  await expect(inputAlbum).toBeFocused();
  await capturar(page, "identidad-01-album-en-modo-edicion");
  await page.keyboard.press("Escape");
  await expect(inputAlbum).not.toBeFocused();

  // (2) Identidad de la cancion actual: nombre REAL de la cancion (no
  // "Canción" fijo), y clic en el icono (fuera del input) tambien enfoca.
  const inputCancion = page.locator(".input-identidad-cancion");
  await expect(inputCancion).toHaveValue("Canción de prueba");
  await page.locator(".icono-estructura").click();
  await expect(inputCancion).toBeFocused();
  await capturar(page, "identidad-02-cancion-en-modo-edicion");
  await page.keyboard.press("Escape");
  await expect(inputCancion).not.toBeFocused();

  // (3) Item fijo "Estructura": clic abre la vista sin activar ningun
  // renombrado (ni album, ni cancion, ni ninguna seccion).
  await itemEstructura(page).click();

  await expect(page.locator(".etiqueta-vista")).toHaveText("Estructura");
  await expect(inputAlbum).not.toBeFocused();
  await expect(inputCancion).not.toBeFocused();
  await expect(page.locator(".input-inline-seccion")).toHaveCount(0);
  await capturar(page, "identidad-03-estructura-sin-renombrar");
});
