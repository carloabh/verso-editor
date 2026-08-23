import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { abrirApp } from "./helpers";

/**
 * Album de prueba (ver flujoAlbum.iniciarAlbumDePrueba): estructura
 * [Intro, Verso, Coro, Verso, Coro] -- Verso y Coro aparecen dos veces.
 */

test("el botón copia la canción con el estilo de encabezado configurado, con feedback inline", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");
  await expect(page.locator(".etiqueta-vista")).toHaveText("Canción de prueba");

  await page.locator(".columna").hover();
  const boton = page.locator(".boton-copiar-cancion");
  await expect(boton).toBeVisible();
  await boton.click();

  await expect(boton).toHaveText("✓ Copiado");
  await expect(boton).toHaveClass(/copiado/);

  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("# Intro");
  expect(texto.match(/# Verso/g)).toHaveLength(2); // repeticion expandida
  expect(texto.match(/# Coro/g)).toHaveLength(2);
});

test("cambiar el estilo de encabezado cambia el render en vivo y lo que se copia", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+ArrowRight");
  await expect(page.locator(".cm-line", { hasText: "# Intro" })).toBeVisible();

  await page.keyboard.press("Control+,");
  await page.locator(".panel-configuracion .opcion-conflicto", { hasText: "[Nombre]" }).click();
  await page.keyboard.press("Escape");

  await expect(page.locator(".cm-line", { hasText: "[Intro]" })).toBeVisible();
  await expect(page.locator(".cm-line", { hasText: "# Intro" })).toHaveCount(0);

  await page.locator(".columna").hover();
  await page.locator(".boton-copiar-cancion").click();
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("[Intro]");
  expect(texto).not.toContain("# Intro");
});

test("Ctrl+Shift+C copia la canción desde cualquier vista (no solo Cancion)", async ({ page }) => {
  await abrirApp(page);
  // Nos quedamos en la vista Seccion (Intro), no en Cancion.
  await page.keyboard.press("Control+Shift+c");
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("# Intro");
  expect(texto).toContain("# Coro");
});

test("'Copiar texto' del menu contextual copia solo el texto crudo de esa seccion", async ({ page }) => {
  await abrirApp(page);
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click();
  await page.locator(".item-seccion", { hasText: /^Verso$/ }).click({ button: "right" });
  await page.locator(".item-menu-contextual", { hasText: "Copiar texto" }).click();

  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("Siento que se acerca el viento,");
  expect(texto).not.toContain("# Verso");
});

test("el panel de exportación (Ctrl+Shift+E) guarda Markdown y texto plano", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await expect(page.locator(".panel-exportar")).toBeVisible();

  const [descargaMd] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Exportar Markdown" }).click(),
  ]);
  expect(descargaMd.suggestedFilename()).toBe("Canción de prueba.md");
  const rutaMd = await descargaMd.path();
  expect(rutaMd).not.toBeNull();
  const contenidoMd = await readFile(rutaMd as string, "utf-8");
  expect(contenidoMd).toContain("# Canción de prueba");
  expect(contenidoMd).toContain("## Verso");
  expect(contenidoMd.match(/## Coro/g)).toHaveLength(2);

  // El panel se cierra solo tras exportar -- se vuelve a abrir para el TXT.
  await expect(page.locator(".panel-exportar")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+e");

  const [descargaTxt] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Exportar texto plano" }).click(),
  ]);
  expect(descargaTxt.suggestedFilename()).toBe("Canción de prueba.txt");
  const rutaTxt = await descargaTxt.path();
  const contenidoTxt = await readFile(rutaTxt as string, "utf-8");
  expect(contenidoTxt).toContain("VERSO");
  expect(contenidoTxt).not.toContain("##");
});

test("panel de exportación: desactivar 'incluir nombres de sección' produce un archivo sin marcas de sección", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Incluir nombres de sección" }).locator("button", { hasText: "No" }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Exportar texto plano" }).click(),
  ]);
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");
  expect(contenido).not.toContain("VERSO");
  expect(contenido).not.toContain("CORO");
  expect(contenido).toContain("Siento que se acerca el viento,");
});

// --- Libro PDF (Fase de exportación 2a) -------------------------------------
//
// En modo de pruebas no hay backend de Tauri (ni WebView2) para generar un
// PDF real -- persistencia/exportarLibroPdf.ts cae a descargar el HTML ya
// armado (con Paged.js embebido) como .html, que sirve para verificar la
// ESTRUCTURA del documento. La paginación/impresión real se revisa
// corriendo la app de verdad (ver reporte de la fase).

test("panel de exportación: 'PDF (esta canción)' descarga un HTML sin portada ni índice, con Paged.js embebido", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe("Canción de prueba.html");
  const ruta = await descarga.path();
  expect(ruta).not.toBeNull();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).toContain("Paged.js");
  expect(contenido).not.toContain('class="portada"');
  expect(contenido).not.toContain('class="indice"');
  expect(contenido).toContain('class="nombre-seccion">Intro<');
  expect(contenido.match(/class="cancion"/g)).toHaveLength(1);
  expect(contenido).toContain("Siento que se acerca el viento,");
});

test("panel de exportación: 'Libro PDF (álbum completo)' descarga un HTML con portada e índice", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Libro PDF (álbum completo)" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe("Álbum de prueba.html");
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).toContain('class="portada"');
  expect(contenido).toContain("Álbum de prueba");
  expect(contenido).toContain(String(new Date().getFullYear()));
  expect(contenido).toContain('class="indice"');
  expect(contenido).toContain('data-toc-target="verso-cancion-0"');
});

test("panel de exportación: el libro-PDF incluye TODAS las canciones del álbum, incluida una sin estructura resuelta", async ({ page }) => {
  // Bug real: el PDF del álbum completo salía incompleto porque WebView2
  // no espera a que una Promise devuelta por ExecuteScript se resuelva --
  // PrintToPdf se disparaba con el documento a medio paginar (ver
  // imprenta.rs). En modo de pruebas no hay WebView2 real para reproducir
  // ESE mecanismo puntual, pero este test cubre las otras dos capas: que
  // el generador no omita canciones (ni siquiera la que no tiene ninguna
  // estructura resuelta) y que Paged.js efectivamente las pagine todas --
  // ver flujoAlbum.catalogoLibroE2E (7 canciones fijas para este caso).
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Libro PDF (álbum completo)" }).click(),
  ]);
  const ruta = await descarga.path();
  expect(ruta).not.toBeNull();
  const contenido = await readFile(ruta as string, "utf-8");

  // Capa 1: el HTML generado trae las 7 canciones, ninguna omitida.
  expect(contenido.match(/class="cancion"/g)).toHaveLength(7);
  for (let i = 1; i <= 6; i++) expect(contenido).toContain(`Canción ${i} de prueba`);
  expect(contenido).toContain("Canción sin estructura resuelta");

  // Capa 2: abrir ese mismo HTML en un navegador real y dejar que Paged.js
  // pagine de verdad -- las 7 deben terminar en alguna .pagedjs_page.
  // download.path() apunta al artefacto interno de Playwright, SIN
  // extension -- Chromium no lo reconoce como HTML por file://, asi que
  // hay que guardarlo aparte con un nombre real antes de navegar ahi.
  const rutaHtml = `${test.info().outputDir}/libro-completo.html`;
  await descarga.saveAs(rutaHtml);

  const paginaImpresion = await page.context().newPage();
  await paginaImpresion.goto(`file:///${rutaHtml.replace(/\\/g, "/")}`);
  await paginaImpresion.waitForFunction(
    async () => {
      const listo = (window as unknown as { __versoListoParaImprimir?: Promise<boolean> }).__versoListoParaImprimir;
      return listo ? await listo : false;
    },
    { timeout: 30000 }
  );

  // ".titulo-cancion" (no ".fila-indice-nombre" del indice) para no
  // confundir la pagina real de la cancion con la del indice, que tambien
  // contiene su nombre como fila del listado.
  const titulos = paginaImpresion.locator(".pagedjs_page .titulo-cancion");
  expect(await titulos.count()).toBe(7);
  for (let i = 1; i <= 6; i++) {
    await expect(titulos.filter({ hasText: `Canción ${i} de prueba` })).toHaveCount(1);
  }
  await expect(titulos.filter({ hasText: "Canción sin estructura resuelta" })).toHaveCount(1);

  await paginaImpresion.close();
});

test("panel de exportación: 'Poemario' omite los nombres de sección del libro", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Poemario" }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).not.toContain('class="nombre-seccion"');
  expect(contenido).toContain("Siento que se acerca el viento,");
});

// --- Tema tipográfico (cancionero/poemario) ---------------------------------

test("panel de exportación: 'Tema tipográfico' solo aparece con 'Cancionero'/'Poemario' elegido, nunca con 'Edición de estudio'", async ({
  page,
}) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const grupoTema = page.locator(".panel-exportar .grupo-configuracion", { hasText: "Tema tipográfico" });
  await expect(grupoTema).toBeVisible(); // Cancionero es el estilo por defecto al abrir el panel

  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Edición de estudio" }).click();
  await expect(grupoTema).toBeHidden();

  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Poemario" }).click();
  await expect(grupoTema).toBeVisible();
});

test("panel de exportación: sin tocar 'Tema tipográfico', el PDF usa 'Clásico' (EB Garamond) por defecto", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).toContain('font-family: "Verso EB Garamond"');
  expect(contenido).toContain("font-variant-caps: small-caps");
  expect(contenido).not.toContain("Verso Crimson Pro");
  expect(contenido).not.toContain("Verso Cormorant Garamond");
});

test("panel de exportación: elegir 'Sereno' o 'Contemporáneo' cambia la fuente embebida del PDF", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Tema tipográfico" }).locator("button", { hasText: "Sereno" }).click();
  const [descargaSereno] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const contenidoSereno = await readFile((await descargaSereno.path()) as string, "utf-8");
  expect(contenidoSereno).toContain('font-family: "Verso Crimson Pro"');
  expect(contenidoSereno).toContain("margin-top: 24mm");
  expect(contenidoSereno).not.toContain("Verso EB Garamond");

  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Tema tipográfico" }).locator("button", { hasText: "Contemporáneo" }).click();
  const [descargaContemporaneo] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const contenidoContemporaneo = await readFile((await descargaContemporaneo.path()) as string, "utf-8");
  expect(contenidoContemporaneo).toContain('font-family: "Verso Cormorant Garamond"');
  expect(contenidoContemporaneo).toContain('font-family: "Verso Crimson Pro"');
});

// --- Edición de estudio (Fase de exportación 2c) ----------------------------
//
// El álbum de prueba trae rimas reales ya verificadas en motor/rimas.test.ts:
// Verso termina en "viento"/"lento" (consonante -ento) y Coro en
// "corazón"/"canción" (consonante -on).

test("panel de exportación: 'Incluir rimas internas' solo aparece con 'Edición de estudio' elegida", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");

  const grupoInternas = page.locator(".panel-exportar .grupo-configuracion", { hasText: "Incluir rimas internas" });
  await expect(grupoInternas).toBeHidden();

  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Edición de estudio" }).click();
  await expect(grupoInternas).toBeVisible();

  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Cancionero" }).click();
  await expect(grupoInternas).toBeHidden();
});

test("panel de exportación: 'Edición de estudio' produce mono + conteo de sílabas + ficha técnica con las rimas reales", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Edición de estudio" }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).toContain('class="modo-estudio"');
  expect(contenido).toContain('class="ficha-tecnica"');
  expect(contenido).toContain('class="conteo-silabas-estudio"');
  // Verso y Coro aparecen 2 veces cada uno en la estructura -- "viento"/"lento"
  // (-ento) y "corazón"/"canción" (-on) riman dentro de CADA ocurrencia. El
  // alcance por defecto de la app es "seccion" (config.alcanceRima, ver
  // estadoApp.ts) -- las rimas finales del PDF de estudio ahora heredan ese
  // mismo alcance (bug corregido: antes siempre agrupaban a nivel canción
  // completa sin importar la config), así que cada ocurrencia forma su
  // PROPIO grupo de 2 versos en vez de fundirse en uno de 4.
  expect(contenido.match(/consonante -ento: 2 versos/g)).toHaveLength(2);
  expect(contenido.match(/consonante -on: 2 versos/g)).toHaveLength(2);
  expect(contenido).not.toContain("consonante -ento: 4 versos");
  expect(contenido).not.toContain("consonante -on: 4 versos");
  // Sin el toggle de internas (off por defecto), no debe haber marcado gris fino.
  expect(contenido).not.toContain("text-decoration-color:#999");
});

test("panel de exportación: 'Edición de estudio' con 'Incluir rimas internas' agrega el subrayado gris fino", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Edición de estudio" }).click();
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Incluir rimas internas" }).locator("button", { hasText: "Sí" }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "PDF (esta canción)" }).click(),
  ]);
  const ruta = await descarga.path();
  const contenido = await readFile(ruta as string, "utf-8");

  expect(contenido).toContain("text-decoration-color:#999");
});

test("panel de exportación: el libro-PDF de 'Edición de estudio' pagina completo en un navegador real", async ({ page }) => {
  await abrirApp(page);
  await page.keyboard.press("Control+Shift+e");
  await page.locator(".panel-exportar .grupo-configuracion", { hasText: "Estilo del libro" }).locator("button", { hasText: "Edición de estudio" }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".panel-exportar button", { hasText: "Libro PDF (álbum completo)" }).click(),
  ]);
  const rutaHtml = `${test.info().outputDir}/libro-estudio.html`;
  await descarga.saveAs(rutaHtml);

  const paginaImpresion = await page.context().newPage();
  await paginaImpresion.goto(`file:///${rutaHtml.replace(/\\/g, "/")}`);
  await paginaImpresion.waitForFunction(
    async () => {
      const listo = (window as unknown as { __versoListoParaImprimir?: Promise<boolean> }).__versoListoParaImprimir;
      return listo ? await listo : false;
    },
    { timeout: 30000 }
  );

  // Catálogo fijo de e2e para "álbum completo" (ver flujoAlbum.catalogoLibroE2E): 7 canciones.
  await expect(paginaImpresion.locator(".pagedjs_page .titulo-cancion")).toHaveCount(7);
  expect(await paginaImpresion.locator(".conteo-silabas-estudio").count()).toBeGreaterThan(0);
  await paginaImpresion.close();
});
