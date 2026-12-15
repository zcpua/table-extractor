import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import XLSX from 'xlsx';
import TableExtract from '../src/extract.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'test/index.html'), 'utf8');
const iframeHtml = fs.readFileSync(path.join(root, 'test/iframe.html'), 'utf8');

function load(source, url) {
  return new JSDOM(source, {
    url: url || 'http://127.0.0.1:8765/index.html',
    runScripts: 'dangerously'
  });
}

function byCaption(tables, caption) {
  const found = tables.find((table) => table.caption === caption);
  assert.ok(found, '缺少表格：' + caption + '；实际有 ' + tables.map((table) => table.caption).join('、'));
  return found;
}

const dom = load(html);
const collected = TableExtract.collect(dom.window.document);
const ordered = TableExtract.orderTables(collected.map((table, index) => ({ ...table, order: index })));
const captions = ordered.map((table) => table.caption);

assert.deepEqual(captions, [
  '销售明细',
  '分区业绩（万元）',
  '员工名册',
  '数字摘要',
  '订单 A-10086',
  '订单明细',
  '影子库存',
  '归档数据',
  '门店库存',
  '顶部导航',
  '侧栏'
]);
assert.ok(!captions.includes('装饰表格'));

const sales = byCaption(ordered, '销售明细');
assert.equal(sales.kind, 'html');
assert.equal(sales.layout, false);
assert.equal(sales.hidden, false);
assert.deepEqual(sales.rows, [
  ['日期', '品名', '数量', '单价', '金额'],
  ['2024-03-01', '龙井茶叶', '12', '88', '1056'],
  ['2024-03-02', '普洱茶饼', '3', '268', '804'],
  ['2024-03-05', '白瓷茶杯', '20', '36.5', '730'],
  ['合计', '', '35', '', '2590']
]);

const merged = byCaption(ordered, '分区业绩（万元）');
assert.equal(merged.rowCount, 5);
assert.equal(merged.colCount, 3);
assert.equal(merged.headerRowCount, 2);
assert.deepEqual(merged.rows, [
  ['大区', '2024', ''],
  ['', '上半年', '下半年'],
  ['华东', '1280', '1560'],
  ['华南', '980', '1100'],
  ['华北', '860', '905']
]);

const people = byCaption(ordered, '员工名册');
assert.equal(people.kind, 'aria');
assert.deepEqual(people.rows, [
  ['工号', '姓名', '城市', '部门'],
  ['007', '王芳', '成都', '设计'],
  ['018', '李明', '杭州', '销售']
]);

const figures = byCaption(ordered, '数字摘要');
assert.equal(figures.rows[4][1], '007');
assert.equal(figures.rows[5][1], '请于周五前发货\n联系人：周倩');

const order = byCaption(ordered, '订单 A-10086');
assert.deepEqual(order.rows, [
  ['订单号', '明细'],
  ['A-10086', '（嵌套表格）']
]);
assert.ok(!order.rows.flat().includes('茶叶'));
const lines = byCaption(ordered, '订单明细');
assert.deepEqual(lines.rows, [
  ['品名', '数量'],
  ['茶叶', '2'],
  ['茶杯', '4']
]);

const shadow = byCaption(ordered, '影子库存');
assert.equal(shadow.rows[1][0], '成都仓');
assert.equal(shadow.inFrame, false);

const archive = byCaption(ordered, '归档数据');
assert.equal(archive.hidden, true);
assert.equal(archive.layout, false);
assert.equal(archive.rows[1][1], '已封存');

assert.equal(byCaption(ordered, '顶部导航').layout, true);
assert.equal(byCaption(ordered, '侧栏').layout, true);
const stores = byCaption(ordered, '门店库存');
assert.equal(stores.kind, 'div');
assert.equal(stores.layout, false);
assert.deepEqual(stores.rows, [
  ['门店', '城市', '库存'],
  ['春熙店', '成都', '16'],
  ['湖滨店', '杭州', '9'],
  ['宽窄店', '成都', '11']
]);
assert.ok(captions.indexOf('门店库存') > captions.indexOf('归档数据'));
assert.ok(captions.indexOf('门店库存') < captions.indexOf('顶部导航'));
assert.ok(ordered.slice(0, 8).every((table) => !table.layout && table.kind !== 'div'));
assert.ok(ordered.slice(9).every((table) => table.layout));

const peopleJson = JSON.parse(TableExtract.toJSON(people.rows));
assert.equal(peopleJson[0].姓名, '王芳');
assert.equal(peopleJson[0].工号, '007');
assert.equal(peopleJson[1].城市, '杭州');
const sql = TableExtract.toSQL(people.rows, '员工名册');
assert.ok(sql.includes('INSERT INTO "员工名册"'));
assert.ok(sql.includes("'王芳'"));
assert.ok(sql.includes("'007'"));
assert.ok(TableExtract.toPython(people.rows).includes('"王芳"'));
assert.ok(TableExtract.toPandas(people.rows).includes('import pandas as pd'));
assert.ok(TableExtract.toPandas(people.rows).includes('"成都"'));
assert.ok(TableExtract.toYAML(people.rows).includes('姓名: 王芳'));
assert.ok(TableExtract.toLatex(people.rows).includes('\\begin{tabular}'));
assert.ok(TableExtract.toLatex(people.rows).includes('王芳'));
assert.ok(TableExtract.toASCII(people.rows).includes('王芳'));
assert.ok(TableExtract.toASCII(people.rows).includes('|'));
assert.ok(TableExtract.toR(people.rows).includes('data.frame'));
assert.ok(TableExtract.toR(people.rows).includes('王芳'));
assert.ok(TableExtract.toHTML(people.rows).includes('<th>姓名</th>'));
const linkFarm = load('<div><div><a>首页</a></div><div><a>档案</a></div><div><a>联系</a></div></div>');
assert.equal(TableExtract.collect(linkFarm.window.document).length, 0);

const iframeDom = load(iframeHtml, 'http://127.0.0.1:8765/iframe.html');
const suppliers = TableExtract.collect(iframeDom.window.document);
assert.equal(suppliers.length, 1);
assert.equal(suppliers[0].caption, '供应商');
assert.equal(suppliers[0].inFrame, false);
assert.equal(suppliers[0].rows[1][0], '青城茶业');
assert.equal(suppliers[0].rows[1][2], '028-8600111');

const quoteDom = load(`<!DOCTYPE html><table><tr><td>他说"好"\t茶</td><td>第二行
还在</td></tr><tr><td>乙</td><td>2</td></tr></table>`);
const quoted = TableExtract.collect(quoteDom.window.document)[0];
const csv = TableExtract.toCSV(quoted.rows);
assert.equal(csv.charCodeAt(0), 0xFEFF);
assert.ok(csv.includes('"他说""好""\t茶"'));
assert.ok(csv.includes('"第二行\n还在"'));
assert.ok(csv.includes('\r\n'));
const csvBytes = Buffer.from(csv, 'utf8');
assert.deepEqual([...csvBytes.subarray(0, 3)], [0xEF, 0xBB, 0xBF]);

const tsv = TableExtract.toTSV(sales.rows);
assert.ok(tsv.startsWith('日期\t品名\t数量\t单价\t金额\r\n'));
assert.ok(tsv.includes('龙井茶叶'));
assert.ok(!tsv.startsWith('\uFEFF'));

const markdown = TableExtract.toMarkdown(people.rows);
assert.ok(markdown.startsWith('| 工号 | 姓名 | 城市 | 部门 |\n| --- | --- | --- | --- |\n'));
assert.ok(markdown.includes('| 007 | 王芳 | 成都 | 设计 |'));

assert.deepEqual(TableExtract.inferCell('007'), { t: 's', v: '007' });
assert.deepEqual(TableExtract.inferCell('018'), { t: 's', v: '018' });
assert.deepEqual(TableExtract.inferCell('-320'), { t: 'n', v: -320 });
assert.deepEqual(TableExtract.inferCell('12.5%'), { t: 's', v: '12.5%' });
assert.deepEqual(TableExtract.inferCell('1234567.89'), { t: 'n', v: 1234567.89 });
assert.deepEqual(TableExtract.inferCell('028-8600111'), { t: 's', v: '028-8600111' });

const bytes = TableExtract.toWorkbookArray(ordered.concat(suppliers), XLSX);
const book = XLSX.read(Buffer.from(bytes), { type: 'buffer' });
assert.ok(book.SheetNames.includes('销售明细'));
assert.ok(book.SheetNames.includes('员工名册'));
assert.ok(book.SheetNames.includes('分区业绩（万元）'));
assert.ok(book.SheetNames.includes('供应商'));

function cellByValue(sheet, value) {
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    if (sheet[address].v === value) return sheet[address];
  }
  return null;
}

const peopleSheet = book.Sheets['员工名册'];
const idCell = cellByValue(peopleSheet, '007');
assert.ok(idCell, 'xlsx 中应保留 007');
assert.equal(idCell.t, 's');
assert.equal(cellByValue(peopleSheet, '王芳').v, '王芳');
assert.equal(cellByValue(book.Sheets['分区业绩（万元）'], 1280).t, 'n');
assert.equal(cellByValue(book.Sheets['数字摘要'], '12.5%').t, 's');
assert.equal(cellByValue(book.Sheets['数字摘要'], -320).t, 'n');
assert.ok(String(cellByValue(book.Sheets['数字摘要'], '请于周五前发货\n联系人：周倩').v).includes('周倩'));
assert.equal(cellByValue(book.Sheets['影子库存'], '成都仓').v, '成都仓');
assert.equal(cellByValue(book.Sheets['供应商'], '青城茶业').v, '青城茶业');

const bomb = load('<table><tr><th rowspan="80">大</th><th colspan="99999">宽</th></tr><tr><td>余</td><td>1</td></tr></table>');
const wide = TableExtract.collect(bomb.window.document)[0];
assert.ok(wide.colCount <= 200);
assert.equal(wide.rowCount, 2);
assert.equal(wide.rows[0][0], '大');
assert.equal(wide.rows[0][1], '宽');
assert.equal(wide.rows[1][0], '');
assert.equal(wide.rows[1][1], '余');
assert.equal(wide.rows[1][2], '1');

const framed = TableExtract.presentFrames([
  { frameId: 0, tables: [{ caption: '布局', rows: [['只有']], rowCount: 1, colCount: 1, layout: true, localId: 0 }] },
  { frameId: 7, tables: [{ caption: '供应商', rows: [['名称'], ['青城']], rowCount: 2, colCount: 1, layout: false, localId: 0 }] }
]);
assert.deepEqual(framed.map((table) => table.caption), ['供应商', '布局']);
assert.equal(framed[0].frameId, 7);

const xlsxPath = path.join(root, 'lib/xlsx.mini.min.js');
const xlsxSource = fs.readFileSync(xlsxPath, 'utf8');
const vendorDom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only' });
vendorDom.window.eval(xlsxSource);
assert.equal(typeof vendorDom.window.XLSX.write, 'function');
vendorDom.window.eval(xlsxSource);
assert.equal(vendorDom.window.XLSX.version, '0.18.5');
const round = vendorDom.window.XLSX.write(
  (() => {
    const wb = vendorDom.window.XLSX.utils.book_new();
    const ws = vendorDom.window.XLSX.utils.aoa_to_sheet([['城市'], ['北京']]);
    vendorDom.window.XLSX.utils.book_append_sheet(wb, ws, '表');
    return wb;
  })(),
  { bookType: 'xlsx', type: 'array' }
);
const roundBook = XLSX.read(Buffer.from(round), { type: 'buffer' });
assert.deepEqual(XLSX.utils.sheet_to_json(roundBook.Sheets['表'], { header: 1 }), [['城市'], ['北京']]);

globalThis.XLSX = XLSX;
const bare = TableExtract.toWorkbookArray([{ caption: '回归', rows: [['甲'], ['乙']] }]);
const bareBook = XLSX.read(Buffer.from(bare), { type: 'buffer' });
assert.deepEqual(XLSX.utils.sheet_to_json(bareBook.Sheets['回归'], { header: 1 }), [['甲'], ['乙']]);

assert.deepEqual(TableExtract.FORMATS.slice(0, 4).map((format) => format.id), ['xlsx', 'md', 'tsv', 'csv']);

const custom = TableExtract.normalizeFormatPrefs([
  { id: 'csv', enabled: true },
  { id: 'xlsx', enabled: false },
  { id: 'md', enabled: true },
  { id: 'nope', enabled: true },
  { id: 'csv', enabled: false }
]);
assert.deepEqual(custom.slice(0, 3).map((item) => item.id), ['csv', 'xlsx', 'md']);
assert.equal(custom.find((item) => item.id === 'csv').enabled, true);
assert.equal(custom.find((item) => item.id === 'xlsx').enabled, false);
assert.equal(custom.length, TableExtract.FORMATS.length);
assert.deepEqual(TableExtract.visibleFormats(custom).slice(0, 2).map((format) => format.id), ['csv', 'md']);
assert.equal(TableExtract.resolveQuickFormat('md', custom).id, 'md');
const onlyCsv = TableExtract.normalizeFormatPrefs(TableExtract.FORMATS.map((format) => ({
  id: format.id,
  enabled: format.id === 'csv'
})));
assert.deepEqual(TableExtract.visibleFormats(onlyCsv).map((format) => format.id), ['csv']);
assert.equal(TableExtract.resolveQuickFormat('tsv', onlyCsv).id, 'csv');
const none = TableExtract.normalizeFormatPrefs(TableExtract.FORMATS.map((format) => ({ id: format.id, enabled: false })));
assert.equal(none.filter((item) => item.enabled).length, 1);
assert.equal(TableExtract.resolveQuickFormat('missing', null).id, 'xlsx');
assert.ok(TableExtract.ICONS.copy.includes('<svg'));
assert.ok(TableExtract.ICONS.download.includes('<svg'));

const optionsDom = new JSDOM(
  '<!DOCTYPE html><html><body>' +
    '<p id="count"></p><ol id="list"></ol><p id="status"></p><button id="reset" type="button"></button>' +
  '</body></html>',
  { runScripts: 'dangerously', url: 'http://127.0.0.1/options/options.html' }
);
const optionsStore = {};
optionsDom.window.TableExtract = TableExtract;
optionsDom.window.chrome = {
  storage: {
    local: {
      get(defaults, cb) {
        const result = {
          formatPrefs: Object.prototype.hasOwnProperty.call(optionsStore, 'formatPrefs')
            ? optionsStore.formatPrefs
            : defaults.formatPrefs
        };
        cb(result);
      },
      set(items) {
        Object.assign(optionsStore, items);
        return Promise.resolve();
      }
    }
  }
};
const optionsScript = optionsDom.window.document.createElement('script');
optionsScript.textContent = fs.readFileSync(path.join(root, 'options/options.js'), 'utf8');
optionsDom.window.document.body.appendChild(optionsScript);
const optionsDoc = optionsDom.window.document;
const optionsList = optionsDoc.getElementById('list');
assert.equal(optionsList.children.length, TableExtract.FORMATS.length);
const optionButtons = [...optionsList.querySelectorAll('button')];
assert.ok(optionButtons.length > 0);
assert.ok(optionButtons.every((button) => button.querySelector('svg') && button.textContent.trim() === ''));
assert.ok(!optionsList.textContent.includes('拖'));
assert.ok(![...optionsList.querySelectorAll('button')].some((button) => button.textContent.includes('上') || button.textContent.includes('下')));
const excelRow = optionsList.querySelector('li[data-id="xlsx"]');
assert.equal(excelRow.querySelector('.name').textContent, 'Excel');
assert.equal(excelRow.querySelector('.handle').getAttribute('aria-label'), '拖动 Excel');
assert.equal(excelRow.querySelector('.handle').title, '拖动排序');
assert.equal(excelRow.querySelector('[data-move="up"]').getAttribute('aria-label'), '上移 Excel');
assert.equal(excelRow.querySelector('[data-move="up"]').title, '上移');
assert.equal(excelRow.querySelector('[data-move="down"]').title, '下移');
assert.equal(excelRow.querySelector('[data-move="up"]').disabled, true);
assert.equal(optionsList.lastElementChild.querySelector('[data-move="down"]').disabled, true);
assert.equal(optionsDoc.getElementById('count').textContent, '全部显示');

excelRow.querySelector('[data-move="down"]').click();
assert.equal(optionsList.children[0].dataset.id, 'md');
assert.equal(optionsList.children[1].dataset.id, 'xlsx');
assert.equal(optionsDoc.getElementById('status').textContent, '已保存。');
assert.equal(optionsStore.formatPrefs[0].id, 'md');

const markdownBox = optionsList.querySelector('li[data-id="md"] input');
markdownBox.checked = false;
markdownBox.dispatchEvent(new optionsDom.window.Event('change', { bubbles: true }));
assert.equal(optionsList.querySelector('li[data-id="md"]').classList.contains('off'), true);
assert.equal(optionsDoc.getElementById('count').textContent, '已显示 12 / 13');
assert.equal(optionsStore.formatPrefs.find((item) => item.id === 'md').enabled, false);

TableExtract.FORMATS.forEach((format) => {
  if (format.id === 'xlsx') return;
  const box = optionsList.querySelector('li[data-id="' + format.id + '"] input');
  if (!box.checked) return;
  box.checked = false;
  box.dispatchEvent(new optionsDom.window.Event('change', { bubbles: true }));
});
const lastBox = optionsList.querySelector('li[data-id="xlsx"] input');
lastBox.checked = false;
lastBox.dispatchEvent(new optionsDom.window.Event('change', { bubbles: true }));
assert.equal(optionsDoc.getElementById('status').textContent, '至少保留一种格式。');
assert.equal(optionsList.querySelector('li[data-id="xlsx"] input').checked, true);
assert.equal(optionsStore.formatPrefs.find((item) => item.id === 'xlsx').enabled, true);

optionsDoc.getElementById('reset').click();
assert.equal(optionsDoc.getElementById('status').textContent, '已恢复默认顺序。');
assert.deepEqual(optionsStore.formatPrefs.map((item) => item.id), TableExtract.FORMATS.map((format) => format.id));
assert.ok(optionsStore.formatPrefs.every((item) => item.enabled));
assert.equal(optionsList.children[0].dataset.id, 'xlsx');
assert.equal(optionsDoc.getElementById('count').textContent, '全部显示');

console.log('unit ok', captions.length, 'tables;', book.SheetNames.length, 'sheets');
