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

  it("un archivo sin claves desconocidas no gana ninguna", async () => {
    const entrada = {
      titulo: "T",
      secciones: [{ id: "s1", nombre: "V", texto: "x" }],
      estructura: [{ tipo: "seccion", id: "s1" }],
    };
    expect(await idaYVuelta(entrada)).toEqual(entrada);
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
