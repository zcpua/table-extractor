import { execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer-core';
import XLSX from 'xlsx';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biaocai-downloads-'));
const shotDir = path.join(os.tmpdir(), 'biaocai-shots');
const artifactDir = process.env.ARTIFACT_DIR || '/opt/cursor/artifacts';
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(downloadDir, { recursive: true });

const DATA_CAPTIONS = [
  '销售明细',
  '分区业绩（万元）',
  '员工名册',
  '数字摘要',
  '订单 A-10086',
  '订单明细',
  '影子库存',
  '归档数据',
  '临时报价',
  '异步到货',
  '供应商',
  '门店库存'
];
const LAYOUT_CAPTIONS = ['顶部导航', '侧栏'];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function startServer() {
  const rootDir = path.join(root, 'test');
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.normalize(path.join(rootDir, rel));
    if (!file.startsWith(rootDir)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end('not found');
        return;
      }
      const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function readClipboard() {
  for (const [cmd, args] of [
    ['xclip', ['-selection', 'clipboard', '-o']],
    ['xsel', ['--clipboard', '--output']]
  ]) {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8' });
    } catch {
      /* try the next tool */
    }
  }
  return '';
}

async function launchBrowser() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biaocai-profile-'));
  fs.mkdirSync(path.join(userDataDir, 'Default'), { recursive: true });
  fs.writeFileSync(
    path.join(userDataDir, 'Default', 'Preferences'),
    JSON.stringify({
      download: {
        default_directory: downloadDir,
        prompt_for_download: false,
        directory_upgrade: true
      },
      savefile: { default_directory: downloadDir },
      intl: { accept_languages: 'zh-CN,zh,en' }
    })
  );
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: false,
    userDataDir,
    pipe: true,
    protocolTimeout: 60000,
    enableExtensions: true,
    downloadBehavior: { policy: 'allow', downloadPath: downloadDir },
    defaultViewport: { width: 1280, height: 900 },
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-popup-blocking',
      '--lang=zh-CN',
      '--window-size=1440,1000'
    ]
  });
  const extensionId = await browser.installExtension(root);
  console.log('installed', extensionId);
  return browser;
}

async function extensionWorker(browser) {
  const target = await browser.waitForTarget(
    (item) => item.type() === 'service_worker' && item.url().startsWith('chrome-extension://'),
    { timeout: 15000 }
  );
  return { worker: await target.worker(), extensionId: new URL(target.url()).host };
}

async function openPopup(browser, page) {
  const extensions = await browser.extensions();
  let ext = null;
  for (const item of extensions.values()) {
    if (item.name === '表格助手 Table Extractor') ext = item;
  }
  assert(ext, '扩展未出现在浏览器中');
  await ext.triggerAction(page);
  const started = Date.now();
  let popup = null;
  while (Date.now() - started < 8000) {
    const pages = await ext.pages();
    popup = pages.find((item) => item.url().includes('popup.html'));
    if (popup) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!popup) {
    const targets = browser.targets().map((item) => item.type() + ' ' + item.url()).join('\n');
    throw new Error('没有打开弹窗。\n' + targets);
  }
  return popup;
}

async function allowDownloads(browser) {
  try {
    const client = await browser.target().createCDPSession();
    await client.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: downloadDir,
      eventsEnabled: true
    });
  } catch (err) {
    console.log('download behavior', String(err).split('\n')[0]);
  }
}

function knownFiles() {
  const found = new Set();
  for (const dir of [downloadDir, path.join(os.homedir(), 'Downloads')]) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) found.add(path.join(dir, name));
  }
  return found;
}

async function waitForNewFile(before, extension, timeout = 12000) {
  const dirs = [downloadDir, path.join(os.homedir(), 'Downloads')];
  const start = Date.now();
  while (Date.now() - start < timeout) {
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (before.has(full) || name.endsWith('.crdownload')) continue;
        if (name.toLowerCase().endsWith(extension)) return full;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const listing = dirs.map((dir) => {
    if (!fs.existsSync(dir)) return dir + ' (missing)';
    return dir + ': ' + fs.readdirSync(dir).join(', ');
  }).join(' | ');
  throw new Error('没有等到 ' + extension + ' 下载。' + listing);
}

async function clickCardAction(popup, caption, action) {
  await popup.waitForFunction((name) => {
    return [...document.querySelectorAll('.card h2')].some((node) => node.textContent === name);
  }, {}, caption);
  const handle = await popup.evaluateHandle((name, act) => {
    const card = [...document.querySelectorAll('.card')].find((node) => {
      return node.querySelector('h2') && node.querySelector('h2').textContent === name;
    });
    return card.querySelector(act.indexOf('save:') === 0
      ? `button[data-save="${act.slice(5)}"]`
      : `button[data-copy="${act}"]`);
  }, caption, action);
  const element = handle.asElement();
  assert(element, '找不到按钮 ' + caption + ' ' + action);
  await element.click();
}

function sheetCell(sheet, value) {
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    if (sheet[address] && sheet[address].v === value) return sheet[address];
  }
  return null;
}

function workbookHtml(file) {
  const book = XLSX.read(fs.readFileSync(file), { type: 'buffer' });
  const sections = book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    const body = rows.map((row) => {
      const cells = row.map((value) => `<td>${escapeHtml(value)}</td>`).join('');
      return `<tr>${cells}</tr>`;
    }).join('');
    return `<h2>${escapeHtml(name)}</h2><table>${body}</table>`;
  }).join('');
  const people = book.Sheets['员工名册'];
  const region = book.Sheets['分区业绩（万元）'];
  const idCell = people && sheetCell(people, '007');
  const amount = region && sheetCell(region, 1280);
  const notes = [
    `文件 ${path.basename(file)}，${fs.statSync(file).size} 字节，${book.SheetNames.length} 个工作表`,
    idCell ? `员工名册中的 007 类型为 ${idCell.t === 's' ? '文本' : idCell.t}` : '未找到 007',
    amount ? `分区业绩中的 1280 类型为 ${amount.t === 'n' ? '数值' : amount.t}` : '未找到 1280'
  ];
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(path.basename(file))}</title>
<style>
  body { margin: 24px; font-family: "WenQuanYi Micro Hei", sans-serif; color: #221c16; background: #fff; }
  h1 { font-size: 20px; }
  h2 { font-size: 15px; margin: 22px 0 8px; }
  table { border-collapse: collapse; margin-bottom: 8px; }
  td { border: 1px solid #d9d0c4; padding: 4px 8px; font-size: 13px; white-space: pre-wrap; }
  .note { color: #9a3412; }
</style></head><body>
<h1>${escapeHtml(path.basename(file))}</h1>
${notes.map((note) => `<p class="note">${escapeHtml(note)}</p>`).join('')}
${sections}
</body></html>`;
}

function csvHtml(file) {
  const bytes = fs.readFileSync(file);
  const bom = [...bytes.subarray(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join(' ');
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(path.basename(file))}</title>
<style>
  body { margin: 24px; font-family: "WenQuanYi Micro Hei", monospace; background: #fff; color: #221c16; }
  pre { white-space: pre-wrap; font-size: 14px; line-height: 1.5; }
  .note { color: #9a3412; }
</style></head><body>
<h1>${escapeHtml(path.basename(file))}</h1>
<p class="note">文件开头字节：${bom}（UTF-8 BOM 应为 ef bb bf），共 ${bytes.length} 字节</p>
<pre>${escapeHtml(text)}</pre>
</body></html>`;
}

const server = await startServer();
const port = server.address().port;
const pageUrl = `http://127.0.0.1:${port}/`;
let browser;
try {
  browser = await launchBrowser();
  await allowDownloads(browser);
  const workerErrors = [];
  const { worker, extensionId } = await extensionWorker(browser);
  worker.on('console', (msg) => {
    if (msg.type() === 'error') workerErrors.push(msg.text());
  });
  console.log('extension', extensionId);

  const context = browser.defaultBrowserContext();
  try {
    await context.overridePermissions(`chrome-extension://${extensionId}`, [
      'clipboard-read',
      'clipboard-write',
      'clipboard-sanitized-write'
    ]);
  } catch (err) {
    console.log('clipboard permission', String(err).split('\n')[0]);
  }

  const page = await browser.newPage();
  await page.goto(pageUrl, { waitUntil: 'networkidle0', timeout: 20000 });
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe');
    return frame && frame.contentDocument && frame.contentDocument.body &&
      frame.contentDocument.body.innerText.includes('青城茶业');
  });
  try {
    await context.overridePermissions(`http://127.0.0.1:${port}`, [
      'clipboard-read',
      'clipboard-write',
      'clipboard-sanitized-write'
    ]);
  } catch (err) {
    console.log('page clipboard', String(err).split('\n')[0]);
  }

  async function hoverIcon(targetPage, selector) {
    const start = Date.now();
    while (Date.now() - start < 8000) {
      await targetPage.keyboard.press('Escape').catch(() => {});
      await targetPage.hover(selector);
      const aligned = await targetPage.evaluate((sel) => {
        const target = document.querySelector(sel);
        const root = document.getElementById('__tp-root')?.shadowRoot;
        const icon = root && root.getElementById('__tp-icon');
        if (!target || !icon || icon.hidden) return false;
        const table = target.getBoundingClientRect();
        const mark = icon.getBoundingClientRect();
        return Math.abs(mark.right - table.right) < 80 && mark.top >= table.top - 24 && mark.top <= table.bottom;
      }, selector);
      if (aligned) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const debug = await targetPage.evaluate((sel) => {
      const target = document.querySelector(sel);
      const root = document.getElementById('__tp-root')?.shadowRoot;
      const icon = root && root.getElementById('__tp-icon');
      if (!target) return 'missing target';
      const table = target.getBoundingClientRect();
      const hit = document.elementFromPoint(table.left + table.width / 2, table.top + Math.min(30, Math.max(table.height / 2, 1)));
      return JSON.stringify({
        table: { w: Math.round(table.width), h: Math.round(table.height), top: Math.round(table.top) },
        icon: icon ? { hidden: icon.hidden, top: Math.round(icon.getBoundingClientRect().top) } : null,
        host: !!document.getElementById('__tp-root'),
        hit: hit ? (hit.id || hit.tagName) + ':' + (hit.innerText || '').replace(/\s+/g, ' ').slice(0, 60) : null
      });
    }, selector);
    throw new Error('悬停后没有出现图标：' + selector + ' ' + debug);
  }

  async function clickUi(targetPage, selector) {
    const ok = await targetPage.evaluate((sel) => {
      const root = document.getElementById('__tp-root')?.shadowRoot;
      const node = root && root.querySelector(sel);
      if (!node) return false;
      node.click();
      return true;
    }, selector);
    assert(ok, '找不到界面元素 ' + selector);
  }

  async function waitUi(targetPage, selector) {
    await targetPage.waitForFunction((sel) => {
      const root = document.getElementById('__tp-root')?.shadowRoot;
      return !!(root && root.querySelector(sel));
    }, {}, selector);
  }

  async function readCopied(targetPage) {
    let text = '';
    try {
      text = await targetPage.evaluate(async () => navigator.clipboard.readText());
    } catch (err) {
      text = '';
    }
    if (!text) text = readClipboard();
    return text || '';
  }

  async function copyMenu(targetPage, id) {
    const before = await targetPage.evaluate(() => {
      const root = document.getElementById('__tp-root')?.shadowRoot;
      const node = root && root.getElementById('__tp-toast');
      return node ? node.dataset.serial || '0' : '0';
    });
    const selector = id === 'quick' ? '#__tp-quick' : `#__tp-menu button[data-copy="${id}"]`;
    await targetPage.evaluate((sel) => {
      const root = document.getElementById('__tp-root')?.shadowRoot;
      const node = root && root.querySelector(sel);
      const menu = root && root.getElementById('__tp-menu');
      if (!node || !menu) return;
      const nodeRect = node.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      if (nodeRect.bottom > menuRect.bottom - 4) menu.scrollTop += nodeRect.bottom - menuRect.bottom + 8;
      if (nodeRect.top < menuRect.top + 4) menu.scrollTop -= menuRect.top - nodeRect.top + 8;
    }, selector);
    await clickUi(targetPage, selector);
    await targetPage.waitForFunction((prev) => {
      const root = document.getElementById('__tp-root')?.shadowRoot;
      const node = root && root.getElementById('__tp-toast');
      return node && !node.hidden && node.dataset.serial !== prev && node.textContent === '已复制';
    }, {}, before);
    return readCopied(targetPage);
  }

  await hoverIcon(page, '#sales');
  await clickUi(page, '#__tp-icon');
  await waitUi(page, '#__tp-menu button[data-copy="tsv"]');
  await page.waitForFunction(() => {
    const root = document.getElementById('__tp-root')?.shadowRoot;
    const quick = root && root.getElementById('__tp-quick');
    return quick && quick.textContent.includes('TSV');
  });
  const order = await page.evaluate(() => {
    const root = document.getElementById('__tp-root').shadowRoot;
    return [...root.querySelectorAll('#__tp-menu .name')].map((node) => node.textContent);
  });
  assert(order[0] === 'Excel' && order[1] === 'Markdown' && order[2] === 'TSV（Excel）', '菜单顺序应为 Excel、Markdown、TSV，实际：' + order.slice(0, 4).join('、'));
  const menuShot = path.join(shotDir, 'hover_menu_icons.png');
  await page.screenshot({ path: menuShot });

  await page.keyboard.press('Escape');
  await page.bringToFront();
  const salesCell = await page.$('#sales tbody td');
  const cellBox = await salesCell.boundingBox();
  await page.mouse.click(cellBox.x + cellBox.width / 2, cellBox.y + cellBox.height / 2, { button: 'right' });
  await new Promise((resolve) => setTimeout(resolve, 600));
  const contextShot = path.join(shotDir, 'context_menu_excel.png');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'x11grab', '-video_size', '1920x1200',
    '-i', process.env.DISPLAY || ':1',
    '-frames:v', '1',
    contextShot
  ]);
  const beforeContextXlsx = knownFiles();
  await worker.evaluate(async () => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab) throw new Error('没有活动标签页');
    await chrome.tabs.sendMessage(tab.id, { type: 'tp-context-action', action: 'tp-xlsx' }, { frameId: 0 });
  });
  const contextXlsx = await waitForNewFile(beforeContextXlsx, '.xlsx');
  const contextBook = XLSX.read(fs.readFileSync(contextXlsx), { type: 'buffer' });
  const contextRows = XLSX.utils.sheet_to_json(contextBook.Sheets[contextBook.SheetNames[0]], { header: 1, raw: false });
  assert(JSON.stringify(contextRows).includes('龙井茶叶'), '右键下载的 Excel 不含龙井茶叶');
  await page.keyboard.press('Escape');

  await clickUi(page, '#__tp-icon');
  await waitUi(page, '#__tp-menu button[data-copy="tsv"]');
  const tsvCopied = await copyMenu(page, 'tsv');
  assert(tsvCopied.includes('日期\t品名') && tsvCopied.includes('龙井茶叶'), 'TSV 剪贴板不对：' + tsvCopied.slice(0, 180));

  const beforeMd = knownFiles();
  await clickUi(page, '#__tp-menu button[data-save="md"]');
  const mdFile = await waitForNewFile(beforeMd, '.md');
  assert(fs.readFileSync(mdFile, 'utf8').includes('| 龙井茶叶 |'), 'Markdown 下载不对');

  const jsonCopied = await copyMenu(page, 'json');
  assert(jsonCopied.includes('"品名"') && jsonCopied.includes('龙井茶叶'), 'JSON 剪贴板不对');
  const sqlCopied = await copyMenu(page, 'sql');
  assert(sqlCopied.includes('INSERT INTO') && sqlCopied.includes('龙井茶叶'), 'SQL 剪贴板不对');
  const pythonCopied = await copyMenu(page, 'python');
  assert(pythonCopied.includes('rows = [') && pythonCopied.includes('龙井茶叶'), 'Python 剪贴板不对');
  const quickCopied = await copyMenu(page, 'quick');
  assert(quickCopied.includes('rows = ['), '一键复制应记住上次的 Python，实际：' + quickCopied.slice(0, 80));

  await hoverIcon(page, '#div-grid');
  await clickUi(page, '#__tp-icon');
  await waitUi(page, '#__tp-menu button[data-copy="yaml"]');
  const yamlCopied = await copyMenu(page, 'yaml');
  assert(yamlCopied.includes('春熙店') && yamlCopied.includes('门店'), 'div 网格 YAML 不对：' + yamlCopied.slice(0, 200));

  await page.keyboard.press('Escape');
  await page.click('#load-ajax');
  await page.waitForFunction(() => document.body.innerText.includes('异步到货'), { timeout: 8000 });
  await page.$eval('#ajax-slot table', (el) => el.scrollIntoView({ block: 'center' }));
  await hoverIcon(page, '#ajax-slot table');
  await clickUi(page, '#__tp-icon');
  await waitUi(page, '#__tp-menu button[data-copy="json"]');
  const ajaxCopied = await copyMenu(page, 'json');
  assert(ajaxCopied.includes('B-19') && ajaxCopied.includes('批次'), '异步表格 JSON 不对：' + ajaxCopied.slice(0, 200));

  const siteShots = [];
  async function checkPublicSite(url, tableSelector, shotName) {
    const site = await browser.newPage();
    const origin = new URL(url).origin;
    try {
      await context.overridePermissions(origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
    } catch (err) {
      console.log('site clipboard', origin, String(err).split('\n')[0]);
    }
    await site.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await site.waitForSelector(tableSelector, { timeout: 20000 });
    await hoverIcon(site, tableSelector);
    await clickUi(site, '#__tp-icon');
    await waitUi(site, '#__tp-menu button[data-copy="tsv"]');
    const shot = path.join(shotDir, shotName);
    await site.screenshot({ path: shot });
    siteShots.push(shot);
    const text = await copyMenu(site, 'tsv');
    assert(text.includes('\t') && text.split(/\r?\n/).length >= 3, url + ' 的 TSV 不对：' + text.slice(0, 180));
    console.log('site', url, text.split(/\r?\n/)[0].slice(0, 100));
    await site.close();
  }

  await checkPublicSite(
    'https://en.wikipedia.org/wiki/List_of_countries_and_dependencies_by_population',
    'table.wikitable',
    'wikipedia_en_hover_menu.png'
  );
  await checkPublicSite(
    'https://zh.wikipedia.org/wiki/ISO_3166-1',
    'table.wikitable',
    'wikipedia_zh_hover_menu.png'
  );

  await page.click('#add-table');
  await page.waitForFunction(() => document.body.innerText.includes('临时报价'));

  const popup = await openPopup(browser, page);
  const popupErrors = [];
  popup.on('pageerror', (err) => popupErrors.push(String(err)));
  popup.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log('popup', msg.type(), msg.text());
  });
  await popup.waitForFunction(() => {
    const text = document.body.innerText;
    return text.includes('销售明细') || text.includes('扫描失败') || text.includes('未发现') || text.includes('无法');
  }, { timeout: 15000 });
  const popupText = await popup.evaluate(() => document.body.innerText);
  fs.writeFileSync('/tmp/biaocai-popup.txt', popupText);
  assert(!popupText.includes('扫描失败'), '弹窗扫描失败：\n' + popupText);
  assert(popupText.includes('销售明细'), '弹窗没有列出表格：\n' + popupText);

  const titles = await popup.$$eval('.card h2', (nodes) => nodes.map((node) => node.textContent));
  console.log('titles', titles.join(' | '));
  for (const caption of DATA_CAPTIONS.concat(LAYOUT_CAPTIONS)) {
    assert(titles.includes(caption), '列表缺少「' + caption + '」');
  }
  assert(!popupText.includes('装饰表格'), '不应列出 role=presentation 的装饰表格');
  assert(titles.indexOf('顶部导航') > titles.indexOf('销售明细'), '布局表应排在数据表之后');
  assert(titles.indexOf('侧栏') > titles.indexOf('归档数据'), '单列表应排在数据表之后');
  const archiveText = await popup.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((node) => node.innerText.includes('归档数据'));
    return card ? card.innerText : '';
  });
  assert(archiveText.includes('隐藏'), '隐藏表应有标记');
  assert(archiveText.includes('HTML'), '归档数据应识别为 HTML');
  const ariaText = await popup.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((node) => node.innerText.includes('员工名册'));
    return card ? card.innerText : '';
  });
  assert(ariaText.includes('ARIA'), '员工名册应识别为 ARIA');
  assert(ariaText.includes('3 行 × 4 列'), '员工名册尺寸应为 3 行 × 4 列，实际：' + ariaText);
  const mergedText = await popup.evaluate(() => {
    const card = [...document.querySelectorAll('.card')].find((node) => node.innerText.includes('分区业绩'));
    return card ? card.innerText : '';
  });
  assert(mergedText.includes('5 行 × 3 列'), '合并单元格表尺寸不对：' + mergedText);
  assert(mergedText.includes('大区'), '预览应包含表头');

  const popupShot = path.join(shotDir, 'popup_hover_toggles.png');
  await popup.screenshot({ path: popupShot });

  await clickCardAction(popup, '员工名册', 'tsv');
  await popup.waitForFunction(() => document.getElementById('toast').textContent.includes('已复制'));
  await new Promise((resolve) => setTimeout(resolve, 200));
  let copied = '';
  try {
    copied = await popup.evaluate(async () => navigator.clipboard.readText());
  } catch (err) {
    copied = '';
    console.log('clipboard read', String(err).split('\n')[0]);
  }
  if (!copied.includes('王芳')) copied = readClipboard();
  assert(copied.includes('王芳'), '复制内容应包含王芳，实际：' + copied.slice(0, 200));
  assert(copied.includes('007'), '复制内容应保留前导零');
  assert(copied.includes('工号\t姓名\t城市\t部门'), '复制内容应为 TSV');
  assert(copied.includes('成都'), '复制内容应包含中文城市');

  const beforeCsv = knownFiles();
  await clickCardAction(popup, '销售明细', 'save:csv');
  const csvFile = await waitForNewFile(beforeCsv, '.csv');
  const csvBytes = fs.readFileSync(csvFile);
  assert(
    csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf,
    'CSV 应以 UTF-8 BOM 开头，实际 ' + [...csvBytes.subarray(0, 3)].join(' ')
  );
  const csvText = csvBytes.toString('utf8');
  assert(csvText.includes('龙井茶叶'), 'CSV 应包含龙井茶叶');
  assert(csvText.includes('普洱茶饼'), 'CSV 应包含普洱茶饼');
  assert(csvText.includes('合计'), 'CSV 应包含合计行');
  console.log('csv', csvFile);

  const beforeRegion = knownFiles();
  await clickCardAction(popup, '分区业绩（万元）', 'save:csv');
  const regionCsv = await waitForNewFile(beforeRegion, '.csv');
  const regionText = fs.readFileSync(regionCsv, 'utf8').replace(/^\uFEFF/, '');
  assert(regionText.includes('华东'), '合并表 CSV 应包含华东');
  assert(regionText.includes('上半年'), '合并表 CSV 应包含上半年');
  assert(regionText.split(/\r?\n/)[0].split(',').length === 3, '合并表应展成 3 列');

  await page.evaluate(() => window.addQuote('实时追加', '陈皮', '8'));
  await popup.waitForSelector('#dirty:not([hidden])', { timeout: 8000 });
  await popup.click('#dirty');
  await popup.waitForFunction(() => document.body.innerText.includes('实时追加'), { timeout: 8000 });

  const beforeXlsx = knownFiles();
  await popup.click('#download-all');
  const xlsxFile = await waitForNewFile(beforeXlsx, '.xlsx');
  const book = XLSX.read(fs.readFileSync(xlsxFile), { type: 'buffer' });
  for (const name of ['销售明细', '员工名册', '分区业绩（万元）', '供应商', '影子库存', '临时报价', '实时追加', '数字摘要', '门店库存', '异步到货']) {
    assert(book.SheetNames.includes(name), '工作簿缺少工作表 ' + name + '，实际：' + book.SheetNames.join('、'));
  }
  const people = book.Sheets['员工名册'];
  const idCell = sheetCell(people, '007');
  assert(idCell && idCell.t === 's' && idCell.v === '007', '007 应作为文本写入 xlsx');
  assert(sheetCell(people, '王芳'), 'xlsx 应包含王芳');
  const amount = sheetCell(book.Sheets['分区业绩（万元）'], 1280);
  assert(amount && amount.t === 'n', '1280 应作为数值写入 xlsx');
  assert(sheetCell(book.Sheets['数字摘要'], '12.5%').t === 's', '百分数应保持文本');
  assert(sheetCell(book.Sheets['供应商'], '青城茶业'), '应包含 iframe 中的供应商');
  assert(sheetCell(book.Sheets['影子库存'], '成都仓'), '应包含 Shadow DOM 表格');
  assert(sheetCell(book.Sheets['数字摘要'], '请于周五前发货\n联系人：周倩'), '应保留单元格换行和中文');
  console.log('xlsx', xlsxFile, book.SheetNames.join(' | '));

  const hoverChecked = await popup.$eval('#hover-global', (node) => node.checked);
  assert(hoverChecked, '悬停图标默认应打开');
  const regionCard = await popup.evaluateHandle(() => {
    return [...document.querySelectorAll('.card')].find((node) => node.innerText.includes('分区业绩'));
  });
  await regionCard.asElement().hover();
  await page.waitForFunction(() => {
    const el = document.querySelector('#regions.__tp-mark');
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.top > 40 && rect.bottom < window.innerHeight;
  }, { timeout: 8000 });
  await hoverIcon(page, '#regions');
  const iconLabel = await page.evaluate(() => {
    return document.getElementById('__tp-root').shadowRoot.getElementById('__tp-icon').getAttribute('aria-label');
  });
  assert(iconLabel.includes('表格'), '悬停图标没有名称');

  const csvView = path.join(shotDir, 'csv-view.html');
  const xlsxView = path.join(shotDir, 'xlsx-view.html');
  fs.writeFileSync(csvView, csvHtml(csvFile));
  fs.writeFileSync(xlsxView, workbookHtml(xlsxFile));
  const view = await browser.newPage();
  await view.setViewport({ width: 1100, height: 900 });
  await view.goto('file://' + csvView);
  const csvShot = path.join(shotDir, 'csv_sales_detail.png');
  await view.screenshot({ path: csvShot, fullPage: true });
  await view.goto('file://' + xlsxView);
  const xlsxShot = path.join(shotDir, 'xlsx_all_sheets.png');
  await view.screenshot({ path: xlsxShot, fullPage: true });

  assert(workerErrors.length === 0, '后台有错误：' + workerErrors.join('\n'));
  assert(popupErrors.length === 0, '弹窗有错误：' + popupErrors.join('\n'));

  fs.mkdirSync(artifactDir, { recursive: true });
  for (const file of [menuShot, contextShot, popupShot].concat(siteShots)) {
    fs.copyFileSync(file, path.join(artifactDir, path.basename(file)));
  }
  console.log('e2e ok');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
