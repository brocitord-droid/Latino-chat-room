#!/usr/bin/env node
/**
 * Convierte cada juego de /games/<id>/index.html en un único HTML autocontenido
 * (imágenes en base64) y lo guarda como módulo TypeScript en src/games/generated/<id>.ts.
 *
 * Uso: npm run build:games   (ejecútalo cada vez que cambies algo dentro de /games)
 *
 * Además:
 * - Permite que la app pase la configuración sin query string (window.__GAME_QUERY__).
 * - Resuelve las imágenes con nombre dinámico (p. ej. `tok-${p.k}-${i}.webp`) con window.__asset().
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gamesDir = join(root, 'games');
const outDir = join(root, 'src', 'games', 'generated');
mkdirSync(outDir, { recursive: true });

const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
const ASSET = /[A-Za-z0-9_-]+\.(?:webp|jpe?g|png)/g;
const DYNAMIC_ASSET = /[A-Za-z0-9_-]*\$\{[^{}`"'\s]+\}(?:[A-Za-z0-9_-]|\$\{[^{}`"'\s]+\})*\.(?:webp|jpe?g|png)/g;

const games = readdirSync(gamesDir).filter((d) => statSync(join(gamesDir, d)).isDirectory());
// Multijugador compartido por todos los juegos (games/_mp.js).
const MP_JS = readFileSync(join(gamesDir, '_mp.js'), 'utf8');
const ids = [];

for (const id of games) {
  const dir = join(gamesDir, id);
  let html = readFileSync(join(dir, 'index.html'), 'utf8');

  const assets = {};
  for (const file of readdirSync(dir)) {
    const mime = MIME[extname(file).toLowerCase()];
    if (mime) assets[file] = `data:${mime};base64,${readFileSync(join(dir, file)).toString('base64')}`;
  }

  // 1) Nombres dinámicos dentro de template strings → ${__asset(`...`)}
  html = html.replace(DYNAMIC_ASSET, (m) => '${__asset(`' + m + '`)}');
  // 2) Nombres fijos → data URI directo
  html = html.replace(ASSET, (m) => assets[m] ?? m);
  // 3) Configuración inyectada por la app en lugar de location.search
  html = html.split('new URLSearchParams(location.search)').join('new URLSearchParams(window.__GAME_QUERY__||location.search)');

  const boot = `<script>window.__ASSETS__=${JSON.stringify(assets)};window.__asset=function(n){return window.__ASSETS__[n]||n};</script><script>${MP_JS.replace(/<\/script/gi, '<\\/script')}</script>`;
  html = html.replace(/<head>/i, `<head>${boot}`);

  const out = `// ARCHIVO GENERADO por scripts/build-games.mjs a partir de games/${id}/. No lo edites a mano.\n` +
    `/* eslint-disable */\nconst html: string = ${JSON.stringify(html)};\nexport default html;\n`;
  writeFileSync(join(outDir, `${id}.ts`), out);
  ids.push(id);
  console.log(`✔ ${id}: ${(out.length / 1024).toFixed(0)} KB`);
}

const index = `// ARCHIVO GENERADO por scripts/build-games.mjs. No lo edites a mano.\n` +
  ids.map((id) => `import ${id} from './${id}';`).join('\n') +
  `\n\nexport const GAME_HTML: Record<string, string> = { ${ids.join(', ')} };\n`;
writeFileSync(join(outDir, 'index.ts'), index);
console.log(`Listo: ${ids.length} juegos en src/games/generated/`);
