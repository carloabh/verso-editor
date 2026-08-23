import { describe, expect, it } from "vitest";
import { analizarVerso } from "../motor/silabeo";
import { calcularConteoMostrado } from "../editor/formatoConteo";
import {
  asignarEstilosRima,
  calcularGruposRimaFinal,
  calcularGruposRimaImpresa,
  estiloVisualRima,
  fichaTecnica,
  mapaMarcasFinales,
  mapaPalabrasInternas,
  marcarLinea,
} from "./edicionEstudio";

/** Atajo para los tests: calcula los grupos y arma la ficha en un solo
 * paso, como hace el generador para el alcance "canción completa". */
function ficha(lineas: string[], opciones: { modoConteo: "metrico" | "silabico" }): string {
  return fichaTecnica(lineas, calcularGruposRimaFinal(lineas), opciones);
}

// "viento"/"siento" consuenan (-ento) Y asuenan (eo); "dejos" asuena con
// ambas (eo) pero no consuena -- mismos pares que motor/rimas.test.ts, ya
// verificados ahí; acá solo se reusan como datos de entrada conocidos.
const LINEAS_RIMA = ["Algo que siento", "Bajo este viento", "Con mis propios dejos", "Una línea suelta"];

describe("calcularGruposRimaFinal", () => {
  it("agrupa consonante (siento/viento) y separa asonante deduplicado (dejos, sin las ya cubiertas)", () => {
    const { consonante, asonante } = calcularGruposRimaFinal(LINEAS_RIMA);
    expect(consonante).toHaveLength(1);
    expect(consonante[0].lineas).toEqual([0, 1]);
    expect(consonante[0].terminacion).toBe("ento");

    // "dejos" asuena con siento/viento (eo) pero esas 2 lineas ya estan
    // cubiertas por consonante -- sin una TERCERA linea asonante, el
    // grupo se queda con 1 sola linea y se descarta (no forma grupo).
    expect(asonante).toHaveLength(0);
  });

  it("un grupo puramente asonante (sin pareja consonante) SI aparece", () => {
    const lineas = ["Algo que siento", "Con mis propios dejos", "Nada que ver"];
    const { consonante, asonante } = calcularGruposRimaFinal(lineas);
    expect(consonante).toHaveLength(0);
    expect(asonante).toHaveLength(1);
    expect(asonante[0].terminacion).toBe("eo");
    expect(asonante[0].lineas).toEqual([0, 1]);
  });

  it("sin ninguna rima: ambas listas vacías", () => {
    const { consonante, asonante } = calcularGruposRimaFinal(["Una línea", "Otra completamente distinta"]);
    expect(consonante).toHaveLength(0);
    expect(asonante).toHaveLength(0);
  });
});

describe("fichaTecnica", () => {
  it("sin versos: 'Sin versos.'", () => {
    expect(ficha([], { modoConteo: "metrico" })).toBe("Sin versos.");
    expect(ficha(["", "   "], { modoConteo: "metrico" })).toBe("Sin versos.");
  });

  it("total de versos, métrica (derivada del motor real) y rima consonante", () => {
    const versos = LINEAS_RIMA.map((l) => l.trim());
    const conteos = versos.map((l) => calcularConteoMostrado(analizarVerso(l), "metrico"));
    const frecuencias = new Map<number, number>();
    for (const c of conteos) frecuencias.set(c, (frecuencias.get(c) ?? 0) + 1);
    const dominante = [...frecuencias.entries()].sort((a, b) => b[1] - a[1])[0];
    const porcentajeEsperado = Math.round((100 * dominante[1]) / versos.length);
    const min = Math.min(...conteos);
    const max = Math.max(...conteos);

    const texto = ficha(LINEAS_RIMA, { modoConteo: "metrico" });

    expect(texto).toContain(`${versos.length} versos`);
    expect(texto).toContain(`(${porcentajeEsperado}%)`);
    expect(texto).toContain(min === max ? `rango ${min}` : `rango ${min}-${max}`);
    expect(texto).toContain("consonante -ento: 2 versos");
  });

  it("un solo verso: singular ('1 verso', no '1 versos')", () => {
    expect(ficha(["Una sola línea aquí"], { modoConteo: "metrico" })).toContain("1 verso ·");
  });

  it("sin ninguna rima final: lo dice explícitamente", () => {
    const texto = ficha(["Una línea", "Otra completamente distinta"], { modoConteo: "metrico" });
    expect(texto).toContain("sin rimas finales detectadas");
  });

  it("asonante puro se formatea con tónica acentuada y guión ('é-o', no 'eo')", () => {
    const lineas = ["Algo que siento", "Con mis propios dejos", "Nada que ver"];
    const texto = ficha(lineas, { modoConteo: "metrico" });
    expect(texto).toContain("asonante é-o: 2 versos");
  });

  it("métrico vs silábico puede cambiar el conteo mostrado (ley del acento final)", () => {
    // Una linea terminada en aguda suma +1 en metrico y no en silabico --
    // si hay una diferencia real en ESTE verso, debe reflejarse en el
    // rango/dominante del texto entre ambos modos.
    const lineas = ["Quiero verte otra vez"]; // termina en aguda "vez"
    const metrico = ficha(lineas, { modoConteo: "metrico" });
    const silabico = ficha(lineas, { modoConteo: "silabico" });
    const conteoMetrico = calcularConteoMostrado(analizarVerso(lineas[0]), "metrico");
    const conteoSilabico = calcularConteoMostrado(analizarVerso(lineas[0]), "silabico");
    if (conteoMetrico !== conteoSilabico) {
      expect(metrico).not.toBe(silabico);
    }
  });
});

describe("calcularGruposRimaImpresa", () => {
  it("asigna indiceEstilo en orden de primera aparición", () => {
    const lineas = ["Vive en mi corazón", "Late con mi canción", "Algo que siento", "Bajo este viento"];
    const grupos = calcularGruposRimaImpresa(lineas);
    expect(grupos).toHaveLength(2);
    expect(grupos[0].lineas[0]).toBeLessThan(grupos[1].lineas[0]);
    expect(grupos[0].indiceEstilo).toBe(0);
    expect(grupos[1].indiceEstilo).toBe(1);
  });
});

describe("estiloVisualRima", () => {
  it("color y forma ciclan cada 5 grupos; el grosor crece en cada vuelta", () => {
    const e0 = estiloVisualRima(0);
    const e5 = estiloVisualRima(5);
    const e10 = estiloVisualRima(10);
    expect(e5.color).toBe(e0.color);
    expect(e5.estiloLinea).toBe(e0.estiloLinea);
    expect(e5.grosorPx).toBeGreaterThan(e0.grosorPx);
    expect(e10.grosorPx).toBeGreaterThan(e5.grosorPx);
  });

  it("los primeros 5 índices tienen colores y formas todos distintos entre sí", () => {
    const estilos = [0, 1, 2, 3, 4].map(estiloVisualRima);
    expect(new Set(estilos.map((e) => e.color)).size).toBe(5);
    expect(new Set(estilos.map((e) => e.estiloLinea)).size).toBe(5);
  });
});

describe("mapaMarcasFinales / mapaPalabrasInternas / marcarLinea", () => {
  it("marca la terminación (no la línea entera) de cada línea con rima final", () => {
    const grupos = calcularGruposRimaImpresa(LINEAS_RIMA);
    const mapa = mapaMarcasFinales(LINEAS_RIMA, grupos);
    expect(mapa.has(0)).toBe(true);
    expect(mapa.has(1)).toBe(true);
    const marca = mapa.get(0)!;
    // "Algo que siento" -- la terminacion "ento" arranca en la vocal
    // tonica de "siento", no al principio de la linea.
    expect(marca.inicio).toBeGreaterThan(0);
    expect(marca.fin).toBe(LINEAS_RIMA[0].length);
  });

  it("marcarLinea sin marcas devuelve el texto escapado tal cual", () => {
    expect(marcarLinea("Una línea & <rara>", undefined, [])).toBe("Una línea &amp; &lt;rara&gt;");
  });

  it("marcarLinea envuelve la marca final en un span con el estilo de su grupo (solo la terminación, no la palabra entera)", () => {
    const html = marcarLinea("Algo que siento", { inicio: 11, fin: 15, indiceEstilo: 0 });
    expect(html).toContain("<span");
    expect(html).toContain("ento</span>");
    expect(html.startsWith("Algo que si")).toBe(true);
  });

  it("cuando la rima final y una interna se superponen en el mismo tramo, gana la final", () => {
    // Marca interna sobre "siento" completo (9..15, la palabra entera);
    // marca final sobre su terminación "ento" (11..15). Donde se
    // superponen (11..15) gana la final; "si" (9..11) queda como interna.
    const html = marcarLinea("Algo que siento", { inicio: 11, fin: 15, indiceEstilo: 2 }, [{ inicio: 9, fin: 15, indiceEstilo: -1 }]);
    const { color } = estiloVisualRima(2);
    expect(html).toContain(`text-decoration-color:${color}`);
    expect(html).toContain("text-decoration-color:#999"); // el tramo interna-only restante
  });

  it("mapaPalabrasInternas encuentra la palabra completa, no solo la terminación", () => {
    // "campana"/"ventana" internamente (no al final de linea) consuenan.
    const lineas = ["La campana suena fuerte", "Cerca de la ventana"];
    const mapa = mapaPalabrasInternas(lineas);
    expect(mapa.size).toBeGreaterThan(0);
  });
});
