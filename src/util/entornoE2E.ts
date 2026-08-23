/**
 * Deteccion compartida del modo de pruebas (`?e2e` en la URL): arranca
 * con un album fabricado en memoria, sin autosave ni ninguna llamada a
 * Tauri -- ver flujoAlbum.iniciarAlbumDePrueba. Cualquier flujo que
 * normalmente use un plugin de Tauri (guardar archivo, dialogos nativos)
 * necesita esta misma deteccion para no intentar invocar un puente de
 * Tauri que no existe en `npm run dev` sin backend.
 */
export function esModoE2E(): boolean {
  return new URLSearchParams(window.location.search).has("e2e");
}
