import { describe, expect, it } from "vitest";
import { construirHtmlLibro, type CancionParaLibro } from "./generarLibro";

const CANCION_1: CancionParaLibro = {
  titulo: "Primera canción",
  ocurrencias: [
    { seccionId: "id-intro", nombreSeccion: "Intro", texto: "Primera línea." },
    { seccionId: "id-verso", nombreSeccion: "Verso", texto: "Línea uno\nLínea dos" },
  ],
};

const CANCION_2: CancionParaLibro = {
  titulo: "Segunda canción",
  ocurrencias: [{ seccionId: "id-coro", nombreSeccion: "Coro", texto: "Estribillo" }],
};

describe("construirHtmlLibro", () => {
  it("sin portada: no incluye seccion de portada ni de indice", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).not.toContain('class="portada"');
    expect(html).not.toContain('class="indice"');
    expect(html).toContain("Primera canción");
  });

  it("con portada: titulo del album, autor y año, mas el indice", () => {
    const html = construirHtmlLibro([CANCION_1, CANCION_2], {
      estilo: "cancionero",
      portada: { tituloAlbum: "Mi álbum", autor: "Carlo", anio: 2026 },
    });
    expect(html).toContain('class="portada"');
    expect(html).toContain("Mi álbum");
    expect(html).toContain("Carlo");
    expect(html).toContain("2026");
    expect(html).toContain('class="indice"');
    expect(html).toContain("Primera canción");
    expect(html).toContain("Segunda canción");
  });

  it("autor vacio: omite la linea sin quejarse (misma convencion que exportarCancion.ts)", () => {
    const html = construirHtmlLibro([CANCION_1], {
      estilo: "cancionero",
      portada: { tituloAlbum: "Mi álbum", autor: "   ", anio: 2026 },
    });
    expect(html).not.toContain('class="autor-album"');
  });

  it("cancionero: incluye el nombre de cada seccion", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain('class="nombre-seccion">Intro<');
    expect(html).toContain('class="nombre-seccion">Verso<');
  });

  it("poemario: no incluye ningun nombre de seccion en el cuerpo", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "poemario", portada: null });
    expect(html).not.toContain('class="nombre-seccion"');
    expect(html).toContain("Primera línea.");
    expect(html).toContain("Línea uno");
  });

  it("cada linea de una seccion se envuelve en su propio parrafo (para la sangria colgante)", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "poemario", portada: null });
    expect(html).toContain('<p class="verso">Línea uno</p>');
    expect(html).toContain('<p class="verso">Línea dos</p>');
  });

  it("cada cancion abre con la clase 'cancion' (break-before:page en el CSS de imprenta)", () => {
    const html = construirHtmlLibro([CANCION_1, CANCION_2], { estilo: "cancionero", portada: null });
    expect(html.match(/class="cancion"/g)).toHaveLength(2);
  });

  it("el CSS de imprenta define A5, break-before por cancion y sangria colgante", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain("148mm 210mm");
    expect(html).toContain("break-before: page");
    expect(html).toContain("text-indent: -1em");
  });

  it("cada fila del indice trae un data-toc-target que apunta al marcador de esa cancion", () => {
    const html = construirHtmlLibro([CANCION_1, CANCION_2], {
      estilo: "cancionero",
      portada: { tituloAlbum: "Álbum", autor: "", anio: 2026 },
    });
    expect(html).toContain('data-toc-target="verso-cancion-0"');
    expect(html).toContain('id="verso-cancion-0"');
    expect(html).toContain('data-toc-target="verso-cancion-1"');
    expect(html).toContain('id="verso-cancion-1"');
  });

  it("escapa HTML en titulos y texto de las canciones", () => {
    const cancion: CancionParaLibro = {
      titulo: "<script>alert(1)</script>",
      ocurrencias: [{ seccionId: "s", nombreSeccion: "Verso <raro>", texto: "Línea con & símbolo" }],
    };
    const html = construirHtmlLibro([cancion], { estilo: "cancionero", portada: null });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Verso &lt;raro&gt;");
    expect(html).toContain("Línea con &amp; símbolo");
  });

  it("lista vacia de canciones no rompe (html valido, sin canciones)", () => {
    const html = construirHtmlLibro([], { estilo: "cancionero", portada: null });
    expect(html).toContain("<html");
    expect(html).not.toContain('class="cancion"');
  });

  it("una sola cancion sin portada: usa su titulo como <title> del documento", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain("<title>Primera canción</title>");
  });
});

describe("construirHtmlLibro: composición de libro abierto (cancionero/poemario)", () => {
  it("cancionero: márgenes espejados vía @page :left/:right (interior 20mm, exterior 15mm)", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain("@page :left");
    expect(html).toContain("@page :right");
    expect(html).toContain("margin: 20mm 20mm 18mm 15mm"); // izquierda: exterior a la izq
    expect(html).toContain("margin: 20mm 15mm 18mm 20mm"); // derecha: exterior a la der
  });

  it("poemario: la misma composición espejada aplica (no es exclusiva de cancionero)", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "poemario", portada: null });
    expect(html).toContain("@page :left");
    expect(html).toContain("@page :right");
  });

  it("cancionero/poemario: alineación espejada por lado físico (título, nombre de sección, verso)", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain(".pagedjs_left_page .titulo-cancion");
    expect(html).toContain(".pagedjs_right_page .titulo-cancion");
    expect(html).toContain(".pagedjs_left_page .verso");
    expect(html).toContain(".pagedjs_right_page .verso");
  });

  it("cancionero/poemario: el folio (.pie-pagina) se alinea por lado en vez de centrarse", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    expect(html).toContain(".pagedjs_left_page .pie-pagina { text-align: left; }");
    expect(html).toContain(".pagedjs_right_page .pie-pagina { text-align: right; }");
  });

  it("sin titulillo: ningún margin-box ni referencia al nombre del álbum en el CSS de imprenta", () => {
    const html = construirHtmlLibro([CANCION_1], {
      estilo: "cancionero",
      portada: { tituloAlbum: "Mi álbum", autor: "", anio: 2026 },
    });
    expect(html).not.toContain("@left-middle");
    expect(html).not.toContain("@right-middle");
    expect(html).not.toContain("writing-mode: vertical-rl");
  });

  it("eje único: título/nombre de sección/verso comparten el mismo modelo de caja en cada lado (mismo padding, sin compensaciones divergentes)", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    // izquierda: .verso cancela padding-left/text-indent en la primera línea
    // (mismo eje que título/sección, que no llevan padding).
    expect(html).toContain(".pagedjs_left_page .verso {\n    text-align: left;\n    padding-left: 1em;\n    padding-right: 0;\n    text-indent: -1em;\n  }");
    // derecha: los tres SIN padding -- mismo eje exacto, sin colgado
    // diferencial (ver comentario en cssLibroAbierto: text-indent no puede
    // moverlo sin direction:rtl).
    expect(html).toContain(".pagedjs_right_page .verso {\n    text-align: right;\n    padding-left: 0;\n    padding-right: 0;\n    text-indent: 0;\n  }");
  });

  it("estudio: NUNCA agrega la composición de libro abierto (sigue simétrica y sin espejar)", () => {
    const html = construirHtmlLibro([CANCION_1], {
      estilo: "estudio",
      portada: { tituloAlbum: "Mi álbum", autor: "", anio: 2026 },
      estudio: { modoConteo: "metrico", incluirRimasInternas: false, alcanceRima: "cancion" },
    });
    expect(html).not.toContain("@page :left");
    expect(html).not.toContain("@page :right");
    expect(html).not.toContain(".pagedjs_left_page .verso");
    expect(html).toContain("@page {\n    margin: 20mm;\n  }");
  });
});

describe("construirHtmlLibro: sesión tipográfica (temaTipografico)", () => {
  it("sin temaTipografico: usa 'clasica' por defecto (EB Garamond) -- ganó la comparación impresa", () => {
    const sinTema = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null });
    const conClasica = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "clasica" });
    expect(sinTema).toBe(conClasica);
    expect(sinTema).toContain('font-family: "Verso EB Garamond"');
    expect(sinTema).not.toContain("Verso Crimson Pro");
    expect(sinTema).not.toContain("Verso Cormorant Garamond");
  });

  it("el CSS de imprenta nunca cae a una fuente con nombre de sistema -- solo la fuente embebida y 'serif' genérico", () => {
    const clasica = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "clasica" });
    const serena = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "serena" });
    const contemporanea = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "contemporanea" });
    for (const html of [clasica, serena, contemporanea]) {
      expect(html).not.toContain("Georgia");
      expect(html).not.toMatch(/font-family:\s*Garamond\b/);
      expect(html).not.toContain("Iowan Old Style");
      expect(html).not.toContain("Palatino");
      expect(html).not.toContain("Book Antiqua");
    }
  });

  it("clasica: EB Garamond, versalitas en título y nombre de sección, letter-spacing pedido", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "clasica" });
    expect(html).toContain('font-family: "Verso EB Garamond"');
    expect(html).not.toContain("Verso Crimson Pro");
    expect(html).not.toContain("Verso Cormorant Garamond");
    expect(html).toContain("font-size: 11.5pt");
    expect(html).toContain("line-height: 1.5;");
    expect(html).toContain("font-size: 14pt");
    expect(html).toContain("letter-spacing: 0.08em");
    expect(html).toContain("font-variant-caps: small-caps");
  });

  it("serena: Crimson Pro medium en títulos, con aire generoso arriba", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "serena" });
    expect(html).toContain('font-family: "Verso Crimson Pro"');
    expect(html).not.toContain("Verso EB Garamond");
    expect(html).not.toContain("Verso Cormorant Garamond");
    expect(html).toContain("font-weight: 500");
    expect(html).toContain("font-size: 16pt");
    expect(html).toContain("margin-top: 24mm");
    expect(html).toContain("color: #555");
  });

  it("contemporanea: Cormorant Garamond light en títulos + Crimson Pro (itálica) en nombres de sección", () => {
    const html = construirHtmlLibro([CANCION_1], { estilo: "cancionero", portada: null, temaTipografico: "contemporanea" });
    expect(html).toContain('font-family: "Verso Cormorant Garamond"');
    expect(html).toContain('font-family: "Verso Crimson Pro"');
    expect(html).not.toContain("Verso EB Garamond");
    expect(html).toContain("font-weight: 300");
    expect(html).toContain("font-size: 22pt");
    expect(html).toContain("font-style: italic");
    expect(html).toContain("font-size: 9.5pt");
  });

  it("estudio: temaTipografico se ignora por completo, incluso si se pasa explícitamente", () => {
    const html = construirHtmlLibro([CANCION_1], {
      estilo: "estudio",
      portada: null,
      estudio: { modoConteo: "metrico", incluirRimasInternas: false, alcanceRima: "cancion" },
      temaTipografico: "clasica",
    });
    expect(html).not.toContain("Verso EB Garamond");
    expect(html).toContain("Verso Mono Estudio");
  });
});

describe("construirHtmlLibro: estudio, alcance de rimas finales", () => {
  // Dos secciones, cada una con su PROPIO par que consuena en "-ento"
  // (viento/siento en la primera, lento/aliento en la segunda) -- misma
  // terminación en las dos, pero deben tratarse como grupos
  // INDEPENDIENTES con alcance "seccion" (nunca cruzando de Verso 1 a
  // Verso 2), y como UN SOLO grupo de 4 versos con alcance "cancion".
  const CANCION_DOS_SECCIONES: CancionParaLibro = {
    titulo: "Canción con dos secciones",
    ocurrencias: [
      { seccionId: "v1", nombreSeccion: "Verso 1", texto: "Algo que siento\nBajo este viento" },
      { seccionId: "v2", nombreSeccion: "Verso 2", texto: "Un poco lento\nSin ningún aliento" },
    ],
  };

  function librarEstudio(cancion: CancionParaLibro, alcanceRima: "seccion" | "cancion"): string {
    return construirHtmlLibro([cancion], {
      estilo: "estudio",
      portada: null,
      estudio: { modoConteo: "metrico", incluirRimasInternas: false, alcanceRima },
    });
  }

  it("alcance 'seccion': la misma terminación en dos secciones distintas produce grupos independientes (colores distintos)", () => {
    const html = librarEstudio(CANCION_DOS_SECCIONES, "seccion");
    // indiceEstilo 0 (Verso 1) y 1 (Verso 2): colores Okabe-Ito consecutivos.
    expect(html).toContain("text-decoration-color:#56b4e9"); // grupo 0
    expect(html).toContain("text-decoration-color:#e69f00"); // grupo 1 -- si fueran el mismo grupo, este color no aparecería
  });

  it("alcance 'cancion': la misma terminación en dos secciones distintas se agrupa en uno solo (ficha: 4 versos)", () => {
    const html = librarEstudio(CANCION_DOS_SECCIONES, "cancion");
    expect(html).toContain("consonante -ento: 4 versos");
    // Un solo grupo -> un solo color en todo el marcado de rima final.
    expect(html).toContain("text-decoration-color:#56b4e9");
    expect(html).not.toContain("text-decoration-color:#e69f00");
  });

  it("alcance 'seccion': la ficha técnica describe los dos grupos por separado (2 versos cada uno, no 4)", () => {
    const html = librarEstudio(CANCION_DOS_SECCIONES, "seccion");
    expect(html.match(/consonante -ento: 2 versos/g)).toHaveLength(2);
    expect(html).not.toContain("consonante -ento: 4 versos");
  });

  it("rimas internas: NUNCA cruzan secciones, sin importar el alcance configurado para las finales", () => {
    // "campana" (Verso 1) / "ventana" (Verso 2) consuenan internamente --
    // pero están en secciones distintas, así que nunca deben agruparse.
    const cancion: CancionParaLibro = {
      titulo: "Canción con internas cruzadas",
      ocurrencias: [
        { seccionId: "v1", nombreSeccion: "Verso 1", texto: "La campana suena fuerte" },
        { seccionId: "v2", nombreSeccion: "Verso 2", texto: "Cerca de la ventana" },
      ],
    };
    const html = construirHtmlLibro([cancion], {
      estilo: "estudio",
      portada: null,
      estudio: { modoConteo: "metrico", incluirRimasInternas: true, alcanceRima: "cancion" },
    });
    // Si se hubieran agrupado (bug), "campana" y "ventana" llevarían el
    // subrayado interno (#999); como están en secciones distintas, NINGUNA
    // de las dos debe llevarlo -- cada una queda sola en su sección.
    expect(html).not.toContain("text-decoration-color:#999");
  });
});
