import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const source = require.resolve('xlsx/dist/xlsx.mini.min.js');
const license = path.join(path.dirname(source), 'LICENSE');
const original = fs.readFileSync(source, 'utf8');

const wrapped = `/* SheetJS Community Edition 0.18.5 — Apache-2.0. Bundled locally; do not load from a CDN. */
(function () {
  if (typeof globalThis !== 'undefined' && globalThis.XLSX && globalThis.XLSX.utils && globalThis.XLSX.write) return;
  ${original}
  if (typeof globalThis !== 'undefined' && typeof window !== 'undefined' && window.XLSX && !globalThis.XLSX) {
    globalThis.XLSX = window.XLSX;
  }
})();
`;

fs.mkdirSync(path.join(root, 'lib'), { recursive: true });
fs.writeFileSync(path.join(root, 'lib', 'xlsx.mini.min.js'), wrapped);
fs.copyFileSync(license, path.join(root, 'lib', 'xlsx.LICENSE'));
console.log('vendored', source, '-> lib/xlsx.mini.min.js');
