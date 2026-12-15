import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

// Pruebas contra el build de producción (el mismo que se despliega), en un Pixel 7 emulado.
// Usa el Edge instalado en el sistema: no se descargan navegadores.
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'artifacts/test-results',
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    channel: 'msedge',
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
