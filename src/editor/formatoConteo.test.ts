import { describe, expect, it } from "vitest";
import { analizarVerso } from "../motor/silabeo";
import type { AnalisisVerso } from "../motor/silabeo";
import { calcularConteoMostrado, infoDesgloseConteo } from "./formatoConteo";

describe("calcularConteoMostrado", () => {
  it("metrico: igual al total ya ajustado (silabasTotales)", () => {
    // "portón" aguda: +1. "Corriendo el portón." tiene una sinalefa
    // (Corriendo~el, "el" atono) aplicada por defecto.
    const analisis = analizarVerso("Corriendo el portón.");
    expect(calcularConteoMostrado(analisis, "metrico")).toBe(analisis.silabasTotales);
    expect(analisis.silabasTotales).toBe(6);
  });

  it("silabico: el mismo conteo pero sin el ajuste de acento final", () => {
    const analisis = analizarVerso("Corriendo el portón.");
    expect(calcularConteoMostrado(analisis, "silabico")).toBe(5);
    expect(calcularConteoMostrado(analisis, "metrico")).toBe(6);
  });

  it("llana: metrico y silabico coinciden (ajuste 0)", () => {
    const analisis = analizarVerso("Vengo desde casa");
    expect(analisis.acentuacionFinal).toBe("llana");
    expect(calcularConteoMostrado(analisis, "metrico")).toBe(calcularConteoMostrado(analisis, "silabico"));
  });
});

describe("infoDesgloseConteo", () => {
  it("modo metrico: formula completa con sinalefa aplicada", () => {
    const analisis = analizarVerso("Corriendo el portón.");
    expect(infoDesgloseConteo(analisis, "metrico")).toBe("portón|5 sílabas + 1 (aguda) = 6 · sinalefa: Corriendo‿el");
  });

  it("modo silabico: sin ajuste, con la referencia al metrico entre parentesis", () => {
    const analisis = analizarVerso("Corriendo el portón.");
    expect(infoDesgloseConteo(analisis, "silabico")).toBe("portón|5 sílabas (métrico: 6) · sinalefa: Corriendo‿el");
  });

  it("sin sinalefas: no agrega el segmento '· sinalefa:'", () => {
    const analisis = analizarVerso("Vengo desde casa");
    expect(infoDesgloseConteo(analisis, "metrico")).toBe("casa|6 sílabas + 0 (llana) = 6");
    expect(infoDesgloseConteo(analisis, "silabico")).toBe("casa|6 sílabas (métrico: 6)");
  });

  it("esdrújula: ajuste negativo con signo correcto", () => {
    // Construido directamente (no dependemos de encontrar una frase real
    // para cada categoria acentual): infoDesgloseConteo solo expone los
    // campos de AnalisisVerso, no vuelve a calcular nada.
    const analisis: AnalisisVerso = {
      linea: "el único árbol",
      silabasTotales: 5,
      sinalefas: [],
      acentuacionFinal: "esdrujula",
      desglose: { sumaSilabasPorPalabra: 6, sinalefasAplicadas: 0, ajusteAcentoFinal: -1, total: 5 },
    };
    expect(infoDesgloseConteo(analisis, "metrico")).toBe("árbol|6 sílabas - 1 (esdrújula) = 5");
  });

  it("multiples sinalefas aplicadas se listan separadas por coma", () => {
    const analisis: AnalisisVerso = {
      linea: "mi ave y tu águila",
      silabasTotales: 7,
      sinalefas: [
        { posicion: 0, palabraAnterior: "mi", palabraSiguiente: "ave", opcional: false, aplicada: true },
        { posicion: 2, palabraAnterior: "y", palabraSiguiente: "tu", opcional: false, aplicada: true },
      ],
      acentuacionFinal: "esdrujula",
      desglose: { sumaSilabasPorPalabra: 9, sinalefasAplicadas: 2, ajusteAcentoFinal: -1, total: 6 },
    };
    expect(infoDesgloseConteo(analisis, "metrico")).toContain("· sinalefa: mi‿ave, y‿tu");
  });
});
