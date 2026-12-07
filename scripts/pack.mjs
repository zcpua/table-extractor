import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const names = ['table-extractor.zip', 'table-extractor-' + manifest.version + '.zip'];

const script = `
import os, zipfile, sys
root = sys.argv[1]
dest = sys.argv[2]
include = ["manifest.json", "popup", "options", "src", "lib", "icons", "fonts"]
def skip(name):
    return name == ".DS_Store" or name.endswith(".map")
with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for name in include:
        full = os.path.join(root, name)
        if os.path.isfile(full):
            zf.write(full, name.replace(os.sep, "/"))
            continue
        for dirpath, dirnames, filenames in os.walk(full):
            dirnames[:] = [item for item in dirnames if item != ".DS_Store"]
            for filename in filenames:
                if skip(filename):
                    continue
                item = os.path.join(dirpath, filename)
                rel = os.path.relpath(item, root).replace(os.sep, "/")
                zf.write(item, rel)
    print("\\n".join(zf.namelist()))
`;

function writeZip(zipPath) {
  const result = spawnSync('python3', ['-c', script, root, zipPath], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || '打包失败');
  }
  return result.stdout;
}

const required = [
  'manifest.json',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'popup/popup.html',
  'options/options.html',
  'src/content.js',
  'fonts/lxgw-wenkai-regular.woff2',
  'fonts/atkinson-hyperlegible-regular.woff2',
  'lib/xlsx.mini.min.js'
];

for (const name of names) {
  const zipPath = path.join(dist, name);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  const listing = writeZip(zipPath);
  for (const item of required) {
    if (!listing.includes(item)) throw new Error(name + ' 缺少 ' + item);
  }
  if (/(^|\n)(test|node_modules|site|store)\//.test(listing)) {
    throw new Error(name + ' 含有不应上传的目录');
  }
  console.log(zipPath);
}
console.log('manifest', manifest.version);
