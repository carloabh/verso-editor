/**
 * Textos del panel de informacion (estilo Ableton Live, ver
 * ui/panelInfo.ts): cada elemento interactivo de la app puede declarar
 * `data-info="titulo|descripcion"`, leido por un unico listener global de
 * mouseover. Centralizados aca para que agregar o retocar un texto no
 * signifique salir a buscarlo adentro de un componente -- y para que
 * agregarle info a un elemento nuevo sea una sola linea.
 *
 * La caja del panel es de alto fijo a proposito -- si creciera con el
 * contenido, empujaria el panel entero debajo del cursor en cada hover --
 * asi que un texto que no entra no se puede leer: queda detras de un
 * scroll inalcanzable, porque al meter el mouse en el panel para usarlo
 * el hover reemplaza el texto por la descripcion del panel mismo.
 *
 * De ahi que el largo se controle en dos capas:
 *  - LARGO_MAXIMO_DESCRIPCION, con un test unitario. Es barato y avisa
 *    mientras escribis, pero contar caracteres es solo una aproximacion:
 *    los mismos 300 caracteres ocupan 132px con palabras normales y 264px
 *    con palabras largas, que desperdician el final de cada linea.
 *  - tests/ui/panel-info.spec.ts, que mide el alto RENDERIZADO de cada
 *    texto en un navegador. Esa es la garantia de verdad; el tope de
 *    arriba solo evita llegar hasta ahi con algo desmedido.
 */

/** Tope de largo para las descripciones: lo que entra en la caja del
 * panel sin scrollear. Ver la nota de arriba. */
export const LARGO_MAXIMO_DESCRIPCION = 320;

function info(titulo: string, descripcion: string): string {
  return `${titulo}|${descripcion}`;
}

/** El inverso de info(): separa un "titulo|descripcion" ya armado. Usa
 * indexOf en vez de split para no romperse si la descripcion alguna vez
 * contuviera un "|". */
export function partirInfo(cadena: string): { titulo: string; descripcion: string } {
  const indice = cadena.indexOf("|");
  return indice === -1
    ? { titulo: cadena, descripcion: "" }
    : { titulo: cadena.slice(0, indice), descripcion: cadena.slice(indice + 1) };
}

export const INFO_DEFECTO = info(
  "Verso Editor",
  "Escritura de canciones y poemas en español. Posa el cursor sobre cualquier elemento para saber qué hace. No hay un orden correcto para empezar: bosqueja la estructura, crea secciones, o pega una letra completa y despiézala (Ctrl+I)."
);

export const INFO_NOMBRE_ALBUM = info(
  "Nombre del álbum",
  "Es el nombre de la carpeta donde se guardan las canciones de este álbum. Hacé clic para renombrarla."
);

export const INFO_FRANJA_CANCIONES = info(
  "Canciones del álbum",
  "Una pestaña por canción; hacé clic para abrirla. Con Ctrl+1 a Ctrl+9 saltás directo a cualquiera de las primeras nueve."
);

export const INFO_NUEVA_CANCION = info("Nueva canción", "Crea una canción nueva y vacía dentro de este álbum.");

export const INFO_IDENTIDAD_CANCION = info(
  "Canción actual",
  "El nombre de la canción que estás editando. Hacé clic para renombrarla; esto renombra también su archivo."
);

export const INFO_ITEM_ESTRUCTURA = info(
  "Estructura",
  "El orden en que se canta la canción, con las repeticiones incluidas. Acá armás y reordenás la canción completa."
);

export const INFO_SECCION_BANCO = info(
  "Sección",
  "Un fragmento de letra con nombre propio, como un verso o un coro. Clic para editarlo; clic derecho para duplicarlo o eliminarlo."
);

export const INFO_NUEVA_SECCION = info(
  "Nueva sección",
  "Crea una sección con un nombre correlativo, lista para renombrar al toque."
);

export const INFO_EDITOR_SECCION = info(
  "Editor de la sección",
  "Acá escribís la letra de esta sección. Cada línea se analiza para contar sus sílabas."
);

export const INFO_SILABAS = info(
  "Sílabas por línea",
  "Cuántas sílabas tiene cada verso, con sinalefas y el acento de la última palabra. Se recalcula mientras escribís. Las cifras y las siglas con puntos («3», «S.O.S.») no suman sílabas: no tienen una sola forma de cantarse y el motor mide lo escrito, no adivina. Escribilas en palabras si querés que cuenten."
);

export const INFO_VISTA_ESTRUCTURA = info(
  "Vista de estructura",
  "Una línea por cada aparición de una sección, en el orden en que se canta. Las líneas en rojo todavía no coinciden con ninguna sección; se resuelven solas apenas creás una con ese nombre."
);

export const INFO_VISTA_CANCION = info(
  "Vista de canción",
  "La canción completa, armada con la estructura. El texto de cada sección se puede editar acá mismo; los encabezados no se pueden tocar."
);

export const INFO_LINEA_ATAJOS = info(
  "Atajos",
  "Los atajos de teclado que funcionan en esta vista. Ctrl+H muestra la lista completa."
);

export const INFO_PANEL = info(
  "Panel de información",
  "Muestra qué hace el elemento que tenés bajo el cursor. Podés colapsarlo con la flecha de arriba."
);

export const INFO_SOMBREADO_RIMA = info(
  "Rima",
  "Este color marca la terminación de un verso que rima con otro, desde la última vocal tónica. Los versos del mismo color forman un grupo. Ctrl+R cambia de modo o apaga el resaltado."
);

export const INFO_SOMBREADO_RIMA_INTERNA = info(
  "Rima interna (experimental)",
  "Este color marca una palabra que rima con otra de la misma sección, no solo al final de línea. Las del mismo color forman un grupo. Ctrl+R cambia de modo o apaga el resaltado."
);

export const INFO_SWITCH_RIMA = info(
  "Modo de rima",
  "Alterna el resaltado de rimas entre Consonante (coinciden todos los sonidos), Asonante (solo las vocales), Internas (experimental: palabras que riman dentro de la sección, no solo al final de línea) y Apagado. Ctrl+R cicla entre los cuatro."
);

export const INFO_ALCANCE_RIMA = info(
  "Alcance del análisis de rima",
  "En la vista Canción: 'Por sección' compara los versos solo dentro de cada aparición; 'Canción completa' compara también entre secciones distintas."
);

export const INFO_MODO_CONTEO = info(
  "Modo de conteo",
  "'Métrico' aplica la ley del acento final (+1 aguda, -1 esdrújula); 'Silábico' cuenta las sílabas tal como se cantan, sin ese ajuste."
);

export const INFO_SUBMODO_RIMAS_INTERNAS = info(
  "Rimas internas (experimental)",
  "Qué tipo de coincidencia usa el modo Internas del resaltado de rimas: solo consonante, solo asonante, o ambas (consonante en color pleno, asonante más tenue). Siempre analiza una sección a la vez -- nunca la canción completa."
);

export const INFO_PALETA_RIMA = info(
  "Paleta de rimas",
  "Qué colores usa el resaltado de rimas, en los cuatro modos (Consonante, Asonante, Internas). 'Accesible' usa la paleta Okabe-Ito, pensada para que los cinco colores se distingan incluso con protanopia, deuteranopia o tritanopia."
);

export const INFO_DISTINGUIR_POR_FORMA = info(
  "Distinguir grupos también por forma",
  "Además del color, cada grupo de rima suma un subrayado con estilo propio (sólido, punteado, discontinuo, doble, ondulado), rotando junto con los colores. Independiente de la paleta elegida -- útil para no depender solo del color."
);

export const INFO_ESTILO_ENCABEZADO_CANCION = info(
  "Estilo de encabezados en vista Canción",
  "Cómo se ven los encabezados en la vista Canción: «# Nombre» (clásico) o «[Nombre]» (Suno/Genius). Cambia el render en vivo, y lo que copies o exportes desde esa vista usa el estilo activo. En los dos formatos siguen intocables e ignorados por el análisis."
);

export const INFO_BOTON_COPIAR_CANCION = info(
  "Copiar la canción",
  "Copia la canción completa tal como se ve acá: estructura resuelta, repeticiones expandidas, encabezados en el estilo configurado, secciones no resueltas omitidas. Mismo destino que Ctrl+Shift+C."
);

export const INFO_EXPORTAR_NOMBRES_SECCION = info(
  "Incluir nombres de sección",
  "Si está activo, cada sección se marca con su nombre (## en Markdown, en MAYÚSCULAS en texto plano). Si no, el archivo exportado es solo la letra, sin ninguna marca de sección."
);

export const INFO_EXPORTAR_CABECERA = info(
  "Incluir título y artista",
  "Agrega el título de la canción (y el nombre del artista, si lo completaste más abajo en «Portada») al principio del archivo exportado."
);

export const INFO_ESTILO_LIBRO = info(
  "Estilo del libro",
  "«Cancionero» pone el nombre de cada sección en letra chica sobre su texto. «Poemario» los omite: solo espaciado. «Edición de estudio» es el documento de trabajo: monoespaciada, sílabas por verso, ficha técnica y rimas marcadas por forma, para imprimir y anotar a mano en blanco y negro."
);

export const INFO_LIBRO_ALBUM = info(
  "Libro PDF (álbum completo)",
  "Genera un PDF en formato A5 con todas las canciones del álbum: portada, índice con número de página real, y cada canción empezando en una página nueva."
);

export const INFO_LIBRO_CANCION = info(
  "PDF (esta canción)",
  "Genera un PDF en formato A5 solo con la canción actual, sin portada ni índice."
);

export const INFO_RIMAS_INTERNAS_ESTUDIO = info(
  "Incluir rimas internas",
  "Solo en Edición de estudio: además de las rimas finales, marca con un subrayado fino gris las palabras que riman dentro de una misma sección (no solo al final del verso). Off por defecto."
);

export const INFO_TEMA_TIPOGRAFICO = info(
  "Tema tipográfico",
  "Solo en Cancionero y Poemario; Edición de estudio usa siempre su Courier Prime. «Clásico» (EB Garamond) es el tema por defecto; «Sereno» (Crimson Pro, más aire sobre cada título) y «Contemporáneo» (Cormorant + Crimson itálica) son las alternativas. Las tres embeben la fuente en el PDF."
);

export const INFO_EXPORTAR_CALI = info(
  "Datos del álbum (.cali)",
  "El álbum entero con su análisis prosódico —silabeo, tónicas, sinalefas y terminaciones de rima— en JSON, para que otro programa lo lea sin rehacer este motor. No es para leerlo vos. El nombre viene de «caligrama». Es derivado y desechable: se regenera cuando quieras y tu trabajo sigue en los .verso."
);

export const INFO_PORTADA_LIBRO = info(
  "Portada: artista y año",
  "Van en la portada del libro del álbum. El artista se usa además como cabecera del archivo de texto, si activaste esa opción. Se recuerdan entre exportaciones."
);
