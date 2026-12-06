/**
 * Dos dispositivos contra un servidor en memoria con las mismas reglas que
 * servidor/app/api.py: una subida se acepta solo si el servidor sigue en
 * la version de la que parte; si no, 409 con lo que tiene.
 */
import { describe, expect, it, vi } from "vitest";
import { crearAlmacenEnMemoria } from "./almacen";
import { ArchivosWeb } from "./archivosWeb";
import { SinConexion, type ArchivoRemoto, type Servidor } from "./servidor";
import { Sincronizador } from "./sincronizacion";
import { resolverConflictoVerso } from "../../persistencia/combinarVerso";

vi.mock("../../plataforma", () => ({ plataforma: {} }));

class ServidorFalso {
  archivos = new Map<string, ArchivoRemoto & { cambio: number }>();
  cambio = 0;
  caido = false;

  cliente(): Servidor {
    const comprobar = () => {
      if (this.caido) throw new SinConexion("caido");
    };
    return {
      yo: async () => ({ id: "u", correo: "c@c.cl", nombre: "C" }),
      iniciarSesion: async () => ({ id: "u", correo: "c@c.cl", nombre: "C" }),
      cerrarSesion: async () => {},
      cambios: async (desde) => {
        comprobar();
        const archivos = [...this.archivos.values()]
          .filter((a) => a.cambio > desde)
          .map(({ ruta, contenido, version }) => ({ ruta, contenido, version }));
        return { cursor: this.cambio, archivos };
      },
      subir: async (ruta, contenido, versionBase) => {
        comprobar();
        const actual = this.archivos.get(ruta);
        const versionActual = actual?.version ?? 0;
        if (versionActual !== versionBase) {
          return { ok: false, remoto: { ruta, contenido: actual?.contenido ?? null, version: versionActual } };
        }
        this.cambio++;
        this.archivos.set(ruta, { ruta, contenido, version: versionActual + 1, cambio: this.cambio });
        return { ok: true, version: versionActual + 1 };
      },
    };
  }
}

async function dispositivo(servidor: ServidorFalso) {
  const almacen = crearAlmacenEnMemoria();
  const archivos = new ArchivosWeb(almacen);
  await archivos.cargar();
  let cursor = 0;
  const sinc = new Sincronizador(
    archivos,
    servidor.cliente(),
    async () => cursor,
    async (c) => {
      cursor = c;
    },
    resolverConflictoVerso
  );
  const cambios: string[][] = [];
  sinc.suscribirCambios((r) => cambios.push(r));
  return { archivos, sinc, cambios };
}

const R = "/documentos/VersoEditor/Álbum/Canción.verso";

function verso(secciones: Array<[string, string]>): string {
  return JSON.stringify({
    version: 1,
    titulo: "Canción",
    secciones: secciones.map(([id, texto]) => ({ id, nombre: id, texto })),
    estructura: secciones.map(([id]) => ({ tipo: "seccion", id })),
  });
}
const texto = (a: ArchivosWeb, id: string, ruta = R) =>
  (JSON.parse(a.leerTexto(ruta)).secciones as Array<{ id: string; texto: string }>).find((s) => s.id === id)?.texto;

describe("Sincronizador", () => {
  it("lo escrito en un dispositivo llega al otro", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    const b = await dispositivo(servidor);

    await a.archivos.escribirTexto(R, verso([["v", "hola"]]));
    await a.sinc.sincronizar();
    expect(a.sinc.obtenerEstado()).toBe("sincronizado");

    await b.sinc.sincronizar();
    expect(texto(b.archivos, "v")).toBe("hola");
    expect(b.cambios).toEqual([[R]]);
  });

  it("los cambios sin conexión en secciones distintas se combinan en los dos lados", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    const b = await dispositivo(servidor);
    await a.archivos.escribirTexto(R, verso([["v", "uno"], ["c", "dos"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    await a.archivos.escribirTexto(R, verso([["v", "uno de A"], ["c", "dos"]]));
    await b.archivos.escribirTexto(R, verso([["v", "uno"], ["c", "dos de B"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar(); // choca, combina y sube
    await a.sinc.sincronizar(); // baja la combinacion

    for (const d of [a, b]) {
      expect(texto(d.archivos, "v")).toBe("uno de A");
      expect(texto(d.archivos, "c")).toBe("dos de B");
      expect(d.archivos.listarDirectorio("/documentos/VersoEditor/Álbum")).toHaveLength(1);
    }
  });

  it("la misma sección cambiada en los dos lados: queda la de cada uno y la otra como copia", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    const b = await dispositivo(servidor);
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    await a.archivos.escribirTexto(R, verso([["v", "de A"]]));
    await b.archivos.escribirTexto(R, verso([["v", "de B"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();
    await a.sinc.sincronizar();

    // Gana el que subio ultimo (B combino contra lo de A); lo de A queda como copia.
    const nombres = a.archivos.listarDirectorio("/documentos/VersoEditor/Álbum").map((e) => e.nombre).sort();
    expect(nombres).toHaveLength(2);
    expect(texto(a.archivos, "v")).toBe("de B");
    const copia = `/documentos/VersoEditor/Álbum/${nombres.find((n) => n !== "Canción.verso")}`;
    expect(texto(a.archivos, "v", copia)).toBe("de A");
    expect(b.archivos.listarDirectorio("/documentos/VersoEditor/Álbum")).toHaveLength(2);
  });

  it("sin conexión los cambios quedan pendientes y se suben al volver", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    servidor.caido = true;
    await a.archivos.escribirTexto(R, verso([["v", "offline"]]));
    await a.sinc.sincronizar();
    expect(a.sinc.obtenerEstado()).toBe("sin-conexion");
    expect(a.archivos.pendientes()).toHaveLength(1);

    servidor.caido = false;
    await a.sinc.sincronizar();
    expect(a.sinc.obtenerEstado()).toBe("sincronizado");
    expect(servidor.archivos.get(R)?.contenido).toContain("offline");
  });

  it("borrar y renombrar un álbum llegan al otro dispositivo", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    const b = await dispositivo(servidor);
    const otra = "/documentos/VersoEditor/Álbum/Otra.verso";
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    await a.archivos.escribirTexto(otra, verso([["v", "otra"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    await a.archivos.eliminar(otra);
    await a.archivos.renombrar("/documentos/VersoEditor/Álbum", "/documentos/VersoEditor/Nuevo");
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    expect(b.archivos.listarDirectorio("/documentos/VersoEditor").map((e) => e.nombre)).toEqual(["Nuevo"]);
    expect(b.archivos.listarDirectorio("/documentos/VersoEditor/Nuevo").map((e) => e.nombre)).toEqual(["Canción.verso"]);
  });

  it("eliminar un álbum entero llega al otro dispositivo", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    const b = await dispositivo(servidor);
    const otra = "/documentos/VersoEditor/Álbum/Otra.verso";
    const ajena = "/documentos/VersoEditor/Ajeno/Queda.verso";
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    await a.archivos.escribirTexto(otra, verso([["v", "otra"]]));
    await a.archivos.escribirTexto(ajena, verso([["v", "queda"]]));
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    await a.archivos.eliminarCarpeta("/documentos/VersoEditor/Álbum");
    expect(a.archivos.existe("/documentos/VersoEditor/Álbum")).toBe(false);
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();

    expect(b.archivos.listarDirectorio("/documentos/VersoEditor").map((e) => e.nombre)).toEqual(["Ajeno"]);
    expect(texto(b.archivos, "v", ajena)).toBe("queda");
  });

  it("un borrado de algo que nunca se subió no viaja al servidor", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    await a.archivos.eliminar(R);
    await a.sinc.sincronizar();
    expect(servidor.archivos.size).toBe(0);
    expect(a.archivos.pendientes()).toHaveLength(0);
  });

  it("guardar el mismo contenido no genera una subida", async () => {
    const servidor = new ServidorFalso();
    const a = await dispositivo(servidor);
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    await a.sinc.sincronizar();
    await a.archivos.escribirTexto(R, verso([["v", "uno"]]));
    expect(a.archivos.pendientes()).toHaveLength(0);
  });
});
