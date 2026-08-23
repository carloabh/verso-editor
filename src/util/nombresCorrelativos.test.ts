import { describe, expect, it } from "vitest";
import { siguienteNombreCorrelativo } from "./nombresCorrelativos";

describe("siguienteNombreCorrelativo", () => {
  it("arranca en 2 si el nombre base no termina en numero", () => {
    expect(siguienteNombreCorrelativo("Verso", [])).toBe("Verso 2");
  });

  it("continua la serie si el nombre base ya termina en numero, sin anidar", () => {
    expect(siguienteNombreCorrelativo("Verso 2", [])).toBe("Verso 3");
    expect(siguienteNombreCorrelativo("Verso 9", [])).toBe("Verso 10");
  });

  it("salta al siguiente numero libre si el candidato ya existe", () => {
    expect(siguienteNombreCorrelativo("Verso", ["Verso", "Verso 2", "Verso 3"])).toBe("Verso 4");
    expect(siguienteNombreCorrelativo("Verso 2", ["Verso 2", "Verso 3", "Verso 5"])).toBe("Verso 4");
  });

  it("es insensible a mayusculas al comparar contra los existentes", () => {
    expect(siguienteNombreCorrelativo("Verso", ["verso 2"])).toBe("Verso 3");
  });
});
