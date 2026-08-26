import { describe, expect, it } from "vitest";
import type { ProyectoVerso } from "../estado/modelo";
import { generarMarkdown, generarTextoPlano, generarTextoVistaCancion, obtenerOcurrenciasResueltas } from "./exportarCancion";

const PROYECTO: ProyectoVerso = {
  version: 1,
  titulo: "Canción de prueba",
  secciones: [
    { id: "id-intro", nombre: "Intro", texto: "Primera línea." },
    { id: "id-verso", nombre: "Verso", texto: "Línea uno\nLínea dos" },
    { id: "id-coro", nombre: "Coro", texto: "Estribillo" },
  ],
  estructura: [
    { tipo: "seccion", id: "id-intro" },
    { tipo: "seccion", id: "id-verso" },
    { tipo: "texto", texto: "Puente" }, // no resuelta: sin seccion, se omite
    { tipo: "seccion", id: "id-coro" },
    { tipo: "seccion", id: "id-verso" }, // repetida
    { tipo: "seccion", id: "id-coro" }, // repetida
  ],
};

describe("obtenerOcurrenciasResueltas", () => {
  it("expande repeticiones (Verso y Coro aparecen dos veces cada uno)", () => {
    const ocurrencias = obtenerOcurrenciasResueltas(PROYECTO);
    expect(ocurrencias.map((o) => o.nombreSeccion)).toEqual(["Intro", "Verso", "Coro", "Verso", "Coro"]);
  });

  it("omite las lineas de estructura no resueltas ('Puente' no aparece)", () => {
    const ocurrencias = obtenerOcurrenciasResueltas(PROYECTO);
    expect(ocurrencias.some((o) => o.nombreSeccion === "Puente")).toBe(false);
  });

  it("estructura vacia produce lista vacia", () => {
    expect(obtenerOcurrenciasResueltas({ version: 1, titulo: "X", secciones: [], estructura: [] })).toEqual([]);
  });
});

describe("generarTextoVistaCancion", () => {
  it("estilo numeral (por defecto): encabezados '# Nombre'", () => {
    const texto = generarTextoVistaCancion(PROYECTO, "numeral");
    expect(texto).toBe(
      [
        "# Intro",
        "Primera línea.",
        "# Verso",
        "Línea uno",
        "Línea dos",
        "# Coro",
        "Estribillo",
        "# Verso",
        "Línea uno",
        "Línea dos",
        "# Coro",
        "Estribillo",
      ].join("\n")
    );
  });

  it("estilo corchete: encabezados '[Nombre]', mismo cuerpo", () => {
    const texto = generarTextoVistaCancion(PROYECTO, "corchete");
    expect(texto.startsWith("[Intro]\nPrimera línea.\n[Verso]")).toBe(true);
    expect(texto).not.toContain("# ");
  });

  it("no incluye la linea de estructura no resuelta", () => {
    expect(generarTextoVistaCancion(PROYECTO, "numeral")).not.toContain("Puente");
  });
});

describe("generarMarkdown", () => {
  it("con cabecera y artista: '# Titulo', '*Artista*', luego '## Nombre' por seccion", () => {
    const md = generarMarkdown(PROYECTO, "Carlo", { incluirCabecera: true, incluirNombresSeccion: true });
    expect(md.startsWith("# Canción de prueba\n\n*Carlo*\n\n## Intro\n\nPrimera línea.")).toBe(true);
    expect(md).toContain("## Verso\n\nLínea uno\nLínea dos");
    // Verso/Coro aparecen dos veces (repeticion expandida).
    expect(md.match(/## Verso/g)).toHaveLength(2);
    expect(md.match(/## Coro/g)).toHaveLength(2);
    expect(md).not.toContain("Puente");
  });

  it("artista vacio: omite esa linea sin quejarse (no hay '**' huerfano ni error)", () => {
    const md = generarMarkdown(PROYECTO, "", { incluirCabecera: true, incluirNombresSeccion: true });
    expect(md.startsWith("# Canción de prueba\n\n## Intro")).toBe(true);
    expect(md).not.toContain("*");
  });

  it("artista con solo espacios se trata como vacio", () => {
    const md = generarMarkdown(PROYECTO, "   ", { incluirCabecera: true, incluirNombresSeccion: true });
    expect(md).not.toContain("*");
  });

  it("sin cabecera: no incluye titulo ni artista", () => {
    const md = generarMarkdown(PROYECTO, "Carlo", { incluirCabecera: false, incluirNombresSeccion: true });
    expect(md).not.toContain("Canción de prueba");
    expect(md).not.toContain("Carlo");
    expect(md.startsWith("## Intro")).toBe(true);
  });

  it("sin nombres de seccion: solo el texto, sin '##'", () => {
    const md = generarMarkdown(PROYECTO, "", { incluirCabecera: false, incluirNombresSeccion: false });
    expect(md).not.toContain("##");
    expect(md).toContain("Primera línea.");
    expect(md).toContain("Estribillo");
  });
});

describe("generarTextoPlano", () => {
  it("con cabecera: titulo y artista en lineas separadas, seguidos de secciones en MAYUSCULAS", () => {
    const txt = generarTextoPlano(PROYECTO, "Carlo", { incluirCabecera: true, incluirNombresSeccion: true });
    expect(txt.startsWith("Canción de prueba\nCarlo\n\nINTRO\nPrimera línea.\n\nVERSO\nLínea uno\nLínea dos")).toBe(true);
    expect(txt).toContain("CORO\nEstribillo");
  });

  it("linea en blanco entre secciones", () => {
    const txt = generarTextoPlano(PROYECTO, "", { incluirCabecera: false, incluirNombresSeccion: true });
    expect(txt).toContain("Primera línea.\n\nVERSO");
  });

  it("artista vacio se omite sin quejarse", () => {
    const txt = generarTextoPlano(PROYECTO, "", { incluirCabecera: true, incluirNombresSeccion: false });
    expect(txt.startsWith("Canción de prueba\n\nPrimera línea.")).toBe(true);
  });

  it("sin nombres de seccion: sin mayusculas de encabezado", () => {
    const txt = generarTextoPlano(PROYECTO, "", { incluirCabecera: false, incluirNombresSeccion: false });
    expect(txt).not.toContain("INTRO");
    expect(txt).not.toContain("VERSO");
    expect(txt).toContain("Primera línea.");
  });

  it("omite la linea de estructura no resuelta", () => {
    expect(generarTextoPlano(PROYECTO, "", { incluirCabecera: false, incluirNombresSeccion: true })).not.toContain("PUENTE");
  });
});
