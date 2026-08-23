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
 * Probador interactivo por consola del motor de silabeo/metrica/rimas.
 * Uso: npm run probar
 */
import { createInterface } from "node:readline";
import { agruparRimas, terminacionEnLinea } from "./motor/rimas";
import { analizarVerso, dividirEnSilabas } from "./motor/silabeo";

function limpiarPalabra(token: string): string {
  return token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
}

function formatearAjuste(valor: number): string {
  return valor > 0 ? `+${valor}` : `${valor}`;
}

function estadoSinalefa(s: { opcional: boolean; aplicada: boolean }): string {
  if (s.aplicada) return "aplicada";
  if (s.opcional) return "opcional, no aplicada";
  return "no aplicada (silaba ya fusionada)";
}

function mostrarAnalisis(linea: string): void {
  const analisis = analizarVerso(linea);
  const { desglose } = analisis;

  console.log(`\nSilabas metricas: ${analisis.silabasTotales}`);
  console.log(
    `Desglose: ${desglose.sumaSilabasPorPalabra} silabas gramaticales, ` +
      `${desglose.sinalefasAplicadas} sinalefa(s) aplicada(s), ` +
      `ajuste acento final ${formatearAjuste(desglose.ajusteAcentoFinal)} (${analisis.acentuacionFinal}) ` +
      `=> total ${desglose.total}`
  );

  if (analisis.sinalefas.length === 0) {
    console.log("Sinalefas detectadas: ninguna");
  } else {
    console.log("Sinalefas detectadas:");
    for (const s of analisis.sinalefas) {
      console.log(`  - ${s.palabraAnterior}~${s.palabraSiguiente} [${estadoSinalefa(s)}]`);
    }
  }

  console.log("Division silabica:");
  const palabras = linea
    .split(/\s+/)
    .map(limpiarPalabra)
    .filter((p) => p.length > 0);
  for (const palabra of palabras) {
    console.log(`  ${palabra}: ${dividirEnSilabas(palabra).join("-")}`);
  }
  console.log("");
}

function mostrarGruposDeModo(lineas: readonly string[], modo: "consonante" | "asonante"): void {
  console.log(`\n=== Grupos -- modo ${modo} ===`);
  const grupos = agruparRimas(lineas, modo);
  if (grupos.length === 0) {
    console.log("  Ningun grupo (ninguna linea tiene pareja en este modo).");
    return;
  }
  grupos.forEach((grupo, i) => {
    console.log(`  Grupo ${i + 1} -- terminacion "${grupo.terminacion}":`);
    for (const indice of grupo.lineas) {
      console.log(`    [${indice}] ${lineas[indice].trim()}`);
    }
  });
}

/** Modo rimas: recibe todas las lineas pegadas/tipeadas hasta "fin" y
 * muestra la terminacion fonetica (asonante + consonante) de cada una,
 * mas los grupos que forman en ambos modos. */
function mostrarRimas(lineas: readonly string[]): void {
  if (lineas.length === 0) {
    console.log("\n(no se recibio ninguna linea)\n");
    return;
  }

  console.log(`\n${lineas.length} linea(s) recibida(s).\n`);
  console.log("Terminacion fonetica por linea (de la ultima palabra de cada una):");
  lineas.forEach((linea, indice) => {
    const limpia = linea.trim();
    if (limpia.length === 0) {
      console.log(`  [${indice}] (linea vacia, ignorada)`);
      return;
    }
    if (limpia.startsWith("#")) {
      console.log(`  [${indice}] (encabezado, ignorado) ${limpia}`);
      return;
    }
    const resultado = terminacionEnLinea(linea);
    if (!resultado) {
      console.log(`  [${indice}] (sin palabras) ${limpia}`);
      return;
    }
    const { asonante, consonante } = resultado;
    console.log(`  [${indice}] "${limpia}": asonante="${asonante}"  consonante="${consonante}"`);
  });

  mostrarGruposDeModo(lineas, "consonante");
  mostrarGruposDeModo(lineas, "asonante");
  console.log("");
}

const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "verso> " });

console.log("Verso Editor - probador de metrica y rimas (motor/silabeo, motor/rimas)");
console.log('Escribe un verso y presiona Enter para analizarlo (silabas, sinalefas, acento).');
console.log('Escribe "rimas" para pegar varias lineas y ver los grupos de rima (terminas con "fin").');
console.log('Escribe "salir" para terminar.\n');

let modoRimas = false;
let bufferRimas: string[] = [];

rl.prompt();

rl.on("line", (entrada) => {
  const texto = entrada.trim();

  if (modoRimas) {
    if (texto.toLowerCase() === "fin") {
      modoRimas = false;
      mostrarRimas(bufferRimas);
      bufferRimas = [];
      rl.setPrompt("verso> ");
      rl.prompt();
      return;
    }
    bufferRimas.push(entrada);
    rl.prompt();
    return;
  }

  if (texto.toLowerCase() === "salir") {
    rl.close();
    return;
  }

  if (texto.toLowerCase() === "rimas") {
    modoRimas = true;
    bufferRimas = [];
    console.log('\nModo rimas: pega o escribi tus lineas, una por linea. Termina con "fin" en una linea aparte.\n');
    rl.setPrompt("rimas> ");
    rl.prompt();
    return;
  }

  if (texto.length > 0) {
    mostrarAnalisis(texto);
  }

  rl.prompt();
});

rl.on("close", () => {
  console.log("Hasta luego.");
  process.exit(0);
});
