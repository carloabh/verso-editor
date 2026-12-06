import { expect, test } from "@playwright/test";
import { abrirApp } from "./helpers";

test("Ctrl+Z sigue funcionando después de mirar otra sección y volver", async ({ page }) => {
  await abrirApp(page);
  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  const editor = page.locator(".zona-editor .cm-content");
  const original = await editor.innerText();

  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" agregado");
  await expect(editor).toContainText("agregado");

  await page.locator(".item-seccion", { hasText: "Coro" }).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Coro");
  await page.locator(".item-seccion", { hasText: "Intro" }).click();
  await expect(page.locator(".etiqueta-vista")).toHaveText("Intro");
  await expect(editor).toContainText("agregado");

  await editor.click();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText("agregado");
  expect(await editor.innerText()).toBe(original);
});
