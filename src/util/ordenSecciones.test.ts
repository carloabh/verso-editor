import { describe, expect, it } from "vitest";
import { claveDeOrden, compararNombres, ordenarPorNombre } from "./ordenSecciones";

describe("claveDeOrden", () => {
  it("reconoce los prefijos en español en orden musical", () => {
    const nombres = ["Coro", "Intro", "Outro", "Verso", "Puente"];
    const claves = nombres.map((n) => claveDeOrden(n).prefijo);
    expect(claves).toEqual([3, 0, 10, 1, 5]);
  });

  it("reconoce los equivalentes en ingles con el mismo prefijo que el español", () => {
    expect(claveDeOrden("Verse").prefijo).toBe(claveDeOrden("Verso").prefijo);
    expect(claveDeOrden("Chorus").prefijo).toBe(claveDeOrden("Coro").prefijo);
    expect(claveDeOrden("Pre-Chorus").prefijo).toBe(claveDeOrden("Precoro").prefijo);
    expect(claveDeOrden("Post-Chorus").prefijo).toBe(claveDeOrden("Postcoro").prefijo);
    expect(claveDeOrden("Bridge").prefijo).toBe(claveDeOrden("Puente").prefijo);
    expect(claveDeOrden("Interlude").prefijo).toBe(claveDeOrden("Interludio").prefijo);
  });

  it("no confunde Precoro/Prechorus con Coro/Chorus", () => {
    expect(claveDeOrden("Precoro").prefijo).not.toBe(claveDeOrden("Coro").prefijo);
    expect(claveDeOrden("Pre-Chorus").prefijo).not.toBe(claveDeOrden("Chorus").prefijo);
    expect(claveDeOrden("Postcoro").prefijo).not.toBe(claveDeOrden("Coro").prefijo);
  });

  it("es insensible a mayusculas, guiones y espacios", () => {
    expect(claveDeOrden("PRECORO").prefijo).toBe(claveDeOrden("precoro").prefijo);
    expect(claveDeOrden("pre coro").prefijo).toBe(claveDeOrden("pre-coro").prefijo);
  });

  it("extrae el numero final para el orden secundario", () => {
    expect(claveDeOrden("Verso 1").numero).toBe(1);
    expect(claveDeOrden("Verso 10").numero).toBe(10);
    expect(claveDeOrden("Verso").numero).toBe(0);
  });

  it("reconoce el prefijo aunque el nombre siga con mas texto (no solo numero)", () => {
    expect(claveDeOrden("Coro Final").prefijo).toBe(claveDeOrden("Coro").prefijo);
  });

  it("no reconoce prefijos inventados", () => {
    expect(claveDeOrden("Estribillo").prefijo).toBe(claveDeOrden("Zzz").prefijo);
  });
});

describe("compararNombres / ordenarPorNombre", () => {
  it("ordena por el orden musical convencional", () => {
    const nombres = ["Coro", "Verso", "Intro", "Outro", "Puente", "Precoro"];
    expect([...nombres].sort(compararNombres)).toEqual(["Intro", "Verso", "Precoro", "Coro", "Puente", "Outro"]);
  });

  it("ordena numericamente dentro del mismo prefijo, no alfabeticamente", () => {
    const nombres = ["Verso 10", "Verso 2", "Verso 1"];
    expect([...nombres].sort(compararNombres)).toEqual(["Verso 1", "Verso 2", "Verso 10"]);
  });

  it("deja las secciones sin prefijo reconocido al final, en orden alfabetico", () => {
    const nombres = ["Zeta", "Verso", "Alfa", "Coro"];
    expect([...nombres].sort(compararNombres)).toEqual(["Verso", "Coro", "Alfa", "Zeta"]);
  });

  it("ordenarPorNombre no muta la lista original y ordena objetos con .nombre", () => {
    const secciones = [{ nombre: "Coro" }, { nombre: "Intro" }, { nombre: "Verso" }];
    const original = [...secciones];
    const ordenado = ordenarPorNombre(secciones);
    expect(ordenado.map((s) => s.nombre)).toEqual(["Intro", "Verso", "Coro"]);
    expect(secciones).toEqual(original);
  });
});
