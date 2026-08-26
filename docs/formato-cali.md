# El formato `.cali`

Documento para quien escriba un programa que **consuma** archivos `.cali` sin
acceso al código de Verso Editor.

Un `.cali` es una **foto de un álbum en un instante**: el texto de las obras
más el análisis prosódico que hizo falta el motor para producir. Es un archivo
**derivado y desechable** — se regenera desde el editor (panel de exportación,
`Ctrl+Shift+E` → bloque *Para otros programas*), y no es la fuente de verdad de
nada. El archivo del autor es el `.verso`, que no contiene análisis.

El nombre viene de **caligrama**: el primer consumidor para el que se diseñó el
formato fue un sintetizador de caligramas. Nada en el formato es específico de
ese uso.

Es JSON, UTF-8, de solo lectura para el consumidor.

---

## El criterio: qué se persiste y qué no

> **Se persiste lo irrecuperable sin el motor. Lo derivable y lo interpretativo
> se dejan al lector.**

Reconstruir el silabeo del español, la detección de sinalefa o la ubicación de
la vocal tónica exige reimplementar el motor entero. Eso va en el archivo.

En cambio, el conteo total de sílabas de un verso **no** va, aunque el editor lo
muestre en pantalla: depende de decisiones que no son del motor (¿aplico esta
sinalefa opcional? ¿cuento en modo métrico o silábico?). Un archivo que trajera
"11" estaría congelando una lectura entre varias posibles. Con `silabas` y
`enlaces` podés calcular el número que corresponda a **tu** criterio — abajo está
cómo.

Es el mismo principio por el que el editor no corrige ortografía: mide y
muestra; las decisiones son de quien lee.

---

## Estructura del archivo

```json
{
  "version": 1,
  "album": "Sensorialis",
  "generado": "2026-08-23T22:41:07.318Z",
  "obras": [
    {
      "titulo": "A medio caer",
      "huellas": { "8a615f01-…": "sha256:…", "e514973b-…": "sha256:…" },
      "apariciones": [
        {
          "seccion": "8a615f01-…",
          "aparicion": 1,
          "nombre": "Verse",
          "versos": [ /* … */ ]
        }
      ]
    }
  ]
}
```

| Campo | Qué es |
|---|---|
| `version` | Versión del formato `.cali`. Hoy siempre `1`. |
| `album` | Nombre del álbum. |
| `generado` | Marca de tiempo ISO-8601 de cuándo se sacó la foto. |
| `obras` | Las canciones, **en el orden que muestra el editor**: alfabético por nombre de archivo según `localeCompare` del español. |

### `apariciones` llega **expandida**

En el `.verso`, una canción tiene sus secciones escritas una sola vez y una
lista aparte (`estructura`) que dice el orden en que se cantan, con
repeticiones. En el `.cali` esa lista viene **ya resuelta y repetida**.

Si el coro aparece cuatro veces, hay **cuatro entradas completas**, cada una con
su texto y su análisis duplicados. La redundancia es deliberada: no hay
referencias que seguir ni nada que resolver del lado del consumidor.

Para distinguir una aparición de otra:

- **`seccion`** — el id de la sección de origen en el `.verso`. Todas las
  apariciones del mismo coro comparten este valor.
- **`aparicion`** — cuál es, empezando en **1**. El tercer coro de la canción
  tiene `aparicion: 3`.

Así podés tratar las repeticiones como equivalentes (mismo `seccion`) o
distinguirlas por su posición en la obra (`aparicion`), según lo que necesites.

> Las líneas que la estructura todavía no resolvió (el editor las muestra en
> rojo) **no aparecen** en el `.cali`. Al generarlo, el editor avisa cuántas
> omitió. Por eso un `.cali` puede tener menos entradas que la estructura del
> `.verso`.

---

## El análisis por verso

Cada entrada de `versos` tiene exactamente **cinco campos**:

```json
{
  "texto": "la lluvia escribe sola su canción",
  "silabas": [[0,2],[3,6],[6,9],[10,12],[12,15],[15,17],[18,20],[20,22],[23,25],[26,29],[29,33]],
  "tonicas": [3,12,18,29],
  "enlaces": [[6,0]],
  "terminaciones": [1,5,14,19,24,31]
}
```

### La convención de coordenadas

> **Todo número del análisis es un offset de carácter sobre `texto`.**
> Nada indexa otro arreglo.
>
> Un offset suelto **identifica a la sílaba que arranca ahí**.

Es decir: si `tonicas` trae `3`, buscá en `silabas` la entrada cuyo `inicio` sea
`3`. Siempre existe.

Los offsets son índices de **unidades de código UTF-16**, que es como JavaScript
mide `String`. Para el español eso coincide con caracteres — `ó` y `ñ` ocupan
uno. Si tu lenguaje mide en bytes UTF-8 (Rust, Go), convertí antes de cortar.

### El ejemplo, anotado

```
índice  0         1         2         3
        0123456789012345678901234567890123
texto   la lluvia escribe sola su canción
```

| Campo | Valor | Qué señala |
|---|---|---|
| `silabas` | `[0,2)` `[3,6)` `[6,9)` … | `la` · `llu` · `via` · `es` · `cri` · `be` · `so` · `la` · `su` · `can` · `ción` |
| `tonicas` | `3, 12, 18, 29` | las sílabas `llu`, `cri`, `so`, `ción` |
| `enlaces` | `[[6, 0]]` | sinalefa tras la sílaba que empieza en 6 (`via`), entre *lluvia* y *escribe*; `0` = no opcional |
| `terminaciones` | `1, 5, 14, 19, 24, 31` | dónde arranca la terminación rimante de cada palabra: `a…`, `uvia…`, `ibe…`, `ola…`, `u…`, `ón` |

### Campo por campo

**`texto`** — el verso tal cual lo escribió el autor. Es la única fuente para
reconstruirlo; ver la advertencia de abajo.

**`silabas`** — pares `[inicio, fin)` de cada sílaba **ortográfica**, en orden.
Fin exclusivo. No se solapan.

**`tonicas`** — offsets de las sílabas con acento prosódico. Solo aparecen las
palabras que **tienen acento propio**: `de`, `la`, `que` y demás átonas no
aportan ninguna. Ver el límite conocido más abajo.

**`enlaces`** — sinalefa (fusión de la vocal final de una palabra con la inicial
de la siguiente). Cada entrada es `[offset, opcional]`:

- `offset` — identifica la sílaba **tras la cual** ocurre la fusión.
- `opcional` — `1` si la vocal siguiente es tónica. En ese caso la sinalefa se
  detecta pero **aplicarla o no es decisión de quien lee**: es un recurso
  métrico, no una regla. Con `0`, la tradición la aplica por defecto.

**`terminaciones`** — un offset **por palabra**, en orden: dónde empieza la
terminación que se usa para rimar (la vocal tónica exacta de esa palabra). La
terminación es el resto de la palabra desde ahí.

---

## Dos advertencias que importan

### 1. Las sílabas **no** cubren la línea entera

Los huecos entre tramos son los separadores obvios (espacios, puntuación), pero
también contenido que el motor **descarta a propósito**:

- **Números en cifras** (`3`, `2000`) — no tienen una sola lectura en voz alta
  (¿*tres*? ¿*tercero*?), así que no aportan sílabas.
- **Siglas con puntos** (`S.O.S.`, `EE.UU.`, `a.C.`) — mismo motivo.
- **Ordinales** (`1º`).

En `"son las 3 de la mañana"`, el `3` no aparece en `silabas`.

> **Para reconstruir el verso usá `texto`, nunca la concatenación de los
> tramos.** Lo que se garantiza es que los tramos cubren las letras de cada
> palabra reconocida, en orden y sin solaparse.

### 2. El apóstrofo cae **dentro o fuera** de la sílaba según el caso

El apóstrofo de elisión (`pa'l`, `d'amor`, `to'a`) no es un sonido: el motor lo
ignora al silabear pero lo conserva en los offsets. El resultado es que a veces
queda dentro de un tramo y a veces en el hueco:

| Verso | Sílabas | El apóstrofo |
|---|---|---|
| `pa'l` | `[0,4)` = `"pa'l"` | **dentro** — la palabra es una sola sílaba `/pal/` |
| `to'a` | `[0,2)` = `"to"`, `[3,4)` = `"a"` | **fuera** — cae justo en el corte silábico |

Las dos son correctas. No asumas que un tramo contiene solo letras.

---

## Cómo derivar lo que no está

### Conteo total de sílabas de un verso

```
total = silabas.length
      − (enlaces que decidas aplicar)
      + ajuste por la ley del acento final
```

Es derivable, pero hay **dos reglas que no son obvias**. Sin ellas el resultado
se desvía. Están verificadas: con las dos, la fórmula reproduce el número del
editor en los 94 versos de un álbum real; sin ellas, falla.

**Qué enlaces aplicar.** Los de `opcional: 0` reproducen el conteo métrico
tradicional; los de `opcional: 1` son tu decisión; ignorarlos todos da el conteo
silábico crudo. Pero además:

> **Regla del encadenamiento.** Dos enlaces sobre sílabas **consecutivas** no
> pueden aplicarse los dos. Si el enlace *B* está sobre la sílaba inmediatamente
> siguiente a la del enlace *A*, la palabra que hay entre ambos es monosilábica y
> su única sílaba ya se consumió en la primera fusión: no puede fusionarse otra
> vez hacia adelante.
>
> En `"Solitario, aburrido e inquieto"` hay dos enlaces seguidos (*aburrido·e* y
> *e·inquieto*) y solo **uno** cuenta. Aplicar los dos da 9 en vez de 10.

**El ajuste del acento final** depende de la acentuación de la **última palabra**
del verso: **aguda +1**, **llana 0**, **esdrújula −1**, **sobresdrújula −2**.

Para obtenerla desde el `.cali`: los límites de palabra son los huecos entre
sílabas (dos sílabas consecutivas cuyo `fin` e `inicio` no coinciden). Ubicá
dónde arranca la última palabra y fijate si el último offset de `tonicas` cae
dentro de ella:

- **Sí** → contá cuántas sílabas quedan después de esa tónica: 0 → aguda,
  1 → llana, 2 → esdrújula, 3+ → sobresdrújula.
- **No** → la última palabra es átona, y una átona siempre es monosilábica (ver
  el límite conocido más abajo). Un monosílabo cuenta como **aguda: +1**.

> El segundo caso importa más de lo que parece. En `"todo lo que"` la última
> tónica es `to`, que pertenece a la primera palabra: contar sílabas desde ahí
> daría sobresdrújula (−2) cuando el valor correcto es aguda (+1) — 2 en vez
> de 5.

### Grafo de rimas

Comparando `terminaciones`. Para cada verso, tomá la **última** entrada de
`terminaciones` y cortá `texto` desde ahí: eso es la terminación rimante de la
última palabra. Dos versos riman si sus terminaciones coinciden.

Para rima **consonante** compará el tramo completo. Para **asonante**, quedate
solo con las vocales. Si querés replicar el criterio del editor, normalizá antes
según el dialecto: seseo (`c`/`z` → `s`), yeísmo (`ll` → `y`), `v` → `b`, `h`
muda, y quitá las tildes.

Para rimas **internas**, hacé lo mismo con las terminaciones que no son la
última de su verso.

### Sílabas por palabra, offsets de palabra, nivel letra

Derivables de `silabas` y `texto`: las sílabas de una misma palabra son
contiguas, y un hueco que contenga un separador marca el límite entre palabras.

---

## Verificar que la foto sigue vigente

Cada obra trae `huellas`: un mapa de **id de sección → huella SHA-256 de su
texto**. Hay una por sección, no por aparición.

Para comprobar que el `.cali` corresponde al `.verso` actual:

1. Abrí el `.verso` y tomá el campo `texto` de la sección, **tal cual**, sin
   recortar espacios ni normalizar saltos de línea.
2. Codificalo en **UTF-8**.
3. SHA-256.
4. Hex en minúsculas, con el prefijo `sha256:`.

```
texto     "linea uno\nlinea dos"     ← el string ya sin escapar; el salto es 0x0A
huella    sha256:9d2c3d34a4f29fc2cd08c45ea7341b8a9e3c85196ab1d2264aacfc49f10b1799
```

Si no coincide, el `.verso` cambió después de la foto: regenerala.

---

## Límite conocido: `tonicas` y las palabras átonas

El motor decide la tonicidad con el mismo criterio que usa para la sinalefa, y
ese criterio **solo contempla monosílabos**:

- **Salen átonas** (sin entrada en `tonicas`) las de esta lista cerrada:
  artículos, preposiciones, conjunciones, pronombres clíticos y posesivos —
  `de`, `en`, `y`, `que`, `la`, `mi`, `su`, `se`, `lo`, `nos`… Un monosílabo con
  tilde diacrítica (`él`, `tú`, `sí`) **sí** es tónico.
- **Salen tónicas** todas las polisílabas, **incluidas las átonas de verdad**:
  `para`, `sobre`, `entre`, `porque`, `hacia`, `desde` aparecen en `tonicas`
  aunque prosódicamente no lleven acento.

Si tu consumidor necesita precisión prosódica en esos casos, filtralos por tu
cuenta con tu propia lista.

---

<sub>Verso Editor es software libre bajo GPL-3.0. Este formato no está bajo
ninguna restricción: implementá lectores y escritores con la licencia que
quieras.</sub>
