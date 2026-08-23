import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Compartido por toda la suite de tests/ui/: abre la app en modo de
 * pruebas (?e2e -- ver flujoAlbum.iniciarAlbumDePrueba) y espera a que el
 * album de prueba este realmente cargado antes de que el test siga.
 */
export async function abrirApp(page: Page): Promise<void> {
  await page.goto("/?e2e");
  await expect(page.locator(".item-seccion", { hasText: "Intro" })).toBeVisible();
}

/** El item fijo "Estructura": mismo estilo que las secciones
 * (".item-seccion"), primer elemento del banco -- nombre exacto para no
 * confundirlo con una seccion real. */
export function itemEstructura(page: Page): Locator {
  return page.locator(".item-seccion", { hasText: /^Estructura$/ });
}

/** Una captura por paso, guardada en tests/ui/capturas/. */
export async function capturar(page: Page, nombre: string): Promise<void> {
  await page.screenshot({ path: `tests/ui/capturas/${nombre}.png` });
}
