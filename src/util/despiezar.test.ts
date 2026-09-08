import { describe, expect, it } from "vitest";
import { detectarConflictosInternos, extraerNombreEncabezado, partirPorEncabezados, resolverMenciones, resumirDespiece } from "./despiezar";

describe("partirPorEncabezados", () => {
  it("recorta la linea en blanco separadora antes del siguiente encabezado", () => {
    const menciones = partirPorEncabezados("# Estribillo\nLetra del estribillo\n\n# Estribillo\nLetra del estribillo");
    expect(menciones).toHaveLength(2);
    expect(menciones[0].texto).toBe("Letra del estribillo");
    expect(menciones[1].texto).toBe("Letra del estribillo");
  });

  it("un encabezado repetido con texto identico (separado por linea en blanco) no es un conflicto interno", () => {
    const menciones = partirPorEncabezados("# Estribillo\nLetra del estribillo\n\n# Estribillo\nLetra del estribillo");
    expect(detectarConflictosInternos(menciones)).toHaveLength(0);
  });

  it("dedupe: el repetido idéntico suma una aparicion en la estructura, no una seccion nueva", () => {
    const menciones = partirPorEncabezados("# Estribillo\nLetra del estribillo\n\n# Estribillo\nLetra del estribillo");
    const { secciones, ordenEstructura } = resolverMenciones(menciones, new Map());
    expect(secciones).toHaveLength(1);
    expect(secciones[0].nombre).toBe("Estribillo");
    expect(ordenEstructura).toEqual(["Estribillo", "Estribillo"]);
  });

  it("conserva multiples lineas en blanco internas dentro de una misma seccion (no las recorta a la mitad)", () => {
    const menciones = partirPorEncabezados("# Verso\nLinea 1\n\nLinea 2");
    expect(menciones[0].texto).toBe("Linea 1\n\nLinea 2");
  });
});

describe("extraerNombreEncabezado: formato numeral (# Nombre)", () => {
  it("reconoce el formato original, sin cambios", () => {
    expect(extraerNombreEncabezado("# Verso")).toBe("Verso");
    expect(extraerNombreEncabezado("  #  Coro 2  ")).toBe("Coro 2");
  });

  it("un '#' solo (sin nombre) no es encabezado", () => {
    expect(extraerNombreEncabezado("#")).toBeNull();
    expect(extraerNombreEncabezado("   #   ")).toBeNull();
  });
});

describe("extraerNombreEncabezado: formato corchete ([Nombre], Suno/Genius)", () => {
  it("reconoce el corchete cuando es la linea entera", () => {
    expect(extraerNombreEncabezado("[Chorus 2]")).toBe("Chorus 2");
    expect(extraerNombreEncabezado("[Verso]")).toBe("Verso");
  });

  it("recorta espacios dentro del corchete", () => {
    expect(extraerNombreEncabezado("[ Coro ]")).toBe("Coro");
  });

  it("permite espacios de indentacion alrededor del corchete", () => {
    expect(extraerNombreEncabezado("   [Puente]   ")).toBe("Puente");
  });

  it("con texto despues del cierre NO es encabezado: es una anotacion", () => {
    expect(extraerNombreEncabezado("[casual drawl] texto después")).toBeNull();
  });

  it("un corchete vacio no es encabezado", () => {
    expect(extraerNombreEncabezado("[]")).toBeNull();
    expect(extraerNombreEncabezado("[   ]")).toBeNull();
  });

  it("una anotacion en medio de una linea de letra (no al inicio) no es encabezado", () => {
    expect(extraerNombreEncabezado("Y dijo [suspirando] que se iba")).toBeNull();
  });
});

describe("extraerNombreEncabezado: formato dos puntos (Nombre:, cancionero)", () => {
  it("reconoce 'Nombre:' cuando es la linea entera", () => {
    expect(extraerNombreEncabezado("Estribillo:")).toBe("Estribillo");
    expect(extraerNombreEncabezado("Segunda estrofa:")).toBe("Segunda estrofa");
  });

  it("con texto despues de los dos puntos NO es encabezado", () => {
    expect(extraerNombreEncabezado("Recuerda: esto")).toBeNull();
  });

  it("caso borde ACEPTADO a proposito: una linea suelta 'Nombre:' sin nada despues SI califica, aunque no sea la intencion (documentado: no hay forma de distinguirlo de un encabezado real sin mas contexto)", () => {
    expect(extraerNombreEncabezado("Recuerda:")).toBe("Recuerda");
  });

  it("mas de 30 caracteres antes de los dos puntos: no es encabezado (conservador)", () => {
    const nombreLargo = "Un nombre de seccion demasiado largo para ser real";
    expect(nombreLargo.length).toBeGreaterThan(30);
    expect(extraerNombreEncabezado(`${nombreLargo}:`)).toBeNull();
  });

  it("exactamente 30 caracteres SI califica", () => {
    const nombreLimite = "a".repeat(30);
    expect(extraerNombreEncabezado(`${nombreLimite}:`)).toBe(nombreLimite);
  });

  it("una linea sin dos puntos no es encabezado", () => {
    expect(extraerNombreEncabezado("Una linea de letra cualquiera")).toBeNull();
  });
});

describe("extraerNombreEncabezado: los tres formatos conviven en un mismo pegado", () => {
  it("partirPorEncabezados reconoce los tres formatos mezclados en el mismo texto", () => {
    const texto = ["# Intro", "Primera línea.", "", "[Verso]", "Segunda línea.", "", "Coro:", "Tercera línea."].join("\n");
    const menciones = partirPorEncabezados(texto);
    expect(menciones).toHaveLength(3);
    expect(menciones.map((m) => m.nombre)).toEqual(["Intro", "Verso", "Coro"]);
    expect(menciones.map((m) => m.texto)).toEqual(["Primera línea.", "Segunda línea.", "Tercera línea."]);
  });

  it("una repeticion con otro formato deduplica igual (el nombre es lo que importa, no el formato del encabezado)", () => {
    const texto = ["# Estribillo", "Letra.", "", "[Estribillo]", "Letra."].join("\n");
    const menciones = partirPorEncabezados(texto);
    expect(detectarConflictosInternos(menciones)).toHaveLength(0);
    const { secciones, ordenEstructura } = resolverMenciones(menciones, new Map());
    expect(secciones).toHaveLength(1);
    expect(ordenEstructura).toEqual(["Estribillo", "Estribillo"]);
  });
});

describe("resumirDespiece: la vista previa que se muestra mientras se escribe", () => {
  it("texto vacio: nada que contar", () => {
    expect(resumirDespiece("")).toEqual({ secciones: 0, apariciones: 0, lineasDescartadas: 0 });
  });

  it("una letra pegada SIN encabezados no reconoce nada (el caso que antes fallaba en silencio)", () => {
    const texto = ["Primera línea de la letra.", "Segunda línea.", "", "Tercera línea."].join("\n");
    expect(resumirDespiece(texto)).toEqual({ secciones: 0, apariciones: 0, lineasDescartadas: 3 });
  });

  it("los nombres entre comillas NO son encabezados: es el error que motivo el contador", () => {
    const texto = ['"Verso"', "Una línea.", "", '"Coro"', "Otra línea."].join("\n");
    const resumen = resumirDespiece(texto);
    expect(resumen.secciones).toBe(0);
    expect(resumen.lineasDescartadas).toBe(4);
  });

  it("cuenta secciones distintas y apariciones por separado", () => {
    const texto = ["# Verso", "a", "", "# Coro", "b", "", "# Verso", "a"].join("\n");
    expect(resumirDespiece(texto)).toEqual({ secciones: 2, apariciones: 3, lineasDescartadas: 0 });
  });

  it("el nombre de seccion no distingue mayusculas, igual que resolverMenciones", () => {
    expect(resumirDespiece("# Coro\na\n\n# CORO\na").secciones).toBe(1);
  });

  it("cuenta las lineas con texto que se van a descartar antes del primer encabezado", () => {
    const texto = ["Un titulo suelto", "Una nota del autor", "", "# Verso", "a"].join("\n");
    expect(resumirDespiece(texto)).toMatchObject({ secciones: 1, lineasDescartadas: 2 });
  });

  it("las lineas en blanco antes del primer encabezado no cuentan: no se pierde nada", () => {
    expect(resumirDespiece("\n\n   \n# Verso\na").lineasDescartadas).toBe(0);
  });

  it("despues del primer encabezado ya no se descarta nada", () => {
    const texto = ["# Verso", "a", "b", "c"].join("\n");
    expect(resumirDespiece(texto).lineasDescartadas).toBe(0);
  });

  it("reconoce los tres formatos, igual que partirPorEncabezados", () => {
    expect(resumirDespiece("# Intro\na\n[Verso]\nb\nCoro:\nc").secciones).toBe(3);
  });
});
