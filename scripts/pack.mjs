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
  ['-r', zipPath, 'manifest.json', 'popup', 'src', 'lib', 'icons', 'fonts', '-x', '*.map', '-x', '*/.DS_Store'],
  { cwd: root, stdio: 'inherit' }
);
const listing = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const required = [
  'manifest.json',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'popup/popup.html',
  'src/content.js',
  'fonts/lxgw-wenkai-regular.woff2',
  'fonts/atkinson-hyperlegible-regular.woff2',
  'lib/xlsx.mini.min.js'
];
for (const name of required) {
  if (!listing.includes(name)) throw new Error('zip 缺少 ' + name);
}
if (/(^|\s)(test|node_modules|site|store)\//m.test(listing)) {
  throw new Error('zip 含有不应上传的目录');
}
console.log(zipPath);
console.log('manifest', manifest.version);
