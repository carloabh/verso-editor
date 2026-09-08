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

/**
 * El tope de textosInfo.ts (LARGO_MAXIMO_DESCRIPCION) se hace cumplir con
 * un test unitario, pero contar caracteres es solo una aproximacion: lo
 * que importa es si el texto ENTRA en la caja una vez renderizado, con la
 * fuente y el ancho reales. Eso solo se puede medir en un navegador -- los
 * mismos 300 caracteres ocupan 132px con palabras normales y 264px con
 * palabras largas.
 *
 * Si esto falla hay dos salidas: acortar el texto, o subir el alto de
 * .panel-info-descripcion. Lo que no es una salida es dejar que desborde:
 * el scroll de esa caja es inalcanzable -- para usarlo hay que meter el
 * mouse adentro, y el listener global de mouseover reemplaza el texto por
 * la descripcion del panel mismo apenas el cursor entra. El contenido se
 * destruye con el gesto de ir a buscarlo.
 */
test("ningún texto de ayuda desborda la caja del panel de información", async ({ page }) => {
  await abrirApp(page);

  const caja = page.locator(".panel-info-descripcion");
  await expect(caja).toBeVisible();

  // Los textos viven en el bundle: se leen del modulo ya cargado en la
  // pagina, en vez de reimplementar el parseo del fuente.
  const desbordan = await caja.evaluate(async (el) => {
    const modulo: Record<string, unknown> = await import("/src/textosInfo.ts");
    const original = el.textContent;
    const malos: string[] = [];

    for (const [nombre, valor] of Object.entries(modulo)) {
      if (!nombre.startsWith("INFO_") || typeof valor !== "string") continue;
      const indice = valor.indexOf("|");
      el.textContent = indice === -1 ? valor : valor.slice(indice + 1);
      if (el.scrollHeight > el.clientHeight + 1) {
        malos.push(`${nombre}: ${el.scrollHeight}px en una caja de ${el.clientHeight}px`);
      }
    }

    el.textContent = original;
    return malos;
  });

  expect(desbordan).toEqual([]);
});
