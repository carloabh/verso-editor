# Historial de versiones

## Sin publicar

### Versión web sincronizada
- La app corre en el navegador (también en iPad, instalable como app) y abre
  sin conexión. Las canciones se guardan en el dispositivo y se sincronizan con
  un servidor propio (`servidor/`). Si la misma parte de una canción cambió en
  dos dispositivos, la otra versión queda como copia "(otro dispositivo …)".
- Comandos web para importar y descargar `.verso`, y para arrastrar archivos a
  la ventana, como puente con la app de escritorio.

### Gestión de álbumes
- Eliminar el álbum actual, desde el selector de álbumes (Ctrl+Shift+O) o la
  paleta de comandos, confirmando con su nombre. En escritorio va a la
  papelera; en la web se borra en todos los dispositivos.
- El selector de álbumes muestra cuántas canciones tiene cada uno y cuál está
  abierto, y se abre también con el ▾ junto al nombre del álbum.
- "Eliminar canción actual…" en el selector de canciones (Ctrl+O).
- Exportar el álbum completo a Markdown (.md) o texto plano (.txt), desde el
  panel de exportación (Ctrl+Shift+E).

### Canciones bloqueadas
- Candado junto al nombre de la canción (o Ctrl+Shift+L, o la paleta de
  comandos): una canción bloqueada se puede leer, copiar y exportar, pero no
  editar, renombrar, despiezar ni borrar, ni se le agregan o quitan
  secciones. El candado se guarda en el archivo y vale en todos los
  dispositivos.

### Cambios
- Ctrl+Z ya no se pierde al pasar a otra sección y volver: cada sección, la
  estructura y la vista Canción guardan su historial mientras la app está
  abierta.
- Las ventanas emergentes tienen borde y el fondo detrás se oscurece más.
- Al confirmar un borrado de sección, Enter cancela: hay que elegir Eliminar
  con las flechas o el mouse. El aviso dice que el texto se pierde.
- En pantallas táctiles, mantener apretada una sección abre su menú.
- Sin álbum recordado (configuración nueva o borrada) se abre el primer álbum
  existente en vez de uno vacío.
- Cambiar entre dos canciones que abren la misma vista ahora sí muestra la
  canción nueva.
- Las versiones posteriores a 1.0.0 (formato `.verso` no destructivo, `.cali`,
  búsqueda sin tildes, configuración agrupada, contador al despiezar y otros
  ajustes de interfaz) se publican junto con esto.

## v1.0.0 — primera versión pública

Primera release de Verso Editor: un editor de canciones y poemas en español con
análisis métrico y de rimas en vivo, y exportación a libro PDF compuesto.

### Qué trae

**Motor métrico**
- Silabeo del español con detección de **sinalefa**, incluidos los casos
  opcionales, y desglose visible al pasar el cursor sobre el conteo.
- **Ley del acento final**: ajuste según el verso termine en aguda, llana o
  esdrújula.
- Dos modos de conteo: métrico y silábico.
- Validado verso a verso contra `silabeador-ts` en la batería de tests.

**Rimas**
- Detección de rima **consonante** y **asonante**, agrupadas por color.
- **Rimas internas** (experimental): coincidencias dentro del verso, con
  submodo consonante / asonante / ambas.
- Distinción **por forma además de por color** para impresión en blanco y negro
  y para daltonismo; paleta accesible (Okabe-Ito) incluida.
- Alcance configurable: por sección o canción completa.

**Secciones y estructura**
- Cada sección se escribe una vez y se reutiliza; editarla actualiza todas sus
  apariciones.
- Vista Estructura con el orden real de ejecución, reordenable.
- **Despiezar** (`Ctrl+I`): pegar una letra completa y repartirla en secciones
  automáticamente, reconociendo encabezados `# Nombre`, `[Nombre]` y `Nombre:`.
- Nombres correlativos automáticos al duplicar (Verso → Verso 2).

**Libro PDF**
- Exportación de una canción o del álbum completo, con portada e índice de
  números de página reales.
- **Composición de libro abierto**: márgenes espejados, alineación hacia el
  borde exterior según la página física, folio en la esquina de afuera.
- Página nueva por canción, control de viudas y huérfanas, sangría colgante.
- Tres ediciones: **cancionero**, **poemario** y **edición de estudio** (esta
  última con conteo por verso, ficha técnica y rimas marcadas por forma).
- Tres temas tipográficos para cancionero y poemario: Clásico (EB Garamond,
  por defecto), Sereno (Crimson Pro) y Contemporáneo (Cormorant Garamond +
  Crimson Pro).
- **Tipografías embebidas en el PDF**: el resultado es idéntico en cualquier
  máquina o imprenta.

**Otros**
- Exportación a Markdown y texto plano.
- Autoguardado; los archivos son `.verso` (JSON legible) en tu disco.
- Panel de información contextual permanente.
- Instalador por usuario, sin permisos de administrador.

### Qué todavía no hace

- **Solo Windows.** El código base es multiplataforma (Tauri), pero la
  generación del PDF usa la API de impresión nativa de WebView2, específica de
  Windows. Portarlo a macOS y Linux requiere una implementación equivalente
  para cada plataforma.
- **Sin firma digital.** El instalador dispara la advertencia de SmartScreen
  (ver el README).

### Decisiones de diseño

Esto no falta: está resuelto así a propósito.

- **Sin corrector ortográfico.** La poesía no necesita ser corregida. Un
  corrector presupone que hay una forma correcta de escribir, y eso es
  justamente lo que la escritura poética no acepta: neologismos, apócopes por
  métrica, regionalismos, faltas deliberadas. Verso Editor no corrige —mide y
  muestra. Las decisiones son del autor.
- **Sin sincronización ni nube.** Los archivos son tuyos y viven en tu disco.

### Notas técnicas

- El análisis de rimas internas se evalúa siempre **por sección**, nunca
  cruzando de una a otra, incluso cuando el alcance configurado es «canción
  completa» —agruparlas a esa escala produce ruido, no información.
- La generación del PDF corre en una ventana WebView2 oculta y se comunica con
  Rust sondeando una bandera sincrónica: `postMessage` no es viable en ese
  contexto (dispara un fallo del handler interno de wry con orígenes `file://`).
