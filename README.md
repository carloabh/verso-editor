# Verso Editor

**Un editor de canciones y poemas en español, con métrica y rimas de verdad.**

No es un procesador de texto con un contador de sílabas pegado encima. Verso
Editor entiende cómo funciona el verso en español: aplica **sinalefa**, respeta
la **ley del acento final**, distingue rima **consonante** de **asonante**, y te
deja trabajar por **secciones** que se repiten en la estructura de la canción
—como se escribe una canción de verdad, no como se escribe un documento.

Tampoco corrige ortografía: la poesía no necesita ser corregida. Verso Editor
mide y muestra; las decisiones son tuyas.

Cuando terminas, lo compone en un **libro PDF** listo para imprimir.

> **Por ahora funciona solo en Windows.** Ver [Instalación](#instalación).

![El editor con métrica y rimas en vivo](docs/capturas/01-editor-metrica-rimas.png)

---

## Por qué existe

Las herramientas de escritura asumen prosa. Cuentan palabras, corrigen
ortografía y ordenan párrafos. Ninguna te dice que ese verso tiene once sílabas
y no doce porque *"la lluvia escribe"* funde la vocal final con la inicial
siguiente, ni te pinta del mismo color las palabras que riman entre sí mientras
escribes.

Verso Editor hace exactamente eso, en vivo, mientras escribes.

## Qué hace

### Métrica real, no un conteo ingenuo

- **Sinalefa**: detecta la fusión de vocales entre palabras, incluyendo los
  casos opcionales, y te muestra el desglose al pasar el cursor sobre el número.
- **Ley del acento final**: suma o resta una sílaba según el verso termine en
  palabra aguda, llana o esdrújula.
- Dos modos de conteo: **métrico** (el que usa la tradición poética) y
  **silábico** (el crudo, sin ajustes).

### Rimas detectadas mientras escribes

- **Consonante** y **asonante**, cada grupo con su color.
- **Rimas internas**: coincidencias dentro del verso, no solo al final.
- Distinción **por forma además de por color** (subrayado sólido, punteado,
  ondulado…), para que funcione en impresión en blanco y negro y para quien no
  distingue colores.
- Alcance configurable: analizar **por sección** o **la canción completa**.

### Secciones y estructura

Una canción no es un texto corrido: es un *Verso*, un *Coro* que vuelve, un
*Puente*. Aquí escribes cada sección **una sola vez** y armas el orden aparte.
Si editas el Coro, cambia en todas sus apariciones.

![Vista canción](docs/capturas/02-vista-cancion.png)

La vista **Estructura** es el orden en que se canta, con las repeticiones
incluidas:

![Vista estructura](docs/capturas/03-vista-estructura.png)

¿Ya tienes la letra escrita en otro lado? **Ctrl+I** la despieza: pegas el texto
completo con encabezados (`# Coro`, `[Coro]` o `Coro:`) y queda repartido en
secciones.

### Configurable sin menús laberínticos

![Configuración](docs/capturas/04-configuracion.png)

---

## El libro

Cualquier canción —o el álbum entero, con portada e índice de páginas reales— se
exporta a un **PDF A5 compuesto**, con página nueva por canción, control de
viudas y huérfanas, sangría colgante y **composición de libro abierto**:
márgenes espejados, texto alineado hacia el borde exterior y folio en la esquina
de afuera.

Tres ediciones, para tres usos distintos:

### Cancionero

Los nombres de sección visibles. Para leer y para cantar.

![Edición cancionero](docs/capturas/05-libro-cancionero.png)

### Poemario

Sin nombres de sección: solo el texto y el espacio entre estrofas.

![Edición poemario](docs/capturas/06-libro-poemario.png)

### Edición de estudio

El documento de trabajo. Monoespaciada, alineada a la izquierda, con el **conteo
de sílabas por verso**, una **ficha técnica** (total de versos, metro dominante,
rango, grupos de rima) y las **rimas marcadas por forma** además de por color:
pensada para imprimirse y anotarse a mano, incluso en blanco y negro.

![Edición de estudio](docs/capturas/07-libro-estudio.png)

Las tres llevan la tipografía **embebida en el PDF**: se ve igual en cualquier
máquina y en cualquier imprenta, sin depender de qué fuentes tengas instaladas.
Cancionero y poemario ofrecen tres temas tipográficos (*Clásico* con EB
Garamond, *Sereno* con Crimson Pro, *Contemporáneo* con Cormorant Garamond);
la edición de estudio usa siempre Courier Prime.

---

## Instalación

### Requisitos de plataforma

Verso Editor **solo funciona en Windows por ahora** (Windows 10 actualizado o
Windows 11).

El código base es multiplataforma —está construido sobre [Tauri](https://tauri.app/),
que compila para Windows, macOS y Linux—, pero la **generación del libro PDF**
usa la API de impresión nativa de **WebView2**, que es específica de Windows.
Llevarlo a macOS y Linux no requiere reescribir la aplicación: requiere
implementar esa única pieza con el motor de cada plataforma (WKWebView y
WebKitGTK, respectivamente). Es trabajo acotado y bienvenido si alguien quiere
tomarlo.

### Instalar

Descarga el instalador desde la
[**última release**](https://github.com/carloabh/verso-editor/releases/latest)
y ejecútalo. Se instala **solo para tu usuario**: no pide permisos de
administrador.

### Sobre la advertencia de Windows

La aplicación **no está firmada digitalmente** (un certificado de firma cuesta
cientos de dólares al año, algo difícil de justificar en un proyecto libre y
gratuito). Por eso Windows SmartScreen muestra una advertencia la primera vez:

> **Windows protegió su PC**
> Microsoft Defender SmartScreen impidió el inicio de una aplicación no
> reconocida.

Para instalar igual: **Más información** → **Ejecutar de todas formas**.

Es la advertencia estándar para cualquier programa sin firma comercial, no una
señal de que el archivo esté comprometido. Si prefieres no confiar en el
binario, compílalo tú mismo siguiendo las instrucciones de abajo: el código es
todo lo que ves en este repositorio.

---

## Compilar desde el código fuente

**Requisitos**: [Node.js](https://nodejs.org/) 20+, [Rust](https://rustup.rs/) y
las [dependencias de Tauri](https://tauri.app/start/prerequisites/) para tu
sistema (en Windows, WebView2 ya viene incluido en Windows 11 y en Windows 10
actualizado).

```bash
git clone https://github.com/carloabh/verso-editor.git
cd verso-editor
npm install

npm run tauri dev      # desarrollo, con recarga en caliente
npm run tauri build    # instalador de producción
```

El instalador queda en `src-tauri/target/release/bundle/nsis/`.

### Otros comandos

```bash
npm run test           # tests unitarios (motor, generador del libro)
npm run test:ui        # tests de interfaz (Playwright)
npm run typecheck      # TypeScript sin emitir
npm run probar         # probador interactivo del motor por consola
```

---

## Atajos

**Navegación**

| Atajo | Qué hace |
|---|---|
| `Ctrl+→` | Alternar con la vista canción |
| `Ctrl+↑` / `Ctrl+↓` | Elemento anterior / siguiente de la barra lateral |
| `Ctrl+P` | Ir a una sección o canción por nombre |
| `Ctrl+Shift+P` | Ejecutar un comando |
| `Ctrl+E` | Ir a la estructura |
| `Ctrl+B` | Mostrar u ocultar la barra lateral |
| `Ctrl+,` | Configuración |
| `?`, `Ctrl+H` o `Ctrl+/` | Todos los atajos |

**Edición**

| Atajo | Qué hace |
|---|---|
| `Ctrl+N` | Nueva sección |
| `Ctrl+D` | Duplicar la sección actual |
| `Ctrl+I` | Despiezar una canción completa |
| `Ctrl+R` | Ciclar el resaltado de rimas |
| `Supr` | Eliminar la sección seleccionada |

**Canciones y álbum**

| Atajo | Qué hace |
|---|---|
| `Ctrl+O` | Ir a otra canción del álbum |
| `Ctrl+1` … `Ctrl+9` | Saltar a la canción N del álbum |
| `Ctrl+S` | Guardar ahora (el autoguardado ya guarda solo) |
| `Ctrl+Shift+N` | Nuevo álbum |
| `Ctrl+Shift+O` | Abrir álbum |
| `Ctrl+Shift+Supr` | Eliminar la canción actual (pide confirmación) |

**Exportación**

| Atajo | Qué hace |
|---|---|
| `Ctrl+Shift+C` | Copiar la canción completa |
| `Ctrl+Shift+E` | Exportar (`.md`, `.txt` o libro PDF) |

---

## Cómo se guarda tu trabajo

Cada canción es un archivo `.verso` (JSON legible) dentro de la carpeta del
álbum. Sin base de datos, sin formato binario, sin nube: puedes abrirlos,
versionarlos o moverlos con cualquier herramienta. Por defecto viven en
`Documentos/VersoEditor`, y puedes cambiar esa carpeta desde Configuración.

El `.verso` guarda solo lo que escribiste: título, secciones y estructura. El
análisis métrico no se hornea en el archivo, se recalcula al abrirlo.

### Versión web, sincronizada

La misma app corre también en el navegador, por ejemplo en un iPad, y se
puede instalar como app desde Safari con *Compartir → Agregar a inicio*. Ahí
las canciones se guardan en el dispositivo, así que se puede escribir sin
conexión. Además se sincronizan con un servidor propio, para ver lo mismo en
todos los dispositivos donde inicies sesión. Si la misma parte de una canción
cambió en dos dispositivos, no se pierde ninguna de las dos: queda una copia
"(otro dispositivo …)".

La app de escritorio sigue trabajando con sus carpetas de siempre. Para pasar
canciones entre las dos, en la web hay dos comandos (`Ctrl+Shift+P`):
*Importar canciones (.verso)* y *Descargar canción actual (.verso)*. También
se pueden arrastrar archivos `.verso` a la ventana. Cómo montar el servidor
está en **[servidor/README.md](servidor/README.md)**.

### Para otros programas: el formato `.cali`

Si quieres que otro programa lea el análisis prosódico de un álbum —el silabeo,
las tónicas, las sinalefas, las terminaciones de rima— el editor exporta un
`.cali` desde el panel de exportación (`Ctrl+Shift+E`, bloque *Para otros
programas*). Es un archivo derivado y desechable, pensado para consumirse sin
ejecutar este motor. El nombre viene de *caligrama*, el primer programa que se
pensó como consumidor.

El formato está documentado en **[docs/formato-cali.md](docs/formato-cali.md)**,
con un ejemplo anotado y las instrucciones para derivar lo que no incluye.

---

## Licencia

El **código** de Verso Editor se distribuye bajo la
[GNU General Public License v3.0](LICENSE).

> ### Tus canciones son tuyas
>
> La licencia cubre el programa, **no lo que escribas con él**. Las letras, los
> poemas y los libros que produzcas con Verso Editor te pertenecen íntegramente.
> El proyecto no reclama ningún derecho sobre tu obra, no la sube a ningún lado
> y no la comparte con nadie: los archivos quedan en tu disco y nada más.

Las atribuciones de terceros —tipografías OFL, Paged.js, CodeMirror, Tauri y el
reconocimiento al proyecto **Rantanplan / LINHD POSTDATA**, cuyo trabajo guió el
motor de rimas— están en [CREDITS.md](CREDITS.md).

---

<sub>© 2026 Carlo Alarcón</sub>
