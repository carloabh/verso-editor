import { describe, expect, it } from "vitest";
import {
  calcularRangos,
  construirDocumentoCancion,
  encontrarOcurrenciaPorPosicion,
  encontrarRangoPorPosicion,
  tocaEncabezado,
  type OcurrenciaSeccion,
} from "./rutasCancion";

const OCURRENCIAS: OcurrenciaSeccion[] = [
  { seccionId: "id-intro", nombreSeccion: "Intro", texto: "Linea intro" },
  { seccionId: "id-verso", nombreSeccion: "Verso", texto: "Linea verso 1\nLinea verso 2" },
  { seccionId: "id-coro", nombreSeccion: "Coro", texto: "Linea coro" },
  { seccionId: "id-verso", nombreSeccion: "Verso", texto: "Linea verso 1\nLinea verso 2" },
  { seccionId: "id-coro", nombreSeccion: "Coro", texto: "Linea coro" },
];

describe("construirDocumentoCancion", () => {
  it("concatena encabezado + cuerpo sin lineas en blanco separadoras", () => {
    const { texto } = construirDocumentoCancion(OCURRENCIAS);
    expect(texto).toBe(
      [
        "# Intro",
        "Linea intro",
        "# Verso",
        "Linea verso 1",
        "Linea verso 2",
        "# Coro",
        "Linea coro",
        "# Verso",
        "Linea verso 1",
        "Linea verso 2",
        "# Coro",
        "Linea coro",
      ].join("\n")
    );
  });

  it("cada encabezado apunta exactamente a su propio texto en el documento", () => {
    const { texto, encabezados } = construirDocumentoCancion(OCURRENCIAS);
    for (let i = 0; i < encabezados.length; i++) {
      const enc = encabezados[i];
      expect(texto.slice(enc.from, enc.to)).toBe(`# ${OCURRENCIAS[i].nombreSeccion}`);
      expect(enc.ocurrencia).toBe(i);
    }
  });

  it("una seccion con cuerpo vacio no agrega una linea extra", () => {
    const { texto, encabezados } = construirDocumentoCancion([
      { seccionId: "a", nombreSeccion: "Intro", texto: "" },
      { seccionId: "b", nombreSeccion: "Verso", texto: "Hola" },
    ]);
    expect(texto).toBe("# Intro\n# Verso\nHola");
    expect(encabezados[1].from).toBe("# Intro\n".length);
  });

  it("una seccion vacia al final no deja un salto de linea colgando", () => {
    const { texto, encabezados } = construirDocumentoCancion([{ seccionId: "a", nombreSeccion: "Solo", texto: "" }]);
    expect(texto).toBe("# Solo");
    expect(encabezados[0].to).toBe(texto.length);
  });

  it("estructura vacia produce documento vacio", () => {
    expect(construirDocumentoCancion([])).toEqual({ texto: "", encabezados: [] });
  });

  it("estilo 'corchete' arma encabezados '[Nombre]' en vez de '# Nombre'", () => {
    const { texto, encabezados } = construirDocumentoCancion(
      [
        { seccionId: "a", nombreSeccion: "Intro", texto: "Linea" },
        { seccionId: "b", nombreSeccion: "Coro", texto: "Otra linea" },
      ],
      "corchete"
    );
    expect(texto).toBe(["[Intro]", "Linea", "[Coro]", "Otra linea"].join("\n"));
    expect(texto.slice(encabezados[0].from, encabezados[0].to)).toBe("[Intro]");
    expect(texto.slice(encabezados[1].from, encabezados[1].to)).toBe("[Coro]");
  });

  it("calcularRangos/tocaEncabezado funcionan igual sea cual sea el estilo (todo por posicion)", () => {
    const { texto, encabezados } = construirDocumentoCancion(
      [{ seccionId: "a", nombreSeccion: "Verso", texto: "Cuerpo" }],
      "corchete"
    );
    const [rango] = calcularRangos(encabezados, texto.length);
    expect(texto.slice(rango.bodyFrom, rango.bodyTo)).toBe("Cuerpo");
    // Intentar escribir dentro de "[Verso]" sigue bloqueado.
    expect(tocaEncabezado(1, 1, "x", encabezados[0])).toBe(true);
    // Enter justo al final del encabezado sigue permitido.
    expect(tocaEncabezado(encabezados[0].to, encabezados[0].to, "\n", encabezados[0])).toBe(false);
  });
});

describe("calcularRangos + ruteo de ediciones", () => {
  const { texto, encabezados } = construirDocumentoCancion(OCURRENCIAS);
  const rangos = calcularRangos(encabezados, texto.length);

  it("el cuerpo de cada rango coincide exactamente con el texto original de esa ocurrencia", () => {
    for (let i = 0; i < rangos.length; i++) {
      expect(texto.slice(rangos[i].bodyFrom, rangos[i].bodyTo)).toBe(OCURRENCIAS[i].texto);
    }
  });

  it("rutea una posicion dentro del CUARTO bloque (Verso, ocurrencia 3) a esa ocurrencia -- no a la 1", () => {
    const posicionEnOcurrencia3 = rangos[3].bodyFrom + 2;
    const encontrado = encontrarRangoPorPosicion(rangos, posicionEnOcurrencia3);
    expect(encontrado?.ocurrencia).toBe(3);
    expect(encontrado?.seccionId).toBe("id-verso");
  });

  it("rutea una posicion dentro del ultimo bloque (Coro, ocurrencia 4) a esa ocurrencia -- no a la 2", () => {
    const posicionEnOcurrencia4 = rangos[4].bodyFrom;
    const encontrado = encontrarRangoPorPosicion(rangos, posicionEnOcurrencia4);
    expect(encontrado?.ocurrencia).toBe(4);
    expect(encontrado?.seccionId).toBe("id-coro");
  });

  it("una seccion vacia al final produce un rango de cuerpo vacio sin salirse del documento", () => {
    const { texto: t2, encabezados: e2 } = construirDocumentoCancion([{ seccionId: "a", nombreSeccion: "Solo", texto: "" }]);
    const [r] = calcularRangos(e2, t2.length);
    expect(r.bodyFrom).toBe(r.bodyTo);
    expect(r.bodyFrom).toBeLessThanOrEqual(t2.length);
  });

  it("encontrarOcurrenciaPorPosicion tambien encuentra la ocurrencia cuando el cursor esta sobre el encabezado", () => {
    const posicionEnEncabezado3 = rangos[3].headerFrom + 1;
    expect(encontrarOcurrenciaPorPosicion(rangos, posicionEnEncabezado3)?.ocurrencia).toBe(3);
    expect(encontrarRangoPorPosicion(rangos, posicionEnEncabezado3)).toBeUndefined();
  });
});

describe("tocaEncabezado", () => {
  const encabezado = { from: 10, to: 17 }; // p.ej. "# Coro" en from=10..17

  it("bloquea escribir un caracter dentro del encabezado", () => {
    expect(tocaEncabezado(12, 12, "x", encabezado)).toBe(true);
  });

  it("bloquea insertar justo al INICIO del encabezado (empujaria su texto)", () => {
    expect(tocaEncabezado(10, 10, "x", encabezado)).toBe(true);
  });

  it("bloquea insertar un caracter normal justo al FINAL del encabezado", () => {
    expect(tocaEncabezado(17, 17, "x", encabezado)).toBe(true);
  });

  it("permite insertar un salto de linea justo al final del encabezado (Enter)", () => {
    expect(tocaEncabezado(17, 17, "\n", encabezado)).toBe(false);
  });

  it("permite pegar texto que empieza con salto de linea justo al final", () => {
    expect(tocaEncabezado(17, 17, "\nmas texto", encabezado)).toBe(false);
  });

  it("bloquea Backspace al inicio de la seccion siguiente (se comeria el salto de linea del encabezado)", () => {
    // Backspace en la posicion 18 (justo despues del \n que sigue al encabezado) borra [17, 18).
    expect(tocaEncabezado(17, 18, "", encabezado)).toBe(true);
  });

  it("bloquea Delete hacia adelante parado al final del encabezado", () => {
    expect(tocaEncabezado(17, 18, "", encabezado)).toBe(true);
  });

  it("bloquea una seleccion que abarca el encabezado completo", () => {
    expect(tocaEncabezado(5, 20, "", encabezado)).toBe(true);
  });

  it("permite editar texto completamente antes del encabezado", () => {
    expect(tocaEncabezado(0, 3, "hola", encabezado)).toBe(false);
  });

  it("permite editar texto completamente despues del encabezado (cuerpo de la seccion)", () => {
    expect(tocaEncabezado(18, 25, "nuevo texto", encabezado)).toBe(false);
  });
});
