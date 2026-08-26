import { mostrarToast } from "./toast";

/**
 * Exportar el .cali, con su aviso. Vive aparte porque lo disparan DOS
 * superficies -- el bloque "Para otros programas" del panel de exportacion
 * y el comando de la paleta -- y el mensaje de omisiones tiene tres ramas
 * que no conviene tener duplicadas.
 *
 * El import de exportarCali es diferido a proposito: arrastra el motor
 * entero y solo hace falta si alguien ejecuta esto.
 */
export async function ejecutarExportarCali(): Promise<boolean> {
  try {
    const { exportarCali } = await import("../persistencia/exportarCali");
    const { guardado, noResueltas } = await exportarCali();
    if (!guardado) return false;

    // El numero solo aparece si hubo algo que omitir: en el caso normal el
    // aviso no dice nada de mas.
    if (noResueltas === 0) mostrarToast("✓ Datos exportados");
    else if (noResueltas === 1) mostrarToast("✓ Datos exportados · se omitió 1 línea sin resolver");
    else mostrarToast(`✓ Datos exportados · se omitieron ${noResueltas} líneas sin resolver`);
    return true;
  } catch (error) {
    // Cualquier fallo termina en un toast, no en una promesa rechazada sin
    // dueño: la exportacion no debe fallar en silencio.
    console.error("No se pudo generar el .cali:", error);
    mostrarToast("✗ No se pudieron exportar los datos");
    return false;
  }
}
