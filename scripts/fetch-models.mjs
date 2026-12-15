// Descarga, una sola vez, los pesos de @imgly/background-removal y los deja en public/imgly/
// para servirlos desde la propia app (nada se pide a un CDN en tiempo de uso).
// Solo baja los trozos que usa el modelo isnet_fp16 y el runtime wasm de CPU.
// Cada trozo se llama por su sha256: se verifica antes de guardarlo. Idempotente.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '1.7.0';
const BASE = `https://staticimgly.com/@imgly/background-removal-data/${VERSION}/dist/`;
const KEYS = [
  '/models/isnet_fp16',
  '/onnxruntime-web/ort-wasm-simd-threaded.wasm',
  '/onnxruntime-web/ort-wasm-simd-threaded.mjs',
];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'imgly');
mkdirSync(outDir, { recursive: true });

async function download(name) {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`HTTP ${res.status} al bajar ${name}`);
  return Buffer.from(await res.arrayBuffer());
}

const manifestText = (await download('resources.json')).toString('utf8');
writeFileSync(join(outDir, 'resources.json'), manifestText);
const manifest = JSON.parse(manifestText);

const chunks = new Map();
for (const key of KEYS) {
  const entry = manifest[key];
  if (!entry) throw new Error(`El manifiesto no trae ${key}`);
  for (const chunk of entry.chunks) chunks.set(chunk.name, chunk);
}

let fetched = 0;
for (const chunk of chunks.values()) {
  const target = join(outDir, chunk.name);
  const expected = chunk.offsets[1] - chunk.offsets[0];
  if (existsSync(target) && statSync(target).size === expected) continue;
  const data = await download(chunk.name);
  const digest = createHash('sha256').update(data).digest('hex');
  if (digest !== chunk.name) throw new Error(`sha256 no coincide en ${chunk.name}`);
  writeFileSync(target, data);
  fetched += 1;
}

const megas = [...chunks.values()].reduce((s, c) => s + (c.offsets[1] - c.offsets[0]), 0) / 1e6;
console.log(`Modelos listos en public/imgly: ${chunks.size} trozos (${megas.toFixed(0)} MB), ${fetched} nuevos.`);
