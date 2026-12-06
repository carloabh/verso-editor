import { expect, test } from "@playwright/test";
import { abrirApp } from "./helpers";

test("una canción bloqueada no se puede editar hasta desbloquearla", async ({ page }) => {
  await abrirApp(page);
  const editor = page.locator(".zona-editor .cm-content");
  const original = await editor.innerText();

  await page.locator(".boton-bloqueo").click();
  await expect(page.locator(".aviso-bloqueo")).toBeVisible();
  await expect(page.locator(".boton-bloqueo")).toHaveText("🔒");

  // El editor no acepta texto, y no hay "+ Nueva sección" ni Ctrl+N.
  await editor.click();
  await page.keyboard.type("intruso");
  await expect(editor).not.toContainText("intruso");
  expect(await editor.innerText()).toBe(original);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  const secciones = await page.locator(".item-seccion").count();
  await page.keyboard.press("Control+n");
  await expect(page.locator(".item-seccion")).toHaveCount(secciones);

  // Supr sobre una sección avisa en vez de pedir confirmación.
  await page.keyboard.press("Delete");
  await expect(page.locator(".panel-confirmacion")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("bloqueada");

  // Desbloquear desde el aviso vuelve a dejar editar.
  await page.locator(".aviso-bloqueo button").click();
  await expect(page.locator(".aviso-bloqueo")).toBeHidden();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" libre");
  await expect(editor).toContainText("libre");
});
