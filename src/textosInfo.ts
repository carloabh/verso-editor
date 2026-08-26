/**
 * Textos del panel de informacion (estilo Ableton Live, ver
 * ui/panelInfo.ts): cada elemento interactivo de la app puede declarar
 * `data-info="titulo|descripcion"`, leido por un unico listener global de
 * mouseover. Centralizados aca para que agregar o retocar un texto no
 * signifique salir a buscarlo adentro de un componente -- y para que
 * agregarle info a un elemento nuevo sea una sola linea.
 */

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
  "Cuántas sílabas tiene cada verso, contando sinalefas y el acento de la última palabra. Se recalcula mientras escribís. Los números en cifras y las siglas con puntos («3», «S.O.S.», «EE.UU.») no suman sílabas: no tienen una sola forma de cantarse, y el motor mide lo que está escrito en vez de adivinar. Si querés que entren en la métrica, escribilos en palabras. Es el mismo criterio por el que el editor no corrige ortografía: las decisiones son tuyas."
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
  "Este color marca la terminación de un verso que rima con otro (desde la última vocal tónica). Los versos del mismo color forman un grupo. Clic sobre el color para silenciar ese grupo el resto de la sesión."
);

export const INFO_SOMBREADO_RIMA_INTERNA = info(
  "Rima interna (experimental)",
  "Este color marca una palabra que rima con otra palabra de la misma sección (no solo al final de línea). Las palabras del mismo color forman un grupo. Clic sobre el color para silenciar ese grupo el resto de la sesión."
);

export const INFO_SWITCH_RIMA = info(
  "Modo de rima",
  "Alterna el resaltado de rimas entre Consonante (coinciden todos los sonidos), Asonante (solo las vocales), Internas (experimental: palabras que riman dentro de la sección, no solo al final de línea) y Apagado. Ctrl+R cicla entre los cuatro."
);

export const INFO_COMANDO_REACTIVAR_RIMAS = info(
  "Reactivar grupos de rima",
  "Vuelve a mostrar todos los grupos de rima que silenciaste con un clic durante esta sesión."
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
  "Cómo se ven los encabezados de sección en la vista Canción: '# Nombre' (clásico) o '[Nombre]' (formato Suno/Genius). Cambia el render en vivo y todo lo que copies o exportes desde esa vista usa el estilo activo. Los encabezados siguen intocables e ignorados por el análisis en cualquiera de los dos formatos."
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
  "'Cancionero' muestra el nombre de cada sección en letra chica sobre su texto. 'Poemario' omite los nombres: solo el espaciado entre secciones. 'Edición de estudio' es el documento de trabajo: monoespaciada, todo a la izquierda, conteo de sílabas por verso, ficha técnica bajo el título y las rimas marcadas por forma (pensado para imprimirse y anotarse a mano, incluso en blanco y negro)."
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
  "Solo en Cancionero/Poemario (Edición de estudio siempre usa su propia Courier Prime). 'Clásico' (EB Garamond, versalitas espaciadas) es el tema por defecto. 'Sereno' (Crimson Pro, medium, aire generoso arriba de cada título) y 'Contemporáneo' (Cormorant Garamond + Crimson Pro itálica) quedan disponibles como alternativas. Las tres con fuente embebida en el PDF -- nunca dependen de qué tipografías tengas instaladas."
);

export const INFO_EXPORTAR_CALI = info(
  "Datos del álbum (.cali)",
  "Todas las canciones del álbum con su análisis prosódico —el silabeo, las tónicas, las sinalefas y las terminaciones de rima— en un archivo JSON, para que otro programa pueda leerlo sin rehacer este motor. No está pensado para que lo leas vos: es texto para máquinas. El nombre viene de «caligrama», el primer programa para el que se pensó. Es un archivo derivado y desechable: se regenera cuando quieras y nada depende de él. Tu trabajo sigue viviendo en los .verso, que esto no toca ni modifica."
);

export const INFO_PORTADA_LIBRO = info(
  "Portada: artista y año",
  "Van en la portada del libro del álbum. El artista se usa además como cabecera del archivo de texto, si activaste esa opción. Se recuerdan entre exportaciones."
);
