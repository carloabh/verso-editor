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
 * Combinacion de tres vias de un .verso, para la version web: la misma
 * cancion cambio en este dispositivo (`local`) y en otro (`remoto`) desde
 * la ultima version que este dispositivo vio del servidor (`base`).
 *
 * Reglas, en orden:
 * - Lo que cambio de un solo lado, se toma de ese lado.
 * - Se compara seccion por seccion (por id); el titulo, la estructura y
 *   cualquier otra clave de la raiz se comparan cada una entera.
 * - Si la misma pieza cambio distinto en los dos lados, gana este
 *   dispositivo y se informa `conflicto`: quien llama guarda la version
 *   remota como copia, para que no se pierda nada.
 * - Borrar contra editar: gana editar (la cancion vuelve). Borrar es lo
 *   unico que no tiene vuelta atras, asi que nunca se decide en silencio.
 *
 * `null` es "el archivo no existe" (borrado, o nunca estuvo en ese lado).
 * Trabaja sobre el JSON del archivo tal cual, sin migrarlo: asi las
 * claves desconocidas viajan intactas.
 */
import { serializarVerso } from "./archivos";

export interface ResultadoCombinacion {
  contenido: string | null;
  /** Una misma pieza cambio distinto en los dos lados: se conservo la
   * local y la remota hay que guardarla aparte. */
  conflicto: boolean;
}

type Objeto = Record<string, unknown>;

const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Tres vias para un valor cualquiera. `undefined` = ausente. */
function tresVias(base: unknown, local: unknown, remoto: unknown): { valor: unknown; conflicto: boolean } {
  if (igual(local, remoto)) return { valor: local, conflicto: false };
  if (igual(local, base)) return { valor: remoto, conflicto: false };
  if (igual(remoto, base)) return { valor: local, conflicto: false };
  // Ausente de un lado y cambiado del otro: gana el que tiene contenido.
  if (local === undefined) return { valor: remoto, conflicto: false };
  if (remoto === undefined) return { valor: local, conflicto: false };
  return { valor: local, conflicto: true };
}

function parsear(texto: string | null): Objeto | null | "invalido" {
  if (texto === null) return null;
  try {
    const valor: unknown = JSON.parse(texto);
    return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Objeto) : "invalido";
  } catch {
    return "invalido";
  }
}

function seccionesPorId(proyecto: Objeto | null): Map<string, Objeto> {
  const mapa = new Map<string, Objeto>();
  const secciones = proyecto?.secciones;
  if (!Array.isArray(secciones)) return mapa;
  for (const s of secciones) {
    if (s && typeof s === "object" && (typeof (s as Objeto).id === "string" || typeof (s as Objeto).id === "number")) {
      mapa.set(String((s as Objeto).id), s as Objeto);
    }
  }
  return mapa;
}

function combinarProyectos(base: Objeto | null, local: Objeto, remoto: Objeto): { proyecto: Objeto; conflicto: boolean } {
  let conflicto = false;
  const resultado: Objeto = {};

  // Claves de la raiz: primero las locales (para conservar el orden del
  // archivo), despues las que solo trae el remoto.
  const claves = [...Object.keys(local), ...Object.keys(remoto).filter((k) => !(k in local))];
  for (const clave of claves) {
    if (clave === "secciones") {
      resultado.secciones = undefined; // reserva el lugar; se llena abajo
      continue;
    }
    const r = tresVias(base?.[clave], local[clave], remoto[clave]);
    conflicto ||= r.conflicto;
    if (r.valor !== undefined) resultado[clave] = r.valor;
  }

  const secBase = seccionesPorId(base);
  const secLocal = seccionesPorId(local);
  const secRemoto = seccionesPorId(remoto);
  const ids = [...secLocal.keys(), ...[...secRemoto.keys()].filter((id) => !secLocal.has(id))];
  const secciones: Objeto[] = [];
  for (const id of ids) {
    const r = tresVias(secBase.get(id), secLocal.get(id), secRemoto.get(id));
    conflicto ||= r.conflicto;
    if (r.valor !== undefined) secciones.push(r.valor as Objeto);
  }
  if ("secciones" in resultado || secciones.length > 0) resultado.secciones = secciones;

  return { proyecto: resultado, conflicto };
}

export function combinarVerso(base: string | null, local: string | null, remoto: string | null): ResultadoCombinacion {
  if (local === remoto) return { contenido: local, conflicto: false };
  if (local === base) return { contenido: remoto, conflicto: false };
  if (remoto === base) return { contenido: local, conflicto: false };
  // Borrar contra editar: gana editar.
  if (local === null) return { contenido: remoto, conflicto: false };
  if (remoto === null) return { contenido: local, conflicto: false };

  const pBase = parsear(base);
  const pLocal = parsear(local);
  const pRemoto = parsear(remoto);
  // Algo que no se puede leer no se puede combinar pieza por pieza: se
  // conserva el local entero y el remoto queda como copia.
  if (pLocal === "invalido" || pRemoto === "invalido" || pLocal === null || pRemoto === null) {
    return { contenido: local, conflicto: true };
  }

  const { proyecto, conflicto } = combinarProyectos(pBase === "invalido" ? null : pBase, pLocal, pRemoto);
  return { contenido: serializarVerso(proyecto), conflicto };
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

/** Nombre de la copia de la version de otro dispositivo, en la misma
 * carpeta: "Canción (otro dispositivo 2026-12-06 11.45.03).verso". Lleva
 * los segundos para que dos choques seguidos no se pisen entre si. */
export function rutaCopiaDeConflicto(ruta: string, ahora = new Date()): { ruta: string; titulo: string } {
  const corte = ruta.lastIndexOf("/");
  const carpeta = ruta.slice(0, corte);
  const nombre = ruta.slice(corte + 1).replace(/\.verso$/i, "");
  const fecha = `${ahora.getFullYear()}-${dosDigitos(ahora.getMonth() + 1)}-${dosDigitos(ahora.getDate())}`;
  const hora = `${dosDigitos(ahora.getHours())}.${dosDigitos(ahora.getMinutes())}.${dosDigitos(ahora.getSeconds())}`;
  const titulo = `${nombre} (otro dispositivo ${fecha} ${hora})`;
  return { ruta: `${carpeta}/${titulo}.verso`, titulo };
}

/** Politica de choque de la version web (ver plataforma/web/sincronizacion):
 * combina, y si quedo un conflicto guarda la version remota como copia con
 * su propio titulo (el titulo y el nombre de archivo van siempre juntos). */
export function resolverConflictoVerso(
  ruta: string,
  base: string | null,
  local: string | null,
  remoto: string | null
): { contenido: string | null; copia?: { ruta: string; contenido: string } } {
  const { contenido, conflicto } = combinarVerso(base, local, remoto);
  if (!conflicto || remoto === null) return { contenido };

  const copia = rutaCopiaDeConflicto(ruta);
  let texto = remoto;
  try {
    texto = serializarVerso({ ...(JSON.parse(remoto) as Record<string, unknown>), titulo: copia.titulo });
  } catch {
    // Ilegible: se guarda tal cual, que es justamente lo que hay que salvar.
  }
  return { contenido, copia: { ruta: copia.ruta, contenido: texto } };
}
