/**
 * Validacion cruzada contra silabeador-ts (devDependency, puerto a
 * TypeScript de fsanzl/silabeador -- no existe un "silabeador-js" propio
 * de linhd-postdata/rantanplan, se investigo y no esta publicado; este es
 * el sustituto mas cercano en proposito e instalable via npm).
 *
 * Compara, sobre un corpus de >= 200 palabras variadas (agudas/llanas/
 * esdrujulas/sobresdrujulas, con diptongos, hiatos y tildes diacriticas),
 * nuestro dividirEnSilabas() contra su syllabify(), y nuestra
 * detectarAcentuacion() (via analizarVerso().acentuacionFinal, que cubre
 * tambien el caso con tilde escrita) contra su tonica().
 *
 * La primera corrida (sin las correcciones de este commit) encontro 4
 * discrepancias reales sobre 291 palabras unicas, todas corregidas en
 * silabeo.ts:
 *  - "colchón": el digrafo "ch" se partia en un cluster de 3 consonantes.
 *  - "química": la "u" muda de "qu" se trataba como vocal, generando un
 *    hiato falso contra la "í" tildada siguiente.
 *  - "pan", "bien": un monosilabo tonico se clasificaba "llana" (la regla
 *    vocal/n/s -> llana esta pensada para 2+ silabas), cuando por
 *    definicion es "aguda" -- esto afectaba el conteo metrico real via la
 *    ley del acento final.
 * Corregidas, el corpus da 0 discrepancias.
 */
import { syllabify, tonica } from "silabeador-ts";
import { describe, expect, it } from "vitest";
import { analizarVerso, dividirEnSilabas } from "./silabeo";
import { CORPUS } from "./corpusValidacion";

type CategoriaAcento = "aguda" | "llana" | "esdrujula" | "sobresdrujula";

/** silabeador-ts indexa la silaba tonica en negativo desde el final
 * (-1 = ultima = aguda, -2 = llana, -3 = esdrujula, -4+ = sobresdrujula). */
function categoriaDesdeTonica(indiceNegativo: number): CategoriaAcento {
  switch (-indiceNegativo) {
    case 1:
      return "aguda";
    case 2:
      return "llana";
    case 3:
      return "esdrujula";
    default:
      return "sobresdrujula";
  }
}

const PALABRAS = Array.from(new Set(CORPUS));

describe("validacion cruzada contra silabeador-ts", () => {
  it("el corpus tiene al menos 200 palabras unicas", () => {
    expect(PALABRAS.length).toBeGreaterThanOrEqual(200);
  });

  it("dividirEnSilabas coincide con syllabify() en todo el corpus", () => {
    const discrepancias = PALABRAS.filter((palabra) => {
      const nuestra = dividirEnSilabas(palabra).join("-").toLowerCase();
      const suya = syllabify(palabra).join("-").toLowerCase();
      return nuestra !== suya;
    });
    expect(discrepancias).toEqual([]);
  });

  it("la acentuacion (analizarVerso) coincide con tonica() en todo el corpus", () => {
    const discrepancias = PALABRAS.filter((palabra) => {
      const nuestra = analizarVerso(palabra).acentuacionFinal;
      const suya = categoriaDesdeTonica(tonica(palabra));
      return nuestra !== suya;
    });
    expect(discrepancias).toEqual([]);
  });
});
