import { describe, expect, it } from "vitest";
import * as textos from "./textosInfo";
import { LARGO_MAXIMO_DESCRIPCION, partirInfo } from "./textosInfo";

/**
 * La caja del panel de informacion es de alto fijo (ver estilo.css,
 * .panel-info-descripcion) y eso es deliberado: si creciera con el
 * contenido, empujaria el panel entero -- y su propio boton de colapsar --
 * debajo del cursor en cada hover.
 *
 * La consecuencia es que un texto que no entra no se puede leer. El scroll
 * que aparece es inutilizable: para alcanzarlo hay que meter el mouse en el
 * panel, y el listener global de mouseover reemplaza el texto por la
 * descripcion del panel mismo apenas el cursor entra. Se destruye el
 * contenido con el gesto de ir a buscarlo.
 *
 * Por eso el tope se hace cumplir con un test y no queda como convencion:
 * es la unica forma de que la caja alcance siempre.
 */
function descripciones(): Array<readonly [string, string]> {
  return Object.entries(textos)
    .filter(([nombre, valor]) => nombre.startsWith("INFO_") && typeof valor === "string")
    .map(([nombre, valor]) => [nombre, partirInfo(valor as string).descripcion] as const);
}

describe("textos del panel de informacion", () => {
  it("hay textos que revisar (si esto falla, el filtro dejo de encontrarlos)", () => {
    expect(descripciones().length).toBeGreaterThan(20);
  });

  it("ninguna descripcion pasa el tope que entra en la caja", () => {
    const pasados = descripciones()
      .filter(([, descripcion]) => descripcion.length > LARGO_MAXIMO_DESCRIPCION)
      .map(([nombre, descripcion]) => `${nombre}: ${descripcion.length} caracteres`);
    expect(pasados).toEqual([]);
  });

  it("ninguna descripcion quedo vacia", () => {
    const vacias = descripciones()
      .filter(([, descripcion]) => descripcion.trim().length === 0)
      .map(([nombre]) => nombre);
    expect(vacias).toEqual([]);
  });

  it("todos los textos tienen la forma titulo|descripcion", () => {
    const sinBarra = Object.entries(textos)
      .filter(([nombre, valor]) => nombre.startsWith("INFO_") && typeof valor === "string")
      .filter(([, valor]) => !(valor as string).includes("|"))
      .map(([nombre]) => nombre);
    expect(sinBarra).toEqual([]);
  });
});
