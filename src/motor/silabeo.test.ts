import { describe, it, expect } from "vitest";
import { dividirEnSilabas, detectarAcentuacion, contarSilabasMetricas, analizarVerso } from "./silabeo";

describe("dividirEnSilabas", () => {
  it("divide palabras llanas simples", () => {
    expect(dividirEnSilabas("casa")).toEqual(["ca", "sa"]);
    expect(dividirEnSilabas("rosa")).toEqual(["ro", "sa"]);
  });

  it("respeta diptongos", () => {
    expect(dividirEnSilabas("cielo")).toEqual(["cie", "lo"]);
    expect(dividirEnSilabas("vuela")).toEqual(["vue", "la"]);
  });

  it("respeta hiatos por tilde", () => {
    expect(dividirEnSilabas("día")).toEqual(["dí", "a"]);
    expect(dividirEnSilabas("país")).toEqual(["pa", "ís"]);
    expect(dividirEnSilabas("poesía")).toEqual(["po", "e", "sí", "a"]);
  });

  it("respeta hiatos entre vocales fuertes", () => {
    expect(dividirEnSilabas("leer")).toEqual(["le", "er"]);
  });

  it("mantiene juntos los grupos consonanticos inseparables", () => {
    expect(dividirEnSilabas("hablar")).toEqual(["ha", "blar"]);
    expect(dividirEnSilabas("libro")).toEqual(["li", "bro"]);
  });

  it("separa grupos consonanticos no inseparables", () => {
    expect(dividirEnSilabas("gesto")).toEqual(["ges", "to"]);
    expect(dividirEnSilabas("tanto")).toEqual(["tan", "to"]);
  });

  it("no separa digrafos ch, ll, rr", () => {
    expect(dividirEnSilabas("carro")).toEqual(["ca", "rro"]);
    expect(dividirEnSilabas("calle")).toEqual(["ca", "lle"]);
    expect(dividirEnSilabas("coche")).toEqual(["co", "che"]);
  });

  it("divide correctamente corazon y arboles", () => {
    expect(dividirEnSilabas("corazón")).toEqual(["co", "ra", "zón"]);
    expect(dividirEnSilabas("árboles")).toEqual(["ár", "bo", "les"]);
  });
});

describe("detectarAcentuacion", () => {
  it("clasifica como llana las palabras sin tilde terminadas en vocal, n o s", () => {
    expect(detectarAcentuacion("casa")).toBe("llana");
    expect(detectarAcentuacion("comen")).toBe("llana");
    expect(detectarAcentuacion("libros")).toBe("llana");
  });

  it("clasifica como aguda las palabras sin tilde terminadas en otra consonante", () => {
    expect(detectarAcentuacion("papel")).toBe("aguda");
    expect(detectarAcentuacion("reloj")).toBe("aguda");
    expect(detectarAcentuacion("verdad")).toBe("aguda");
  });
});

describe("contarSilabasMetricas", () => {
  it("En tanto que de rosa y azucena -> 11 (sinalefa con monosilabo)", () => {
    expect(contarSilabasMetricas("En tanto que de rosa y azucena")).toBe(11);
  });

  it("se muestra la color en vuestro gesto -> 11", () => {
    expect(contarSilabasMetricas("se muestra la color en vuestro gesto")).toBe(11);
  });

  it("mi alma vuela -> 5 (sin sinalefa: la vocal inicial de 'alma' es tonica)", () => {
    expect(contarSilabasMetricas("mi alma vuela")).toBe(5);
  });

  it("corazón -> 4 (3 silabas + 1 por aguda)", () => {
    expect(contarSilabasMetricas("corazón")).toBe(4);
  });

  it("árboles -> 2 (3 silabas - 1 por esdrujula)", () => {
    expect(contarSilabasMetricas("árboles")).toBe(2);
  });

  it("cielo -> 2", () => {
    expect(contarSilabasMetricas("cielo")).toBe(2);
  });

  it("poesía -> 4 (hiato por tilde)", () => {
    expect(contarSilabasMetricas("poesía")).toBe(4);
  });

  it("mi amigo canta -> 5 (sinalefa con atona 'a-MI-go' se aplica por defecto)", () => {
    expect(contarSilabasMetricas("mi amigo canta")).toBe(5);
  });

  it("que él venga -> 4 por defecto (monosilabo tonico 'él' bloquea la sinalefa)", () => {
    expect(contarSilabasMetricas("que él venga")).toBe(4);
  });
});

describe("analizarVerso", () => {
  it("mi alma vuela: detecta la sinalefa como opcional y no la aplica por defecto -> 5", () => {
    const analisis = analizarVerso("mi alma vuela");
    expect(analisis.silabasTotales).toBe(5);
    expect(analisis.sinalefas).toEqual([
      { posicion: 0, palabraAnterior: "mi", palabraSiguiente: "alma", opcional: true, aplicada: false },
    ]);
  });

  it("mi alma vuela: activando manualmente la sinalefa de 'mi alma' -> 4", () => {
    const analisis = analizarVerso("mi alma vuela", { sinalefas: { 0: true } });
    expect(analisis.silabasTotales).toBe(4);
    expect(analisis.sinalefas[0].aplicada).toBe(true);
  });

  it("que él venga: detecta la sinalefa con 'él' tonico (monosilabo con tilde) como opcional, no aplicada -> 4", () => {
    const analisis = analizarVerso("que él venga");
    expect(analisis.silabasTotales).toBe(4);
    expect(analisis.sinalefas).toEqual([
      { posicion: 0, palabraAnterior: "que", palabraSiguiente: "él", opcional: true, aplicada: false },
    ]);
  });

  it("que él venga: activando la sinalefa opcional -> 3", () => {
    const analisis = analizarVerso("que él venga", { sinalefas: { 0: true } });
    expect(analisis.silabasTotales).toBe(3);
  });

  it("En tanto que de rosa y azucena: desglose y sinalefa unica no opcional", () => {
    const analisis = analizarVerso("En tanto que de rosa y azucena");
    expect(analisis.silabasTotales).toBe(11);
    expect(analisis.sinalefas).toEqual([
      { posicion: 4, palabraAnterior: "rosa", palabraSiguiente: "y", opcional: false, aplicada: true },
      { posicion: 5, palabraAnterior: "y", palabraSiguiente: "azucena", opcional: false, aplicada: false },
    ]);
    expect(analisis.desglose).toEqual({
      sumaSilabasPorPalabra: 12,
      sinalefasAplicadas: 1,
      ajusteAcentoFinal: 0,
      total: 11,
    });
  });

  it("permite desactivar una sinalefa que se aplicaria por defecto", () => {
    // "mi amigo" fusiona por defecto (la tonica de amigo es "mi", no la "a"
    // inicial); al desactivarla en la posicion 0 no queda ninguna otra
    // vocal adyacente en la linea, asi que el conteo vuelve al valor ingenuo.
    const analisis = analizarVerso("mi amigo canta", { sinalefas: { 0: false } });
    expect(analisis.silabasTotales).toBe(6);
    expect(analisis.sinalefas[0].aplicada).toBe(false);
  });
});
