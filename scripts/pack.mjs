import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const zipPath = path.join(dist, 'biaocai.zip');
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
execFileSync(
  'zip',
  ['-r', zipPath, 'manifest.json', 'popup', 'src', 'lib', 'icons', '-x', '*.map', '-x', '*/.DS_Store'],
  { cwd: root, stdio: 'inherit' }
);
console.log(zipPath);
