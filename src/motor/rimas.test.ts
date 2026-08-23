import { describe, expect, it } from "vitest";
import { agruparRimas, posicionTerminacion, rimasInternas, terminacionEnLinea, terminacionFonetica, ultimaPalabraDeLinea } from "./rimas";

describe("terminacionFonetica", () => {
  it("consonante: viento/siento (mismo diptongo, misma terminación)", () => {
    expect(terminacionFonetica("viento").consonante).toBe(terminacionFonetica("siento").consonante);
  });

  it("asonante: viento -> e-o (el diptongo aporta solo la vocal fuerte)", () => {
    expect(terminacionFonetica("viento").asonante).toBe("eo");
  });

  it("asonante: viento/dejos riman (e-o), pero NO consonante", () => {
    const viento = terminacionFonetica("viento");
    const dejos = terminacionFonetica("dejos");
    expect(viento.asonante).toBe(dejos.asonante);
    expect(viento.asonante).toBe("eo");
    expect(viento.consonante).not.toBe(dejos.consonante);
  });

  it("consonante con seseo: cabeza/besa (c/z -> s)", () => {
    expect(terminacionFonetica("cabeza").consonante).toBe(terminacionFonetica("besa").consonante);
  });

  it("sin seseo, cabeza/besa NO consuenan (eza vs esa)", () => {
    const opciones = { seseo: false };
    expect(terminacionFonetica("cabeza", opciones).consonante).not.toBe(terminacionFonetica("besa", opciones).consonante);
  });

  it("consonante: vaya/haya", () => {
    expect(terminacionFonetica("vaya").consonante).toBe(terminacionFonetica("haya").consonante);
  });

  it("yeísmo real: pollo (ll) / arroyo (y) consuenan solo con yeísmo activado", () => {
    expect(terminacionFonetica("pollo").consonante).toBe(terminacionFonetica("arroyo").consonante);
    const sinYeismo = { yeismo: false };
    expect(terminacionFonetica("pollo", sinYeismo).consonante).not.toBe(
      terminacionFonetica("arroyo", sinYeismo).consonante
    );
  });

  it("corazón/canción: consonante -ón, asonante ó", () => {
    const corazon = terminacionFonetica("corazón");
    const cancion = terminacionFonetica("canción");
    expect(corazon.consonante).toBe(cancion.consonante);
    expect(corazon.consonante).toBe("on");
    expect(corazon.asonante).toBe(cancion.asonante);
    expect(corazon.asonante).toBe("o");
  });

  it("consonante: caer/desaparecer (agudas en -ecer/-aer, hiato previo a la tónica sin afectar la terminación)", () => {
    expect(terminacionFonetica("caer").consonante).toBe(terminacionFonetica("desaparecer").consonante);
  });

  it("consonante: fingía/prometía (llana con hiato forzado por tilde, mezclando longitudes de palabra)", () => {
    expect(terminacionFonetica("fingía").consonante).toBe(terminacionFonetica("prometía").consonante);
    expect(terminacionFonetica("fingía").consonante).toBe("ia");
  });

  it("esdrújulas: análisis/parálisis consuenan", () => {
    expect(terminacionFonetica("análisis").consonante).toBe(terminacionFonetica("parálisis").consonante);
  });

  it("casos negativos: agudas, llanas y esdrújulas con terminación distinta no consuenan", () => {
    expect(terminacionFonetica("viento").consonante).not.toBe(terminacionFonetica("canción").consonante);
    expect(terminacionFonetica("análisis").consonante).not.toBe(terminacionFonetica("página").consonante);
    expect(terminacionFonetica("caer").asonante).not.toBe(terminacionFonetica("viento").asonante);
  });

  it("h muda se ignora en cualquier posición", () => {
    // La tónica de "prohíbe" es "hí": la "h" queda DENTRO de la
    // terminación (no es el ataque de la sílaba tónica), así que esto sí
    // ejercita la normalización -- a diferencia de dejarla fuera.
    expect(terminacionFonetica("prohíbe").consonante).not.toContain("h");
    expect(terminacionFonetica("prohíbe").consonante).toBe("ibe");
  });

  it("y final tras vocal vale como i", () => {
    expect(terminacionFonetica("hoy").consonante).toBe(terminacionFonetica("boi").consonante);
  });

  it("triptongo: 'buey' reduce a su vocal fuerte sola ('e')", () => {
    expect(terminacionFonetica("buey").asonante).toBe("e");
  });

  it("diptongo de dos vocales débiles ('ui'): la tónica es la segunda, por convención", () => {
    expect(terminacionFonetica("ruido").consonante).toBe(terminacionFonetica("cuido").consonante);
    expect(terminacionFonetica("ruido").consonante).toBe("ido");
  });

  it("qu/gu ante e,i pierden la u muda; gü con diéresis la conserva", () => {
    // El ataque de la propia sílaba tónica siempre se descarta (por eso
    // "química" no sirve para probar esto: su "qu" nunca entra a la
    // terminación). Con la "qu"/"gu" en una sílaba POSTERIOR a la
    // tónica sí quedan adentro y se normalizan.
    expect(terminacionFonetica("cheque").consonante).toBe("eke");
    expect(terminacionFonetica("distingue").consonante).toBe("inge");
    expect(terminacionFonetica("bilingüe").consonante).toBe("ingue");
  });
});

describe("ultimaPalabraDeLinea", () => {
  it("devuelve la palabra y su offset dentro de la linea cruda", () => {
    expect(ultimaPalabraDeLinea("Cuando el viento")).toEqual({ palabra: "viento", inicio: 10 });
  });

  it("ignora puntuacion final", () => {
    expect(ultimaPalabraDeLinea("se pone lento,")).toEqual({ palabra: "lento", inicio: 8 });
  });

  it("respeta espacios/indentacion inicial en el offset", () => {
    expect(ultimaPalabraDeLinea("  hola mundo")).toEqual({ palabra: "mundo", inicio: 7 });
  });

  it("null si no hay ninguna letra", () => {
    expect(ultimaPalabraDeLinea("   123, ...")).toBeNull();
    expect(ultimaPalabraDeLinea("")).toBeNull();
  });
});

describe("posicionTerminacion", () => {
  it("viento: la terminacion arranca en la 'e' (indice 2)", () => {
    expect(posicionTerminacion("viento")).toBe(2);
    expect("viento".slice(posicionTerminacion("viento"))).toBe("ento");
  });

  it("corazón: la terminacion arranca en la 'ó' tonica (indice 5)", () => {
    expect(posicionTerminacion("corazón")).toBe(5);
    expect("corazón".slice(posicionTerminacion("corazón"))).toBe("ón");
  });

  it("esdrujula 'música': arranca en la 'ú' tonica (indice 1)", () => {
    expect(posicionTerminacion("música")).toBe(1);
    expect("música".slice(posicionTerminacion("música"))).toBe("úsica");
  });
});

describe("terminacionEnLinea", () => {
  it("da el offset dentro de la LINEA completa (palabra + terminacion dentro de ella)", () => {
    const resultado = terminacionEnLinea("Cuando el viento");
    expect(resultado).not.toBeNull();
    expect(resultado?.inicio).toBe(12); // "Cuando el vi" = 12 caracteres, resto "ento"
    expect("Cuando el viento".slice(resultado?.inicio ?? -1)).toBe("ento");
    expect(resultado?.consonante).toBe(terminacionFonetica("viento").consonante);
  });

  it("null para lineas vacias o encabezados", () => {
    expect(terminacionEnLinea("")).toBeNull();
    expect(terminacionEnLinea("   ")).toBeNull();
    expect(terminacionEnLinea("# Estribillo")).toBeNull();
  });
});

describe("agruparRimas", () => {
  it("agrupa lineas que riman entre si (consonante) e ignora las que no tienen pareja", () => {
    const lineas = [
      "Cuando el viento",
      "se pone lento,",
      "yo pienso en vos", // sin pareja
      "en este momento.",
    ];
    const grupos = agruparRimas(lineas, "consonante");
    expect(grupos).toHaveLength(1);
    expect(grupos[0].lineas).toEqual([0, 1, 3]);
  });

  it("el modo asonante agrupa distinto que el consonante", () => {
    const lineas = ["el viento", "un lamento", "unos dejos"];
    const consonante = agruparRimas(lineas, "consonante");
    const asonante = agruparRimas(lineas, "asonante");
    // Consonante: solo "viento"/"lamento" (ento === ento).
    expect(consonante).toHaveLength(1);
    expect(consonante[0].lineas).toEqual([0, 1]);
    // Asonante: las tres comparten esqueleto vocalico e-o.
    expect(asonante).toHaveLength(1);
    expect(asonante[0].lineas).toEqual([0, 1, 2]);
  });

  it("ignora lineas vacias y encabezados", () => {
    const lineas = ["# Estribillo", "", "el viento", "un lamento"];
    const grupos = agruparRimas(lineas, "consonante");
    expect(grupos).toHaveLength(1);
    expect(grupos[0].lineas).toEqual([2, 3]);
  });

  it("sin ninguna pareja, no hay grupos", () => {
    const lineas = ["el sol", "la luna", "el mar"];
    expect(agruparRimas(lineas, "consonante")).toEqual([]);
  });

  it("mezcla de agudas/llanas/esdrújulas: cada terminación distinta forma su propio grupo", () => {
    const lineas = [
      "fingía", // llana con hiato, termina en "ía"
      "corazón", // aguda, termina en "ón"
      "prometía", // llana con hiato, termina en "ía" -- pareja de la primera
      "canción", // aguda, termina en "ón" -- pareja de la segunda
      "único", // esdrújula, sin pareja
    ];
    const grupos = agruparRimas(lineas, "consonante");
    expect(grupos).toHaveLength(2);
    expect(grupos.find((g) => g.terminacion === "ia")?.lineas).toEqual([0, 2]);
    expect(grupos.find((g) => g.terminacion === "on")?.lineas).toEqual([1, 3]);
  });
});

describe("rimasInternas (experimental)", () => {
  it("articulos y preposiciones atonas jamas agrupan, aunque se repitan", () => {
    // "para" se repite dos veces -- sin el filtro de atonas formaria un
    // grupo "repeticion". Con el filtro, ni siquiera entra al analisis.
    // (vengo/canto y casa/sol no comparten terminacion entre si: el unico
    // candidato a grupo en este texto era "para", y queda excluido).
    const lineas = ["vengo para casa", "canto para el sol"];
    expect(rimasInternas(lineas, { modo: "consonante" })).toEqual([]);
    expect(rimasInternas(lineas, { modo: "asonante" })).toEqual([]);
  });

  it("las contracciones 'del'/'al' (de+el, a+el) son atonas igual que sus partes", () => {
    // Hallazgo real (no anticipado): un primer intento con estas mismas
    // lineas agrupaba "del"/"del" como una repeticion -- "del" no estaba
    // en la lista de atonas extra pese a ser tan atona como "de"+"el".
    const lineas = ["Primera línea del verso.", "bajo la luz del cielo."];
    const grupos = rimasInternas(lineas, { modo: "consonante" });
    expect(grupos.every((g) => g.ocurrencias.every((o) => o.palabra.toLowerCase() !== "del"))).toBe(true);
  });

  it("'casa'/'pasa' consuenan y asuenan (sustancia real: 2 vocales, 4 letras)", () => {
    const lineas = ["la casa es grande", "el tiempo pasa"];
    const consonante = rimasInternas(lineas, { modo: "consonante" });
    expect(consonante).toHaveLength(1);
    expect(consonante[0].terminacion).toBe("asa");
    expect(consonante[0].ocurrencias.map((o) => o.palabra)).toEqual(["casa", "pasa"]);
    expect(consonante[0].repeticion).toBe(false);

    const asonante = rimasInternas(lineas, { modo: "asonante" });
    expect(asonante).toHaveLength(1);
    expect(asonante[0].terminacion).toBe("aa");
  });

  it("plurales triviales SI pasan el filtro asonante si tienen 2+ vocales desde la tonica: 'casos'/'pasos' (a-o)", () => {
    // El filtro es tonicas+sustancia minima, no "anti-plural": un plural
    // con 2 vocales desde la tonica agrupa igual que cualquier otra
    // palabra con esa misma sustancia.
    const lineas = ["conto los casos", "seguimos los pasos"];
    const asonante = rimasInternas(lineas, { modo: "asonante" });
    expect(asonante).toHaveLength(1);
    expect(asonante[0].terminacion).toBe("ao");
    expect(asonante[0].ocurrencias.map((o) => o.palabra)).toEqual(["casos", "pasos"]);
  });

  it("agudas de una sola vocal ('amor' -> asonante 'o') no agrupan en asonante, solo en consonante", () => {
    const lineas = ["siento un gran amor", "y todo mi valor"];
    // consonante: "amor"/"valor" -> terminacion "or" desde la tonica.
    const consonante = rimasInternas(lineas, { modo: "consonante" });
    expect(consonante.some((g) => g.terminacion === "or")).toBe(true);
    // asonante: "amor"->"o" (1 vocal) y "valor"->"o" (1 vocal) -- ambas
    // quedan bajo el umbral (minVocales=2 por defecto), no forman grupo.
    const asonante = rimasInternas(lineas, { modo: "asonante" });
    expect(asonante.find((g) => g.terminacion === "o")).toBeUndefined();
  });

  it("minVocales configurable: bajarlo a 1 deja entrar a las agudas de una vocal en asonante", () => {
    const lineas = ["siento un gran amor", "y todo mi valor"];
    const asonante = rimasInternas(lineas, { modo: "asonante", minVocales: 1 });
    expect(asonante.find((g) => g.terminacion === "o")?.ocurrencias.map((o) => o.palabra)).toEqual(["amor", "valor"]);
  });

  it("longitud minima de palabra (3 letras por defecto): palabras mas cortas quedan afuera", () => {
    // "ir" e "ver" tienen distinta longitud (2 y 3): "ir" queda afuera,
    // "ver" participa si tiene pareja.
    const lineas = ["quiero ir", "prefiero ver", "y volver a ver"];
    const grupos = rimasInternas(lineas, { modo: "consonante" });
    expect(grupos.every((g) => g.ocurrencias.every((o) => o.palabra.length >= 3))).toBe(true);
  });

  it("minLetras configurable", () => {
    const lineas = ["el sol y el gol"];
    // "sol"/"gol" (3 letras) consuenan en "ol" -- subiendo minLetras a 4
    // las saca del analisis.
    expect(rimasInternas(lineas, { modo: "consonante" }).some((g) => g.terminacion === "ol")).toBe(true);
    expect(rimasInternas(lineas, { modo: "consonante", minLetras: 4 }).some((g) => g.terminacion === "ol")).toBe(false);
  });

  it("repeticion de la misma palabra SI forma grupo, marcado como repeticion", () => {
    const lineas = ["la casa, la casa", "siempre la misma casa"];
    const grupos = rimasInternas(lineas, { modo: "consonante" });
    const grupoCasa = grupos.find((g) => g.ocurrencias[0].palabra.toLowerCase() === "casa");
    expect(grupoCasa).toBeDefined();
    expect(grupoCasa?.ocurrencias).toHaveLength(3);
    expect(grupoCasa?.repeticion).toBe(true);
  });

  it("grupo mixto (palabras distintas) no se marca como repeticion", () => {
    const lineas = ["la casa es grande", "el tiempo pasa"];
    const grupo = rimasInternas(lineas, { modo: "consonante" })[0];
    expect(grupo.repeticion).toBe(false);
  });

  it("requiere 2+ ocurrencias: una palabra sin pareja no forma grupo", () => {
    const lineas = ["una palabra unica aqui"];
    expect(rimasInternas(lineas, { modo: "consonante" })).toEqual([]);
  });

  it("ignora lineas vacias y encabezados, igual que agruparRimas", () => {
    const lineas = ["# Estribillo", "", "la casa es grande", "el tiempo pasa"];
    const grupos = rimasInternas(lineas, { modo: "consonante" });
    expect(grupos).toHaveLength(1);
    expect(grupos[0].ocurrencias.map((o) => o.linea)).toEqual([2, 3]);
  });

  it("gerundios en -ando: se documenta el resultado real (no se asume de antemano)", () => {
    // Los tres comparten terminacion consonante "ando" (misma raiz vocal
    // + "ndo"): consuenan entre si, como era de esperar.
    const lineas = ["voy cantando bajito", "sigo bailando despacio", "sin parar de llorando"];
    const consonante = rimasInternas(lineas, { modo: "consonante" });
    const grupoAndo = consonante.find((g) => g.terminacion === "ando");
    expect(grupoAndo?.ocurrencias.map((o) => o.palabra)).toEqual(["cantando", "bailando", "llorando"]);

    // En asonante, el esqueleto vocalico de "-ando" es "a-o" sin importar
    // la consonante que precede a la "a" tonica: los tres gerundios
    // asuenan entre si tambien (esperado -- asonante siempre es igual o
    // mas permisivo que consonante, nunca mas estricto).
    //
    // HALLAZGO real (no anticipado, encontrado al correr este test):
    // "despacio" -- adverbio, NADA que ver morfologicamente con un
    // gerundio -- tambien cae en el mismo grupo asonante "ao": su tonica
    // es "pa" (llana, "des-PA-cio") y "cio" reduce a su vocal fuerte "o"
    // (diptongo debil+fuerte). Mismo esqueleto vocalico "a-o" por
    // coincidencia, sin ninguna relacion morfologica real con los
    // gerundios. Este es exactamente el tipo de ruido que el modo
    // asonante deja pasar (comparte SOLO el timbre vocalico, no la
    // consonante) -- documentado aca en vez de "corregido", porque no es
    // un bug: es como funciona la asonancia real en espanol.
    const asonante = rimasInternas(lineas, { modo: "asonante" });
    const grupoAndoAsonante = asonante.find((g) => g.terminacion === "ao");
    expect(grupoAndoAsonante?.ocurrencias.map((o) => o.palabra)).toEqual(["cantando", "bailando", "despacio", "llorando"]);
  });

  it("rima interna real DENTRO de la misma linea (no solo entre lineas distintas)", () => {
    const lineas = ["el sol y el gol, los dos brillan igual"];
    const grupo = rimasInternas(lineas, { modo: "consonante" }).find((g) => g.terminacion === "ol");
    expect(grupo?.ocurrencias).toHaveLength(2);
    expect(grupo?.ocurrencias.every((o) => o.linea === 0)).toBe(true);
  });
});
