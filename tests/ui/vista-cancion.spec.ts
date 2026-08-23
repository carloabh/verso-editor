import { expect, test } from "@playwright/test";
import { abrirApp, capturar } from "./helpers";

test("Ctrl+→ alterna con la vista Canción", async ({ page }) => {
  await abrirApp(page);

  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  await capturar(page, "vista-cancion-01-antes");

  await page.keyboard.press("Control+ArrowRight");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Canción de prueba");
  await capturar(page, "vista-cancion-02-activa");

  await page.keyboard.press("Control+ArrowRight");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  await capturar(page, "vista-cancion-03-vuelta");
});
