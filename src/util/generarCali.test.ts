/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * El .cali lo consume un programa externo que NO ejecuta este motor: si un
 * offset esta corrido, alla no hay forma de notarlo. De ahi que casi todo
 * aca sean propiedades sobre un corpus, y no ejemplos sueltos.
 */
import { describe, expect, it } from "vitest";
import { analizarVersoCali, construirCali, VERSION_CALI } from "./generarCali";
import { tokenizarPalabras } from "../motor/silabeo";

/** Corpus: versos normales, los casos hostiles que motivaron la Fase 0, y
 * degenerados. */
const CORPUS = [
  "Sentado en la sala",
  "corriendo al balcón",
  "la lluvia escribe sola su canción",
  "no queda nada más de lo que queda",
  "Y vuelvo a caminar",
  "sin nadie que me espere en la salida",
  "¿Qué es poesía? —dices mientras clavas",
  "d'amor y de olvido",
  "pa'l monte me voy",
  "to'a la noche",
  "co-razón partido",
  "mi-amor perdido",
  "guion—largo sin espacios",
  "son las 3 de la mañana",
  "mandé un S.O.S. al cielo",
  "llegué 1º a la meta",
  "sí... quizás mañana",
  '  dos  espacios  dobles  ',
  "Tú",
  "eterno",
  "",
  "...",
];

/** Los tramos de la linea que el tokenizador considera palabra. */
function tramosDePalabra(texto: string): Array<[number, number]> {
  return tokenizarPalabras(texto).map((p) => [p.inicio, p.inicio + p.original.length]);
}

describe("propiedades del analisis por verso", () => {
  it("las silabas cubren exactamente las letras del verso, en orden", () => {
    for (const texto of CORPUS) {
      const { silabas } = analizarVersoCali(texto);
      const reconstruido = silabas.map(([i, f]) => texto.slice(i, f)).join("");
      // No es igual al texto crudo: los separadores (espacios, puntuacion)
      // quedan en los huecos entre tramos. Lo que debe coincidir son las
      // LETRAS, en orden.
      //
      // Y solo las letras: un apostrofo de elision puede caer dentro de un
      // tramo o entre dos, segun donde parta la silaba. En "pa'l" la unica
      // silaba abarca [0,4) e incluye el apostrofo; en "to'a" las silabas
      // son "to" y "a", y el apostrofo queda en el hueco. Las dos cosas son
      // correctas -- lo que se promete es cobertura de letras.
      //
      // La referencia son las PALABRAS que reconoce el tokenizador, no
      // todas las letras de la linea: las siglas ("S.O.S.") y los ordinales
      // ("1º") se descartan a proposito y no aportan silabas (Fase 0).
      const soloLetras = (s: string) => s.replace(/[^\p{L}]/gu, "");
      const palabras = tokenizarPalabras(texto).map((p) => p.original).join("");
      expect(soloLetras(reconstruido)).toBe(soloLetras(palabras));
    }
  });

  it("cada silaba cae dentro de una palabra", () => {
    for (const texto of CORPUS) {
      const { silabas } = analizarVersoCali(texto);
      const palabras = tramosDePalabra(texto);
      for (const [inicio, fin] of silabas) {
        const dentro = palabras.some(([pi, pf]) => inicio >= pi && fin <= pf);
        expect(dentro, `silaba [${inicio},${fin}) de ${JSON.stringify(texto)}`).toBe(true);
      }
    }
  });

  it("las silabas son crecientes y no se solapan", () => {
    for (const texto of CORPUS) {
      const { silabas } = analizarVersoCali(texto);
      for (const [inicio, fin] of silabas) expect(fin).toBeGreaterThan(inicio);
      for (let i = 1; i < silabas.length; i++) {
        expect(silabas[i][0], JSON.stringify(texto)).toBeGreaterThanOrEqual(silabas[i - 1][1]);
      }
    }
  });

  it("todos los offsets caen dentro del texto", () => {
    for (const texto of CORPUS) {
      const { silabas, terminaciones } = analizarVersoCali(texto);
      for (const [inicio, fin] of silabas) {
        expect(inicio).toBeGreaterThanOrEqual(0);
        expect(fin).toBeLessThanOrEqual(texto.length);
      }
      for (const t of terminaciones) {
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThan(Math.max(texto.length, 1));
      }
    }
  });

  // Todo el .cali esta en un solo sistema de coordenadas: offsets de
  // caracter contra `texto`. Nada indexa otro arreglo.
  it("cada tonica coincide con el inicio de alguna silaba", () => {
    for (const texto of CORPUS) {
      const { silabas, tonicas } = analizarVersoCali(texto);
      const inicios = new Set(silabas.map(([i]) => i));
      for (const t of tonicas) {
        expect(inicios.has(t), `tonica ${t} de ${JSON.stringify(texto)}`).toBe(true);
      }
    }
  });

  it("cada enlace coincide con el inicio de alguna silaba, y opcional es 0 o 1", () => {
    for (const texto of CORPUS) {
      const { silabas, enlaces } = analizarVersoCali(texto);
      const inicios = new Set(silabas.map(([i]) => i));
      for (const [o, opcional] of enlaces) {
        expect(inicios.has(o), `enlace ${o} de ${JSON.stringify(texto)}`).toBe(true);
        expect([0, 1]).toContain(opcional);
      }
    }
  });

  it("no queda ningun campo que indexe otro arreglo (todo es offset)", () => {
    for (const texto of CORPUS) {
      const { silabas, tonicas, enlaces, terminaciones } = analizarVersoCali(texto);
      const maximo = texto.length;
      for (const n of [...tonicas, ...enlaces.map(([o]) => o), ...terminaciones]) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(maximo);
      }
      for (const [i, f] of silabas) {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(maximo);
      }
    }
  });

  it("cada terminacion cae dentro de alguna silaba", () => {
    for (const texto of CORPUS) {
      const { silabas, terminaciones } = analizarVersoCali(texto);
      for (const t of terminaciones) {
        expect(silabas.some(([i, f]) => t >= i && t < f), `terminacion ${t} de ${JSON.stringify(texto)}`).toBe(true);
      }
    }
  });

  it("hay una terminacion por palabra", () => {
    for (const texto of CORPUS) {
      expect(analizarVersoCali(texto).terminaciones).toHaveLength(tokenizarPalabras(texto).length);
    }
  });
});

describe("tonicas: solo palabras con acento propio", () => {
  /** El texto de la silaba que arranca en cada offset tonico. */
  function silabasTonicas(texto: string): string[] {
    const { silabas, tonicas } = analizarVersoCali(texto);
    return tonicas.map((o) => {
      const silaba = silabas.find(([i]) => i === o)!;
      return texto.slice(silaba[0], silaba[1]);
    });
  }

  it("las atonas no aportan tonica ('en' y 'la' quedan fuera)", () => {
    expect(silabasTonicas("Sentado en la sala")).toEqual(["ta", "sa"]);
  });

  it("un monosilabo con tilde SI es tonico", () => {
    expect(silabasTonicas("Tú")).toEqual(["Tú"]);
  });

  it("un monosilabo de contenido es tonico", () => {
    expect(silabasTonicas("no absorben el sol")).toContain("sol");
  });

  it("la tonica apunta al inicio de la silaba, no de la palabra", () => {
    // "Sentado": la tonica es "ta", que empieza en el offset 3
    const { tonicas } = analizarVersoCali("Sentado en la sala");
    expect(tonicas[0]).toBe(3);
  });
});

describe("verso degenerado", () => {
  it("una linea vacia da arreglos vacios, no revienta ni se saltea", () => {
    expect(analizarVersoCali("")).toEqual({ texto: "", silabas: [], tonicas: [], enlaces: [], terminaciones: [] });
  });

  it("una linea sin palabras da arreglos vacios pero conserva el texto", () => {
    const r = analizarVersoCali("...");
    expect(r.texto).toBe("...");
    expect(r.silabas).toEqual([]);
  });
});

describe("estructura del .cali", () => {
  const CANCION = {
    titulo: "Ciudad",
    ocurrencias: [
      { seccionId: "v", nombreSeccion: "Verso", texto: "linea uno\nlinea dos" },
      { seccionId: "c", nombreSeccion: "Coro", texto: "vuelve" },
      { seccionId: "v", nombreSeccion: "Verso", texto: "linea uno\nlinea dos" },
      { seccionId: "c", nombreSeccion: "Coro", texto: "vuelve" },
      { seccionId: "c", nombreSeccion: "Coro", texto: "vuelve" },
    ],
  };

  it("la estructura llega EXPANDIDA: una entrada completa por aparicion", async () => {
    const cali = await construirCali("Mi álbum", [CANCION]);
    expect(cali.obras[0].apariciones).toHaveLength(5);
    // el coro repetido trae su texto y su analisis cada vez, no una referencia
    const coros = cali.obras[0].apariciones.filter((a) => a.seccion === "c");
    expect(coros.map((c) => c.aparicion)).toEqual([1, 2, 3]);
    for (const coro of coros) expect(coro.versos[0].texto).toBe("vuelve");
  });

  it("cada aparicion sabe de que seccion salio y cual numero es", async () => {
    const cali = await construirCali("Mi álbum", [CANCION]);
    expect(cali.obras[0].apariciones.map((a) => [a.seccion, a.aparicion])).toEqual([
      ["v", 1],
      ["c", 1],
      ["v", 2],
      ["c", 2],
      ["c", 3],
    ]);
  });

  it("hay una huella por seccion, no por aparicion", async () => {
    const cali = await construirCali("Mi álbum", [CANCION]);
    expect(Object.keys(cali.obras[0].huellas).sort()).toEqual(["c", "v"]);
    expect(cali.obras[0].huellas.v).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("la huella cambia si cambia el texto de la seccion", async () => {
    const a = await construirCali("A", [CANCION]);
    const b = await construirCali("A", [
      { ...CANCION, ocurrencias: [{ seccionId: "v", nombreSeccion: "Verso", texto: "otro texto" }] },
    ]);
    expect(b.obras[0].huellas.v).not.toBe(a.obras[0].huellas.v);
  });

  it("las lineas en blanco se emiten: el indice de verso sigue al texto", async () => {
    const cali = await construirCali("A", [
      { titulo: "T", ocurrencias: [{ seccionId: "s", nombreSeccion: "S", texto: "uno\n\ntres" }] },
    ]);
    const versos = cali.obras[0].apariciones[0].versos;
    expect(versos.map((v) => v.texto)).toEqual(["uno", "", "tres"]);
  });

  it("trae version y nombre de album en la raiz", async () => {
    const cali = await construirCali("Mi álbum", [CANCION]);
    expect(cali.version).toBe(VERSION_CALI);
    expect(cali.album).toBe("Mi álbum");
    expect(typeof cali.generado).toBe("string");
  });

  it("un album vacio no revienta", async () => {
    const cali = await construirCali("Vacío", []);
    expect(cali.obras).toEqual([]);
  });

  it("el resultado es JSON serializable y sobrevive el round-trip", async () => {
    const cali = await construirCali("Mi álbum", [CANCION]);
    expect(JSON.parse(JSON.stringify(cali))).toEqual(cali);
  });
});
