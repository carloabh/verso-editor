import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // Solo los tests puros de src/ (motor + utilidades). La suite de
    // Playwright vive en tests/ui/ (*.spec.ts) y corre aparte, via
    // `npm run test:ui` -- nada que ver con vitest.
    include: ["src/**/*.test.ts"],
  },
});
