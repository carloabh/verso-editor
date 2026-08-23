import { defineConfig, devices } from "@playwright/test";

/**
 * Suite de verificacion visual/UI (tests/ui/): corre contra `npm run dev`
 * en un navegador comun, SIN Tauri -- la app arranca con un album de
 * prueba fabricado en memoria via `?e2e` en la URL (ver
 * flujoAlbum.iniciarAlbumDePrueba en src/persistencia/flujoAlbum.ts).
 * No reemplaza a los tests de vitest (motor + utilidades puras): esto es
 * exclusivamente para los flujos de UI end-to-end.
 */
export default defineConfig({
  testDir: "./tests/ui",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:1420",
    trace: "retain-on-failure",
    // El boton de copiar / Ctrl+Shift+C usan navigator.clipboard: sin
    // esto, escribir al portapapeles queda bloqueado por permisos en vez
    // de funcionar via el gesto real del click/tecla de Playwright.
    permissions: ["clipboard-read", "clipboard-write"],
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
