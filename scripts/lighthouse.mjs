// Lighthouse móvil y escritorio contra el build (dist/). Usa el Edge del sistema.
// Uso: npm run build && npm run lighthouse
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 4174;
const DEBUG_PORT = 9223;
const URL_APP = `http://localhost:${PORT}/`;
const CHROME = process.env.CHROME_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const MINIMOS = { performance: 0.9, accessibility: 0.95, 'best-practices': 0.9 };

mkdirSync('artifacts/lighthouse', { recursive: true });
const perfil = mkdtempSync(join(tmpdir(), 'armario-lh-'));

const servidor = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});
// Se lanza el navegador a mano (perfil temporal) y Lighthouse se conecta por su puerto de depuración.
const navegador = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${perfil}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function esperar(url, nombre) {
  for (let i = 0; i < 75; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* aún arrancando */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${nombre} no arrancó`);
}

let fallo = false;
try {
  await esperar(URL_APP, 'El servidor de preview');
  await esperar(`http://127.0.0.1:${DEBUG_PORT}/json/version`, 'El navegador');
  for (const factor of ['mobile', 'desktop']) {
    const salida = `artifacts/lighthouse/${factor}.json`;
    const args = [
      'node_modules/lighthouse/cli/index.js',
      URL_APP,
      `--port=${DEBUG_PORT}`,
      '--output=json',
      `--output-path=${salida}`,
      '--only-categories=performance,accessibility,best-practices,seo',
      '--quiet',
    ];
    if (factor === 'desktop') args.push('--preset=desktop');
    const r = spawnSync(process.execPath, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    if (r.status !== 0) throw new Error(`Lighthouse ${factor} terminó con código ${r.status}`);
    const { categories } = JSON.parse(readFileSync(salida, 'utf8'));
    const linea = Object.entries(categories)
      .map(([id, c]) => `${id} ${Math.round(c.score * 100)}`)
      .join(' · ');
    console.log(`${factor}: ${linea}`);
    for (const [id, min] of Object.entries(MINIMOS)) {
      if (categories[id].score < min) {
        console.error(`  ${factor}: ${id} por debajo de ${min * 100}`);
        fallo = true;
      }
    }
  }
} finally {
  navegador.kill();
  servidor.kill();
  try {
    rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    /* el perfil temporal se limpia solo con el tiempo */
  }
}
process.exit(fallo ? 1 : 0);
