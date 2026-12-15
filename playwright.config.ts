import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
// E2E_URL apunta las pruebas a un despliegue ya publicado (con barra final), p. ej. la URL de Pages.
const REMOTE = process.env.E2E_URL;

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
    baseURL: REMOTE ?? `http://localhost:${PORT}/`,
  },
  webServer: REMOTE
    ? undefined
    : {
        command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
