# Créditos y atribuciones

Verso Editor se publica bajo **GPL-3.0-only** (ver [LICENSE](LICENSE)). Este
archivo reconoce el trabajo de terceros que hace posible el proyecto y detalla
las obligaciones de licencia que lo acompañan.

---

## Conocimiento lingüístico

### Rantanplan — LINHD POSTDATA Project

- Repositorio: <https://github.com/linhd-postdata/rantanplan>
- Licencia: **Apache License 2.0** — Copyright (c) 2019, LINHD POSTDATA Project
- Proyecto POSTDATA: <https://postdata.linhd.uned.es/>

El módulo de rimas de Verso Editor (`src/motor/rimas.ts`) **replica decisiones
de diseño** de `src/rantanplan/rhymes.py`, en particular el criterio de
extracción de la terminación rimante a partir de la sílaba tónica y la lista de
homófonos (`HOMOPHONES`). El código es una reimplementación independiente en
TypeScript, no una traducción literal, pero la deuda intelectual es directa y se
reconoce como tal.

**Cambios respecto del original** (declarados según el §4 de Apache-2.0, y
documentados en detalle en la cabecera de `src/motor/rimas.ts`):

- Se añadió la normalización por **seseo** (`c`/`z` → `s`), que Rantanplan no
  incluye en su lista de homófonos. Es la única normalización de esa lista que
  no proviene de Rantanplan.
- El tratamiento de la **`h` muda** es más amplio: se ignora en cualquier
  posición, no solo en las que contempla el original.
- La detección de la tónica parte del análisis silábico propio del motor, que ya
  conoce la posición del acento, en vez de derivarla como hace Rantanplan.

Apache-2.0 es compatible con GPL-3.0: permite incorporar el trabajo derivado a
un proyecto GPL-3.0, y el resultado queda bajo GPL-3.0. La dirección inversa no
es posible. Esta es una de las razones por las que el proyecto es GPL-**3**.0 y
no GPL-2.0.

### silabeador-ts

- Repositorio: <https://github.com/fsanzl/silabeador> (puerto a TypeScript)
- Licencia: **LGPL-2.1-or-later**

Se usa **exclusivamente como referencia de contraste en tests**
(`src/motor/validacionCruzada.test.ts`): el silabeador propio se valida verso a
verso contra él. **No forma parte del binario distribuido** — es una
`devDependency` y no aparece en el bundle de producción.

> Nota para quien contribuya: si alguna vez se importa `silabeador-ts` desde
> código de producción, la situación de licencias cambia y habría que cumplir
> las obligaciones de LGPL. Hoy no aplica.

---

## Tipografías embebidas

Todas bajo **SIL Open Font License 1.1** (<https://scripts.sil.org/OFL>), que
permite embeberlas en la aplicación y en los PDF que genera. Los archivos de
licencia completos viven en [`src/assets/fuentes/`](src/assets/fuentes/).

| Tipografía | Copyright | Uso en la app |
|---|---|---|
| **EB Garamond** | 2010–2017 Georg Duffner, Octavio Pardo | Tema *Clásico* (por defecto) del libro |
| **Crimson Pro** | 2018 The Crimson Text Project Authors | Tema *Sereno*; cuerpo del tema *Contemporáneo* |
| **Cormorant Garamond** | 2016 The Cormorant Project Authors | Títulos del tema *Contemporáneo* |
| **Courier Prime** | 2015 The Courier Prime Project Authors | Edición de estudio (fija) |

---

## Bibliotecas

| Proyecto | Licencia | Para qué |
|---|---|---|
| [Tauri](https://tauri.app/) | Apache-2.0 OR MIT | Empaquetado de escritorio y puente con el sistema |
| [CodeMirror 6](https://codemirror.net/) | MIT | Editor de texto (métrica y rimas en vivo se dibujan sobre él) |
| [Paged.js](https://pagedjs.org/) | MIT | Paginación CSS Paged Media para el libro PDF |
| [Vite](https://vite.dev/) | MIT | Build del frontend |
| [Vitest](https://vitest.dev/) · [Playwright](https://playwright.dev/) | MIT · Apache-2.0 | Tests unitarios y de interfaz |

### Auditoría de licencias

Revisada antes de publicar, sobre la totalidad del árbol de dependencias:

- **75 crates de Rust enlazados en el binario** — todos MIT, Apache-2.0, Zlib o
  0BSD (o combinaciones duales). Ninguno con copyleft; ninguno sin licencia
  declarada.
- **188 crates solo de build-time** (no se distribuyen) — incluyen MPL-2.0 y
  BSD-3-Clause, igualmente compatibles.
- **88 paquetes npm** — MIT, ISC, Apache-2.0, BSD-3-Clause y CC0-1.0. La única
  con copyleft es `silabeador-ts`, que no se distribuye (ver arriba).

`tao` (la capa de ventanas bajo Tauri) es **Apache-2.0 sin alternativa MIT**.
Apache-2.0 es compatible con GPL-3.0 pero **no** con GPL-2.0, lo que confirma
GPL-3.0 como la única versión viable de la licencia para este proyecto.

---

## Sobre tus canciones

La licencia GPL-3.0 cubre **el código de Verso Editor**, no lo que escribas con
él. Las letras, poemas y libros que produzcas son enteramente tuyos: el proyecto
no reclama ningún derecho sobre ellos.
