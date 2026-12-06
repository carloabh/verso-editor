import { describe, expect, it } from "vitest";
import { combinarVerso } from "./combinarVerso";

function verso(titulo: string, secciones: Array<[string, string, string]>, estructura: string[] = secciones.map((s) => s[0])): string {
  return JSON.stringify({
    version: 1,
    titulo,
    secciones: secciones.map(([id, nombre, texto]) => ({ id, nombre, texto })),
    estructura: estructura.map((id) => ({ tipo: "seccion", id })),
  });
}

const leer = (texto: string | null) => JSON.parse(texto ?? "null");
const textoDe = (texto: string | null, id: string) =>
  (leer(texto).secciones as Array<{ id: string; texto: string }>).find((s) => s.id === id)?.texto;

const BASE = verso("Canción", [
  ["a", "Verso", "uno"],
  ["b", "Coro", "dos"],
]);

describe("combinarVerso", () => {
  it("si solo cambió un lado, toma ese lado tal cual", () => {
    const local = verso("Canción", [["a", "Verso", "uno cambiado"], ["b", "Coro", "dos"]]);
    expect(combinarVerso(BASE, local, BASE)).toEqual({ contenido: local, conflicto: false });
    expect(combinarVerso(BASE, BASE, local)).toEqual({ contenido: local, conflicto: false });
  });

  it("combina cambios en secciones distintas sin conflicto", () => {
    const local = verso("Canción", [["a", "Verso", "uno local"], ["b", "Coro", "dos"]]);
    const remoto = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos remoto"]]);
    const r = combinarVerso(BASE, local, remoto);
    expect(r.conflicto).toBe(false);
    expect(textoDe(r.contenido, "a")).toBe("uno local");
    expect(textoDe(r.contenido, "b")).toBe("dos remoto");
  });

  it("la misma sección cambiada en los dos lados: gana la local y avisa conflicto", () => {
    const local = verso("Canción", [["a", "Verso", "local"], ["b", "Coro", "dos"]]);
    const remoto = verso("Canción", [["a", "Verso", "remoto"], ["b", "Coro", "dos"]]);
    const r = combinarVerso(BASE, local, remoto);
    expect(r.conflicto).toBe(true);
    expect(textoDe(r.contenido, "a")).toBe("local");
  });

  it("conserva una sección nueva de cada lado", () => {
    const local = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos"], ["c", "Puente", "local"]], ["a", "b"]);
    const remoto = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos"], ["d", "Outro", "remoto"]], ["a", "b"]);
    const r = combinarVerso(BASE, local, remoto);
    expect(r.conflicto).toBe(false);
    expect(leer(r.contenido).secciones.map((s: { id: string }) => s.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("la estructura cambiada en los dos lados es conflicto: queda la local", () => {
    const local = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos"]], ["a", "b", "b"]);
    const remoto = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos"]], ["b", "a"]);
    const r = combinarVerso(BASE, local, remoto);
    expect(r.conflicto).toBe(true);
    expect(leer(r.contenido).estructura.map((e: { id: string }) => e.id)).toEqual(["a", "b", "b"]);
  });

  it("una sección borrada de un lado y sin tocar del otro queda borrada", () => {
    const local = verso("Canción", [["a", "Verso", "uno"]], ["a"]);
    const remoto = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos"]], ["a", "b"]);
    const r = combinarVerso(BASE, local, remoto);
    expect(r.conflicto).toBe(false);
    expect(textoDe(r.contenido, "b")).toBeUndefined();
  });

  it("una sección borrada de un lado y editada del otro se conserva", () => {
    const local = verso("Canción", [["a", "Verso", "uno"]], ["a"]);
    const remoto = verso("Canción", [["a", "Verso", "uno"], ["b", "Coro", "dos editado"]], ["a", "b"]);
    const r = combinarVerso(BASE, local, remoto);
    expect(textoDe(r.contenido, "b")).toBe("dos editado");
  });

  it("borrar la canción contra editarla: gana editarla", () => {
    const editada = verso("Canción", [["a", "Verso", "otra"], ["b", "Coro", "dos"]]);
    expect(combinarVerso(BASE, null, editada)).toEqual({ contenido: editada, conflicto: false });
    expect(combinarVerso(BASE, editada, null)).toEqual({ contenido: editada, conflicto: false });
  });

  it("la misma canción creada en los dos lados sin base: gana la local con conflicto", () => {
    const local = verso("Nueva", [["x", "Verso", "local"]]);
    const remoto = verso("Nueva", [["y", "Verso", "remoto"]]);
    const r = combinarVerso(null, local, remoto);
    // Las secciones (ids distintos) se juntan; la estructura choca.
    expect(r.conflicto).toBe(true);
    expect(leer(r.contenido).secciones).toHaveLength(2);
  });

  it("un archivo ilegible no se combina: queda el local con conflicto", () => {
    const local = verso("Canción", [["a", "Verso", "local"]]);
    expect(combinarVerso(BASE, local, "{roto")).toEqual({ contenido: local, conflicto: true });
  });

  it("conserva claves desconocidas de la raíz y de las secciones", () => {
    const local = JSON.stringify({ ...leer(BASE), extra: 1 });
    const remotoObj = leer(BASE);
    remotoObj.secciones[0].analisis = [1, 2];
    const r = combinarVerso(BASE, local, JSON.stringify(remotoObj));
    expect(leer(r.contenido).extra).toBe(1);
    expect(leer(r.contenido).secciones[0].analisis).toEqual([1, 2]);
  });
});

describe("resolverConflictoVerso", () => {
  it("sin conflicto no hace copia", async () => {
    const { resolverConflictoVerso } = await import("./combinarVerso");
    const local = verso("Canción", [["a", "Verso", "uno local"], ["b", "Coro", "dos"]]);
    expect(resolverConflictoVerso("/d/Album/Canción.verso", BASE, local, BASE).copia).toBeUndefined();
  });

  it("con conflicto guarda la remota como copia con su propio título", async () => {
    const { resolverConflictoVerso } = await import("./combinarVerso");
    const local = verso("Canción", [["a", "Verso", "local"], ["b", "Coro", "dos"]]);
    const remoto = verso("Canción", [["a", "Verso", "remoto"], ["b", "Coro", "dos"]]);
    const r = resolverConflictoVerso("/d/Album/Canción.verso", BASE, local, remoto);
    expect(textoDe(r.contenido, "a")).toBe("local");
    expect(r.copia?.ruta).toMatch(/^\/d\/Album\/Canción \(otro dispositivo \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\)\.verso$/);
    expect(leer(r.copia?.contenido ?? null).titulo).toBe(r.copia?.ruta.slice("/d/Album/".length, -".verso".length));
    expect(textoDe(r.copia?.contenido ?? null, "a")).toBe("remoto");
  });
});
