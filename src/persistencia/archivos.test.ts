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
 * Persistencia no destructiva del .verso.
 *
 * Antes, migrarProyecto no fusionaba: reconstruia el objeto desde cero con
 * un literal de exactamente {titulo, secciones:[{id,nombre,texto}],
 * estructura}, asi que cualquier clave que este editor no conociera se
 * perdia en silencio al abrir y guardar. Estos tests fijan que ya no.
 *
 * archivos.ts habla con el sistema de archivos via @tauri-apps/plugin-fs,
 * que no existe en vitest (entorno "node", sin backend de Tauri): se
 * mockea con un disco en memoria. Lo que se prueba es la logica de
 * migracion y serializacion, no el IO.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const disco = new Map<string, string>();

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: async (ruta: string) => {
    const contenido = disco.get(ruta);
    if (contenido === undefined) throw new Error(`no existe: ${ruta}`);
    return contenido;
  },
  writeTextFile: async (ruta: string, contenido: string) => {
    disco.set(ruta, contenido);
  },
  exists: async (ruta: string) => disco.has(ruta),
  mkdir: async () => {},
  readDir: async () => [],
  remove: async () => {},
  rename: async () => {},
}));

vi.mock("@tauri-apps/api/path", () => ({
  join: async (...partes: string[]) => partes.join("/"),
  basename: async (ruta: string) => ruta.split("/").pop() ?? ruta,
  dirname: async (ruta: string) => ruta.split("/").slice(0, -1).join("/"),
}));

// Fuera de Tauri la app elegiria la plataforma web: estas pruebas fijan la
// de escritorio, sobre el disco en memoria de arriba.
vi.mock("../plataforma", async () => ({ plataforma: (await import("../plataforma/tauri")).plataformaTauri }));

const { leerCancion, guardarCancion } = await import("./archivos");

const RUTA = "album/cancion.verso";

/** Escribe crudo, lee con el migrador, guarda, y devuelve lo que quedo en
 * disco -- el viaje completo de abrir y guardar. */
async function idaYVuelta(crudo: unknown): Promise<Record<string, unknown>> {
  disco.set(RUTA, JSON.stringify(crudo, null, 2));
  const { proyecto } = await leerCancion(RUTA);
  await guardarCancion("album", RUTA, proyecto);
  return JSON.parse(disco.get(RUTA)!);
}

beforeEach(() => disco.clear());

describe("preservacion de claves desconocidas", () => {
  it("una clave desconocida en la RAIZ sobrevive a abrir y guardar", async () => {
    const salida = await idaYVuelta({
      titulo: "Mi canción",
      secciones: [{ id: "s1", nombre: "Verso", texto: "una línea" }],
      estructura: [{ tipo: "seccion", id: "s1" }],
      prosodia: { version: 3, huella: "abc" },
      tempo: 120,
    });

    expect(salida.prosodia).toEqual({ version: 3, huella: "abc" });
    expect(salida.tempo).toBe(120);
  });

  it("una clave desconocida DENTRO de una seccion sobrevive", async () => {
    const salida = await idaYVuelta({
      titulo: "Mi canción",
      secciones: [{ id: "s1", nombre: "Verso", texto: "una línea", acordes: ["Am", "F"], color: "#abc" }],
      estructura: [],
    });

    const seccion = (salida.secciones as Record<string, unknown>[])[0];
    expect(seccion.acordes).toEqual(["Am", "F"]);
    expect(seccion.color).toBe("#abc");
  });

  it("las claves conocidas siguen intactas y no se duplican", async () => {
    const salida = await idaYVuelta({
      titulo: "Mi canción",
      secciones: [{ id: "s1", nombre: "Verso", texto: "una línea", extra: 1 }],
      estructura: [{ tipo: "seccion", id: "s1" }],
      otra: true,
    });

    expect(salida.titulo).toBe("Mi canción");
    expect(salida.estructura).toEqual([{ tipo: "seccion", id: "s1" }]);
    const seccion = (salida.secciones as Record<string, unknown>[])[0];
    expect(seccion.id).toBe("s1");
    expect(seccion.nombre).toBe("Verso");
    expect(seccion.texto).toBe("una línea");
  });

  it("'desconocido' NUNCA aparece como clave propia en el archivo", async () => {
    const salida = await idaYVuelta({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x", extra: 1 }],
      estructura: [],
      otra: 2,
    });

    expect(salida).not.toHaveProperty("desconocido");
    expect((salida.secciones as Record<string, unknown>[])[0]).not.toHaveProperty("desconocido");
  });

  it("guardar dos veces no anida ni duplica lo desconocido (estabilidad)", async () => {
    const primera = await idaYVuelta({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x", acordes: ["Am"] }],
      estructura: [],
      prosodia: { v: 1 },
    });
    // segundo viaje sobre la salida del primero
    const segunda = await idaYVuelta(primera);
    expect(segunda).toEqual(primera);
  });

  it("un archivo sin claves desconocidas no gana ninguna (salvo version)", async () => {
    const entrada = {
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [{ tipo: "seccion", id: "s1" }],
    };
    expect(await idaYVuelta(entrada)).toEqual({ version: 1, ...entrada });
  });
});

describe("campo version en la raiz", () => {
  it("un archivo sin version se guarda con version 1 (era formato 1 implicito)", async () => {
    const salida = await idaYVuelta({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [],
    });
    expect(salida.version).toBe(1);
  });

  it("version va primero: es metadato sobre como leer el resto", async () => {
    disco.set(RUTA, JSON.stringify({ titulo: "T", secciones: [], estructura: [] }));
    const { proyecto } = await leerCancion(RUTA);
    await guardarCancion("album", RUTA, proyecto);
    expect(disco.get(RUTA)!.startsWith('{\n  "version": 1,')).toBe(true);
  });

  it("una version MAS NUEVA se conserva, no se rebaja a 1", async () => {
    // Los datos del archivo se preservaron enteros (ClavesDesconocidas):
    // decir que es formato 1 seria mentir sobre el archivo.
    const salida = await idaYVuelta({
      version: 7,
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [],
      loQueSea: { a: 1 },
    });
    expect(salida.version).toBe(7);
    expect(salida.loQueSea).toEqual({ a: 1 });
  });

  it("una version basura cae a 1 y no rompe la lectura", async () => {
    disco.set(RUTA, JSON.stringify({ version: "dos", titulo: "T", secciones: [], estructura: [] }));
    const { proyecto } = await leerCancion(RUTA);
    expect(proyecto.version).toBe(1);
  });

  it("no se duplica al guardar dos veces", async () => {
    const primera = await idaYVuelta({ titulo: "T", secciones: [], estructura: [] });
    expect(await idaYVuelta(primera)).toEqual(primera);
  });
});

describe("ids malformados: preservar la referencia antes que regenerar", () => {
  it("un id numerico se convierte a string y la estructura SIGUE resolviendo", async () => {
    disco.set(
      RUTA,
      JSON.stringify({
        titulo: "T",
        secciones: [{ id: 7, nombre: "Verso", texto: "x" }],
        estructura: [{ tipo: "seccion", id: 7 }],
      })
    );
    const { proyecto, avisos } = await leerCancion(RUTA);

    expect(proyecto.secciones[0].id).toBe("7");
    // lo que importa: la linea de estructura NO desaparecio
    expect(proyecto.estructura).toEqual([{ tipo: "seccion", id: "7" }]);
    expect(avisos).toEqual([]);
  });

  it("un id ausente se regenera, pero AVISANDO", async () => {
    disco.set(
      RUTA,
      JSON.stringify({
        titulo: "T",
        secciones: [{ nombre: "Verso", texto: "x" }],
        estructura: [],
      })
    );
    const { proyecto, avisos } = await leerCancion(RUTA);

    expect(proyecto.secciones[0].id).toMatch(/[0-9a-f-]{36}/);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("Verso");
  });

  it("un id vacio se regenera: dos secciones con '' serian indistinguibles", async () => {
    disco.set(
      RUTA,
      JSON.stringify({
        titulo: "T",
        secciones: [
          { id: "", nombre: "A", texto: "" },
          { id: "   ", nombre: "B", texto: "" },
        ],
        estructura: [],
      })
    );
    const { proyecto, avisos } = await leerCancion(RUTA);

    expect(proyecto.secciones[0].id).not.toBe(proyecto.secciones[1].id);
    expect(avisos).toHaveLength(2);
  });

  it("un id inutilizable (objeto) se regenera y avisa", async () => {
    disco.set(
      RUTA,
      JSON.stringify({ titulo: "T", secciones: [{ id: { raro: 1 }, nombre: "Verso", texto: "" }], estructura: [] })
    );
    const { avisos } = await leerCancion(RUTA);
    expect(avisos).toHaveLength(1);
  });

  it("un archivo sano no genera ningun aviso", async () => {
    disco.set(
      RUTA,
      JSON.stringify({ titulo: "T", secciones: [{ id: "s1", nombre: "V", texto: "x" }], estructura: [] })
    );
    const { avisos } = await leerCancion(RUTA);
    expect(avisos).toEqual([]);
  });
});

describe("camino del autoguardado: lo desconocido sobrevive a editar", () => {
  // El autosave no llama a guardarCancion con lo que salio de leerCancion:
  // le pasa estado.proyecto, ya pasado por las mutaciones de estadoApp
  // (autosave.ts:41). Si alguna de esas mutaciones reconstruyera los
  // objetos con literales en vez de spread, lo preservado se perderia ahi
  // -- despues de abrir bien el archivo. Por eso se ejercita el estado real.
  it("editar el texto de una seccion (Ctrl+S / autosave) no pierde las claves desconocidas", async () => {
    const { estadoApp } = await import("../estado/estadoApp");

    disco.set(
      RUTA,
      JSON.stringify({
        titulo: "T",
        secciones: [{ id: "s1", nombre: "Verso", texto: "original", acordes: ["Am"] }],
        estructura: [{ tipo: "seccion", id: "s1" }],
        prosodia: { v: 1 },
      })
    );
    const { proyecto } = await leerCancion(RUTA);

    estadoApp.cargarAlbum("album", "Album", ["cancion"], RUTA, "cancion", proyecto);
    estadoApp.actualizarTextoSeccion("s1", "editado por el usuario");
    estadoApp.renombrarSeccion("s1", "Verso 1");

    await guardarCancion("album", RUTA, estadoApp.obtener().proyecto);
    const salida = JSON.parse(disco.get(RUTA)!) as Record<string, unknown>;
    const seccion = (salida.secciones as Record<string, unknown>[])[0];

    expect(seccion.texto).toBe("editado por el usuario");
    expect(seccion.nombre).toBe("Verso 1");
    expect(seccion.acordes).toEqual(["Am"]); // lo desconocido de la seccion
    expect(salida.prosodia).toEqual({ v: 1 }); // lo desconocido de la raiz
  });
});

describe("escritor pretty-compact", () => {
  /** Lo que quedo escrito en disco tras guardar `proyecto`. */
  async function escrito(crudo: unknown): Promise<string> {
    disco.set(RUTA, JSON.stringify(crudo));
    const { proyecto } = await leerCancion(RUTA);
    await guardarCancion("album", RUTA, proyecto);
    return disco.get(RUTA)!;
  }

  // Los .verso ya NO son byte a byte identicos a JSON.stringify(_, null, 2):
  // las entradas de estructura[] se colapsan. Se fija la salida exacta.
  it("una entrada de estructura[] ocupa una sola linea", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "linea uno\nlinea dos" }],
      estructura: [{ tipo: "seccion", id: "s1" }],
    });
    expect(salida).toBe(
      `{
  "version": 1,
  "titulo": "T",
  "secciones": [
    {
      "id": "s1",
      "nombre": "V",
      "texto": "linea uno\\nlinea dos"
    }
  ],
  "estructura": [
    { "tipo": "seccion", "id": "s1" }
  ]
}`
    );
  });

  it("un proyecto vacio sale con la indentacion de siempre, mas version", async () => {
    const p = { titulo: "Sin secciones", secciones: [], estructura: [] };
    expect(await escrito(p)).toBe(JSON.stringify({ version: 1, ...p }, null, 2));
  });

  it("comillas, barras y tabs se escapan igual que JSON.stringify", async () => {
    const salida = await escrito({
      titulo: 'Con "comillas" y \\ barra',
      secciones: [],
      estructura: [{ tipo: "texto", texto: "con\ttab" }],
    });
    expect(salida).toContain('"titulo": "Con \\"comillas\\" y \\\\ barra"');
    expect(salida).toContain('{ "tipo": "texto", "texto": "con\\ttab" }');
    expect(JSON.parse(salida).titulo).toBe('Con "comillas" y \\ barra');
  });

  it("un objeto con TODOS sus valores escalares se colapsa", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [],
      estructura: [],
      meta: { version: 1, huella: "abc", activo: true, nada: null },
    });
    expect(salida).toContain('"meta": { "version": 1, "huella": "abc", "activo": true, "nada": null }');
  });

  it("un objeto con un ARREGLO adentro se expande (el verso debe quedar legible)", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [],
      estructura: [],
      verso: { silabas: [[0, 2], [3, 6]], tonica: 4 },
    });
    // el objeto se expande, pero el arreglo de pares sigue colapsado
    expect(salida).toContain('"verso": {\n');
    expect(salida).toContain('"silabas": [[0,2],[3,6]]');
  });

  it("un objeto con una cadena MULTILINEA se expande: la letra no se aplana", async () => {
    // Sin esta regla, {id, nombre, texto} son tres escalares y la seccion
    // entera colapsaria en una linea de ~185 columnas, con los versos
    // escondidos detras de "\n" -- y solo cuando la letra fuese corta.
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "Verso", texto: "primero\nsegundo" }],
      estructura: [],
    });
    expect(salida).toContain('"secciones": [\n    {\n      "id": "s1"');
    expect(salida).not.toContain('{ "id": "s1"');
  });

  it("una seccion de una sola linea SI se colapsa (no hay nada que aplanar)", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "una línea sola" }],
      estructura: [],
    });
    expect(salida).toContain('{ "id": "s1", "nombre": "V", "texto": "una línea sola" }');
  });

  it("si el objeto colapsado se pasa del umbral, se expande", async () => {
    // Entradas de tipo "texto": sobreviven a la migracion sin depender de
    // que exista una seccion con ese id.
    const corto = { tipo: "texto", texto: "x".repeat(100) };
    const largo = { tipo: "texto", texto: "x".repeat(250) };
    expect(await escrito({ titulo: "T", secciones: [], estructura: [corto] })).toContain('{ "tipo": "texto", "texto": "xxx');
    expect(await escrito({ titulo: "T", secciones: [], estructura: [largo] })).toContain('{\n      "tipo": "texto"');
  });

  it("un arreglo de numeros se colapsa a una linea", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x", conteos: [11, 11, 12, 7] }],
      estructura: [],
    });
    expect(salida).toContain('"conteos": [11,11,12,7]');
  });

  it("un arreglo de pares [inicio, fin) se colapsa a una linea", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [],
      prosodia: { silabas: [[0, 2], [3, 6], [6, 9]] },
    });
    expect(salida).toContain('"silabas": [[0,2],[3,6],[6,9]]');
  });

  it("NO colapsa arreglos que no son de numeros", async () => {
    const salida = await escrito({
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [],
      mezcla: [1, "a"],
      objetos: [{ a: 1 }],
      textos: ["a", "b"],
    });
    expect(salida).toContain('"mezcla": [\n');
    expect(salida).toContain('"objetos": [\n');
    expect(salida).toContain('"textos": [\n');
  });

  it("si la linea colapsada se pasa del umbral, se expande", async () => {
    const cortos = Array.from({ length: 20 }, (_, i) => [i * 4, i * 4 + 3]);
    const largos = Array.from({ length: 60 }, (_, i) => [i * 4, i * 4 + 3]);
    const base = { titulo: "T", secciones: [{ id: "s1", nombre: "V", texto: "x" }], estructura: [] };

    expect(await escrito({ ...base, p: { silabas: cortos } })).toContain('"silabas": [[0,3],');
    expect(await escrito({ ...base, p: { silabas: largos } })).toContain('"silabas": [\n');
  });

  it("round-trip: parsear lo escrito devuelve la misma estructura (.verso reales y casos generados)", async () => {
    const casos: unknown[] = [
      { titulo: "T", secciones: [{ id: "s1", nombre: "V", texto: "x" }], estructura: [{ tipo: "seccion", id: "s1" }] },
      { titulo: "T", secciones: [], estructura: [], nums: [1, 2, 3], pares: [[0, 1], [2, 3]] },
      { titulo: "T", secciones: [], estructura: [], vacios: { arr: [], obj: {} } },
      { titulo: "T", secciones: [], estructura: [], nulo: null, bools: [true, false] },
      { titulo: "T", secciones: [], estructura: [], negativos: [[-1, 0], [2, -3]], flotantes: [[0.5, 1.25]] },
      { titulo: "ñ á ’ — 😀", secciones: [], estructura: [], texto: 'con "comillas" y \\ barra' },
      { titulo: "T", secciones: [], estructura: [], anidado: { a: { b: { c: [[1, 2]] } } } },
      { titulo: "T", secciones: [], estructura: [], arrDeArr: [[[1, 2]], [[3, 4]]] },
    ];
    for (const caso of casos) {
      disco.set(RUTA, JSON.stringify(caso));
      const { proyecto } = await leerCancion(RUTA);
      await guardarCancion("album", RUTA, proyecto);
      const releido = JSON.parse(disco.get(RUTA)!);
      // lo escrito debe volver a parsear identico a lo que se guardo
      expect(releido).toEqual(JSON.parse(JSON.stringify(aObjetoEsperado(caso))));
    }
  });

  /** El objeto que aObjetoDeArchivo produce para `crudo`: claves conocidas
   * en orden canonico (version primero) y lo desconocido al final. */
  function aObjetoEsperado(crudo: unknown): unknown {
    const c = crudo as Record<string, unknown>;
    const { version, titulo, secciones, estructura, ...resto } = c;
    return { version: version ?? 1, titulo, secciones, estructura, ...resto };
  }
});

describe("el formato viejo sigue migrando sin dejar basura", () => {
  it("'bloques' y 'ordenBanco' se consumen, no se guardan como desconocidas", async () => {
    const salida = await idaYVuelta({
      titulo: "T",
      bloques: [{ id: "b1", nombre: "Verso", texto: "x" }],
      ordenBanco: ["b1"],
      estructura: ["b1"],
    });

    expect(salida).not.toHaveProperty("bloques");
    expect(salida).not.toHaveProperty("ordenBanco");
    expect((salida.secciones as Record<string, unknown>[])[0].id).toBe("b1");
    expect(salida.estructura).toEqual([{ tipo: "seccion", id: "b1" }]);
  });
});

describe("canción bloqueada", () => {
  const base = {
    titulo: "Mi canción",
    secciones: [{ id: "s1", nombre: "Verso", texto: "una línea" }],
    estructura: [{ tipo: "seccion", id: "s1" }],
  };

  it("el candado sobrevive a abrir y guardar", async () => {
    disco.set(RUTA, JSON.stringify({ ...base, bloqueada: true }));
    const { proyecto } = await leerCancion(RUTA);
    expect(proyecto.bloqueada).toBe(true);
    expect(proyecto.desconocido).toBeUndefined();
    expect((await idaYVuelta({ ...base, bloqueada: true })).bloqueada).toBe(true);
  });

  it("una canción desbloqueada no escribe la clave", async () => {
    expect("bloqueada" in (await idaYVuelta(base))).toBe(false);
    expect("bloqueada" in (await idaYVuelta({ ...base, bloqueada: false }))).toBe(false);
  });
});
