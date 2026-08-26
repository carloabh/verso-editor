/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
import { describe, expect, it } from "vitest";
import { coincidenciaDifusa } from "./fuzzy";

describe("coincidenciaDifusa", () => {
  it("encuentra sin escribir las tildes (nadie las pone al buscar)", () => {
    expect(coincidenciaDifusa("cancion", "Canción de prueba")).not.toBeNull();
    expect(coincidenciaDifusa("album", "Nuevo álbum")).not.toBeNull();
    expect(coincidenciaDifusa("configuracion", "Configuración")).not.toBeNull();
    expect(coincidenciaDifusa("datos album", "Exportar datos del álbum para otro programa (.cali)")).not.toBeNull();
  });

  it("tambien al reves: con tilde encuentra lo que no la lleva", () => {
    expect(coincidenciaDifusa("canción", "Cancion sin tilde")).not.toBeNull();
  });

  it("pliega ñ y ü (ver plegar: en una busqueda es preferible a no encontrar)", () => {
    expect(coincidenciaDifusa("nino", "niño")).not.toBeNull();
    expect(coincidenciaDifusa("pinguino", "pingüino")).not.toBeNull();
  });

  it("sigue sin coincidir lo que de verdad no esta", () => {
    expect(coincidenciaDifusa("zzz", "Configuración")).toBeNull();
    expect(coincidenciaDifusa("xyz", "Canción")).toBeNull();
  });

  it("consulta vacia coincide con todo", () => {
    expect(coincidenciaDifusa("", "lo que sea")).toBe(0);
    expect(coincidenciaDifusa("   ", "lo que sea")).toBe(0);
  });

  it("las corridas contiguas puntuan mas que las dispersas", () => {
    const contigua = coincidenciaDifusa("con", "config")!;
    const dispersa = coincidenciaDifusa("con", "c-o-n")!;
    expect(contigua).toBeGreaterThan(dispersa);
  });
});
