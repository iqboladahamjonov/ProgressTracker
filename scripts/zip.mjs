// Packages apps/extension/dist into progress-tracker-<version>.zip for the Chrome Web Store.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'apps', 'extension', 'dist');
const EXCLUDE = [/\.map$/, /(^|\/)\./, /\.test\./, /store-icon-128\.png$/];

let manifest;
try {
  manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
} catch {
  console.error('dist/manifest.json not found — run `pnpm build` first.');
  process.exit(1);
}

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(dist, full).split(sep).join('/');
    if (statSync(full).isDirectory()) walk(full);
    else if (!EXCLUDE.some((re) => re.test(rel))) files[rel] = readFileSync(full);
  }
})(dist);

const out = join(root, `progress-tracker-${manifest.version}.zip`);
writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`${relative(root, out)}  (${Object.keys(files).length} files)`);
