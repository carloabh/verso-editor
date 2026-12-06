/*
 * Service worker de la version web de Verso: que la app abra sin conexion.
 *
 * Con conexion se usa siempre la red (asi se ve la version recien
 * desplegada) y se guarda una copia; sin conexion, la copia. La API no
 * pasa por aca: los datos los maneja la app (IndexedDB + sincronizacion).
 */
const CACHE = "verso-app";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  evento.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const respuesta = await fetch(pedido);
        if (respuesta.ok) await cache.put(pedido, respuesta.clone());
        return respuesta;
      } catch (error) {
        // La app es de una sola pagina: cualquier navegacion sin red abre "/".
        const copia = (await cache.match(pedido)) ?? (pedido.mode === "navigate" ? await cache.match("/") : undefined);
        if (copia) return copia;
        throw error;
      }
    })()
  );
});
