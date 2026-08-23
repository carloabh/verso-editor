/** Corpus de validacion cruzada: >= 200 palabras espanolas variadas.
 * Organizado por categoria para que la cobertura sea deliberada, no
 * casual. Usado solo por validacionCruzada.test.ts (no importa nada del
 * motor ni de silabeador-ts). */

export const AGUDAS_SIN_TILDE = [
  "amor", "reloj", "feliz", "capaz", "papel", "hotel", "animal", "usted",
  "verdad", "ciudad", "libertad", "juventud", "salud", "actor", "color",
  "calor", "dolor", "temor", "favor", "sabor", "fusil", "sutil", "hostil",
  "audaz", "veraz", "eficaz", "atroz", "feroz", "arroz", "aquel", "control",
];

export const AGUDAS_CON_TILDE = [
  "café", "sofá", "papá", "mamá", "jamás", "además", "detrás", "atrás",
  "corazón", "canción", "razón", "avión", "camión", "según", "también",
  "compás", "revés", "francés", "inglés", "interés", "acción", "nación",
  "estación", "situación", "reunión", "opinión", "región", "cajón", "colchón",
  "salón",
];

export const LLANAS_SIN_TILDE = [
  "casa", "mesa", "silla", "puerta", "ventana", "camino", "trabajo", "libro",
  "mundo", "tiempo", "cosa", "vida", "forma", "parte", "grupo", "estado",
  "sistema", "problema", "programa", "momento", "gente", "mano", "ojo",
  "agua", "fuego", "tierra", "aire", "sangre", "carne", "leche", "pan",
];

export const LLANAS_CON_TILDE = [
  "árbol", "lápiz", "fútbol", "azúcar", "cárcel", "débil", "difícil",
  "fácil", "móvil", "útil", "césped", "álbum", "carácter", "huésped",
  "mártir", "récord", "túnel", "ángel", "cráter", "líder", "báscula",
  "cráneo", "hábil", "dócil", "estéril", "frágil", "ágil", "versátil",
  "volátil", "réptil",
];

export const ESDRUJULAS = [
  "música", "teléfono", "pájaro", "sábado", "número", "público", "único",
  "médico", "rápido", "lógica", "física", "química", "página", "máquina",
  "análisis", "parálisis", "período", "área", "línea", "océano", "cámara",
  "límite", "próximo", "último", "íntimo", "célebre", "miércoles", "brújula",
  "cápsula", "espárrago", "tímido", "límpido", "sílaba", "cómodo", "tráfico",
  "hipótesis", "síntesis", "católico", "histórico", "económico",
];

export const SOBRESDRUJULAS = [
  "dígamelo", "cómpramelo", "entrégaselo", "explícamelo", "cuéntaselo",
  "tráemelo", "llévaselo", "devuélvemelo", "pídeselo", "cómetelo",
];

export const CON_DIPTONGO = [
  "viento", "cielo", "cuatro", "ciudad", "aire", "causa", "agua", "bien",
  "fuego", "puerta", "nueve", "siete", "tiempo", "cuento", "abuelo",
  "cuidado", "diario", "novia", "farmacia", "gracia", "estudio", "cambio",
  "premio", "edificio", "espacio", "ciencia", "paciencia", "familia",
  "historia", "materia", "cuerpo", "fuerte", "suerte", "muerte", "vieja",
  "nueva", "buey", "ley", "rey", "hoy",
];

export const CON_HIATO = [
  "caos", "poeta", "línea", "país", "día", "baúl", "oído", "raíz",
  "actúo", "continúa", "increíble", "maíz", "leído", "creía", "reía",
  "traía", "veía", "fingía", "prometía", "sonreía", "vacío", "tío",
  "río", "frío", "mío", "ateo", "correa", "idea", "aldea", "cacao",
  "faraón", "aorta", "aeropuerto", "toalla", "real", "leal", "ideal",
  "teatro", "peor", "héroe",
];

export const OTRAS = [
  "gato", "perro", "flor", "sol", "luna", "cielo", "mar", "playa", "árbol",
  "montaña", "río", "bosque", "camino", "puente", "estrella", "noche",
  "día", "sombra", "luz", "silencio", "canción", "verso", "poema", "letra",
  "voz", "melodía", "ritmo", "guitarra", "piano", "tambor", "danza",
  "sueño", "recuerdo", "esperanza", "alegría", "tristeza", "nostalgia",
  "pasión", "ternura", "abrazo", "beso", "mirada", "sonrisa", "lágrima",
  "corazón", "alma", "espíritu", "destino", "camino", "viaje", "hogar",
  "familia", "amistad", "libertad", "justicia", "verdad", "belleza",
];

export const CORPUS = [
  ...AGUDAS_SIN_TILDE,
  ...AGUDAS_CON_TILDE,
  ...LLANAS_SIN_TILDE,
  ...LLANAS_CON_TILDE,
  ...ESDRUJULAS,
  ...SOBRESDRUJULAS,
  ...CON_DIPTONGO,
  ...CON_HIATO,
  ...OTRAS,
];
