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
 * Corpus de no-regresion de la tokenizacion de palabras.
 *
 * Contexto: durante mucho tiempo hubo DOS tokenizadores con reglas
 * distintas para la puntuacion interna -- uno en analizarVerso
 * (split por espacios + recorte de no-letras en los extremos) y otro en
 * motor/rimas.ts (corte en cualquier no-letra). La divergencia cambiaba el
 * conteo de silabas del mismo verso segun quien lo contara ("d'amor y de
 * olvido": 6 o 7). Ahora hay uno solo, tokenizarPalabras, y este archivo
 * fija su comportamiento caso por caso.
 *
 * Cada caso hostil viene de letra de cancion real, no de literatura.
 */
import { describe, expect, it } from "vitest";
import { analizarVerso, dividirEnSilabas, tokenizarPalabras } from "./silabeo";
import { terminacionEnLinea, rimasInternas } from "./rimas";

const tokens = (linea: string) => tokenizarPalabras(linea).map((t) => t.palabra);
const silabas = (linea: string) => analizarVerso(linea).silabasTotales;

describe("regla 1-2: el apostrofo de elision liga y no suena", () => {
  it("'pa'l' es UNA palabra de una silaba, no 'pa' + 'l'", () => {
    expect(tokens("pa'l monte me voy")).toEqual(["pal", "monte", "me", "voy"]);
    expect(dividirEnSilabas("pal")).toEqual(["pal"]);
    expect(silabas("pa'l monte me voy")).toBe(6);
  });

  it("'d'amor' es una palabra de dos silabas", () => {
    expect(tokens("d'amor y de olvido")).toEqual(["damor", "y", "de", "olvido"]);
    expect(silabas("d'amor y de olvido")).toBe(6);
  });

  it("liga tambien con el apostrofo tipografico (U+2019), el que pega un procesador de texto", () => {
    expect(tokens("pa’l monte me voy")).toEqual(tokens("pa'l monte me voy"));
    expect(silabas("pa’l monte me voy")).toBe(silabas("pa'l monte me voy"));
  });

  it("'to'a' mantiene el hiato de 'toda' sin la d", () => {
    expect(tokens("to'a la noche")).toEqual(["toa", "la", "noche"]);
    expect(dividirEnSilabas("toa")).toEqual(["to", "a"]);
  });

  it("el apostrofo en los extremos ('na'', ''ta') no forma parte de la palabra", () => {
    expect(tokens("no queda na' de na'")).toEqual(["no", "queda", "na", "de", "na"]);
    expect(tokens("'tá lloviendo fuerte")).toEqual(["tá", "lloviendo", "fuerte"]);
  });

  it("el apostrofo eliminado no ensucia la rima: 'pa'l' rima con 'mal'", () => {
    const a = terminacionEnLinea("todo pa'l");
    const b = terminacionEnLinea("me sale mal");
    expect(a?.consonante).toBe(b?.consonante);
  });
});

describe("regla 3: guion, raya y semirraya SEPARAN", () => {
  it("'co-razón' son dos palabras y suman lo mismo que la palabra entera", () => {
    expect(tokens("co-razón partido")).toEqual(["co", "razón", "partido"]);
    expect(silabas("co-razón partido")).toBe(6);
  });

  it("separar habilita la sinalefa a traves del guion: 'mi-amor' son 5, no 6", () => {
    expect(tokens("mi-amor perdido")).toEqual(["mi", "amor", "perdido"]);
    expect(silabas("mi-amor perdido")).toBe(5);
  });

  it("'la-alegría' da 6: entre palabras hay sinalefa, dentro de una habria hiato", () => {
    expect(silabas("la-alegría eterna")).toBe(6);
    // unidas en una sola palabra, "aa" seria hiato y daria 7: por eso separar importa
    expect(silabas("laalegría eterna")).toBe(7);
  });

  it("raya y semirraya pegadas separan igual que el guion", () => {
    expect(tokens("guion—largo sin espacios")).toEqual(["guion", "largo", "sin", "espacios"]);
    expect(tokens("un guion–medio ahí")).toEqual(["un", "guion", "medio", "ahí"]);
  });
});

describe("regla 4: un token sin vocal no es palabra", () => {
  it("no quedan tokens sin nucleo vocalico en ningun caso del corpus", () => {
    for (const linea of ["d'amor", "pa'l", "S.O.S.", "llegué 1º", "co-razón"]) {
      for (const t of tokenizarPalabras(linea)) {
        expect(dividirEnSilabas(t.palabra).length).toBeGreaterThan(0);
        expect(t.palabra).toMatch(/[aeiouáéíóúüy]/i);
      }
    }
  });

  it("el ordinal 'º' no cuenta como silaba aunque Unicode lo llame letra", () => {
    expect(/\p{L}/u.test("º")).toBe(true); // premisa: Unicode lo clasifica como letra
    expect(tokens("llegué 1º a la meta")).toEqual(["llegué", "a", "la", "meta"]);
    expect(silabas("llegué 1º a la meta")).toBe(6);
  });
});

describe("regla 5: siglas y cifras no aportan silabas", () => {
  it("las cifras no son palabra (ver INFO_SILABAS: hay que escribirlas en letras)", () => {
    expect(tokens("son las 3 de la mañana")).toEqual(["son", "las", "de", "la", "mañana"]);
    // escrito en palabras si entra en la metrica: una silaba mas
    expect(silabas("son las tres de la mañana")).toBe(silabas("son las 3 de la mañana") + 1);
  });

  it("una sigla con puntos internos se descarta entera, como una cifra", () => {
    expect(tokens("mandé un S.O.S. al cielo")).toEqual(["mandé", "un", "al", "cielo"]);
    expect(tokens("volvió de EE.UU. cansado")).toEqual(["volvió", "de", "cansado"]);
    expect(tokens("murió el 44 a.C. en Roma")).toEqual(["murió", "el", "en", "Roma"]);
  });

  it("sus letras no se cuelan como palabras sueltas: 'EE.UU.' no aporta 3 silabas", () => {
    expect(tokens("volvió de EE.UU. cansado")).not.toContain("EE");
    expect(tokens("volvió de EE.UU. cansado")).not.toContain("UU");
  });

  // Falsos positivos que la regla debe EVITAR: un punto final no convierte
  // una palabra normal en sigla.
  it("una abreviatura de una sola pieza sigue siendo palabra ('etc.')", () => {
    expect(tokens("etc.")).toEqual(["etc"]);
  });

  it("'Sr.' y 'J.' no aportan silabas, pero por no tener vocal (regla 4)", () => {
    expect(tokens("Sr. Pérez llegó tarde")).toEqual(["Pérez", "llegó", "tarde"]);
    expect(tokens("J. Alfredo Jiménez")).toEqual(["Alfredo", "Jiménez"]);
  });

  it("un punto final de oracion no dispara la regla", () => {
    expect(tokens("sí... quizás mañana")).toEqual(["sí", "quizás", "mañana"]);
    expect(tokens("fin.")).toEqual(["fin"]);
    // sin espacios el patron podria confundirse; con espacios son tres palabras
    expect(tokens("no. no. no.")).toEqual(["no", "no", "no"]);
  });
});

describe("casos que ya funcionaban: no deben moverse", () => {
  const invariantes: Array<[string, number]> = [
    ["Se apaga la ciudad en la vereda", 11],
    ["la lluvia escribe sola su canción", 11],
    ["¿Qué es poesía? —dices", 8],
    ["no, no, no me llames", 6],
    ['me dijo "amor" y se fue', 8],
    ["me dijo «amor» y se fue", 8],
    ["  dos  espacios  dobles  ", 6],
    ["eterno", 3],
    ["Tú", 2],
  ];
  for (const [linea, esperado] of invariantes) {
    it(`${JSON.stringify(linea)} sigue dando ${esperado}`, () => {
      expect(silabas(linea)).toBe(esperado);
    });
  }

  it("lineas sin ninguna palabra dan 0 y no revientan", () => {
    for (const linea of ["", "...", "—", "   "]) {
      expect(tokens(linea)).toEqual([]);
      expect(silabas(linea)).toBe(0);
    }
  });
});

describe("offsets: siguen apuntando al texto ORIGINAL", () => {
  it("cada palabra conserva su posicion cruda", () => {
    const t = tokenizarPalabras("Cuando el viento");
    expect(t.map((x) => [x.palabra, x.inicio])).toEqual([
      ["Cuando", 0],
      ["el", 7],
      ["viento", 10],
    ]);
  });

  it("con apostrofo eliminado, offsets salta el caracter que ya no esta", () => {
    const [pal] = tokenizarPalabras("pa'l");
    expect(pal.palabra).toBe("pal");
    expect(pal.original).toBe("pa'l");
    expect(pal.offsets).toEqual([0, 1, 3]); // la "l" vive en la posicion 3, no en la 2
  });

  it("el subrayado de rima cae sobre la linea real, no sobre la normalizada", () => {
    const r = terminacionEnLinea("todo pa'l");
    // "pa'l": la terminacion arranca en la "a" (offset 6 de la linea cruda)
    expect(r?.inicio).toBe(6);
    expect("todo pa'l".slice(r!.inicio)).toBe("a'l");
  });

  it("rimasInternas devuelve offsets validos contra la linea cruda", () => {
    const grupos = rimasInternas(["cantaba y soñaba", "miraba sin hablar"], { modo: "consonante" });
    for (const g of grupos) {
      for (const o of g.ocurrencias) {
        const linea = ["cantaba y soñaba", "miraba sin hablar"][o.linea];
        expect(linea.slice(o.inicio, o.inicio + o.palabra.length)).toBe(o.palabra);
      }
    }
  });
});
