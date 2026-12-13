# 表格助手

[English](#english)

表格助手（Table Extractor）是一个 Manifest V3 浏览器扩展，面向 **Chrome**。鼠标停在网页表格上会出现一个小图标，点开就能在本机复制或下载。不跳转到别的网站，没有广告，也没有统计。所有格式都在浏览器里生成。

v1.4.0 已上架 [Chrome 网上应用店](https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm)，也已发布在 [GitHub Releases](https://github.com/zcpua/table-extractor/releases)。源码：<https://github.com/zcpua/table-extractor>。产品站：<https://table.calvino.top/>。商店材料在 `store/`。

## 能识别什么

- 普通 HTML `<table>`，包含 `thead`、`tbody`、`tfoot`
- `rowspan` / `colspan`：拉成对齐的网格，值留在左上角，被合并覆盖的格子留空，避免同一数字被加两次
- 嵌套表格：内层单独成表；外层对应单元格写成「（嵌套表格）」，不再重复内层文字
- ARIA 网格：`role="table"` / `role="grid"`，以及 `row`、`cell`、`gridcell`、`columnheader`、`rowheader`，含 `aria-rowspan`、`aria-colspan`、`aria-colindex`
- 开放的 Shadow DOM
- 同源或跨域 iframe（内容脚本会进入每个框架）
- 没有 `<table>`、也没有 ARIA 角色的 div / 列表网格：同一层里重复出现、子元素结构一致的块，会当成「网格」，排在真正的表格后面
- 页面稍后才插入的表格（包括异步请求插进来的）会自动纳入，不用先打开弹窗

只有一行或只有一列、又没有表头的表格，会当成布局表排到列表末尾。`role="presentation"` 和 `role="none"` 的表格会跳过。

## 悬停即可复制

安装后，任意普通网页上的表格都会带悬停图标，不用先点工具栏。图标画在独立的 Shadow DOM 里，盖在页面上，不改表格布局，也不吃网页自己的样式。

点图标打开菜单：

- 点格式名称或剪贴板图标会立刻复制，并提示「已复制」
- 同一行的向下箭头把该格式存成文件
- 最上面的「一键复制」使用上次用过的格式（默认是 TSV）

默认顺序是 Excel、Markdown，然后 TSV、CSV、JSON、HTML、SQL INSERT、LaTeX、Python 列表、pandas、YAML、ASCII 表格、R `data.frame`。弹窗里每张表用同样的顺序和图标。在弹窗里点「选择格式和顺序」，或打开扩展的选项页，可以勾选要显示的格式并上下移动或拖动排序。至少保留一种。如果「一键复制」记住的格式被关掉，它会改用当前列表里的第一种。

点 Excel 的名称或复制图标时，复制的是 HTML 表格，Excel 可以按表格粘贴；`.xlsx` 文件用下载图标。生成库是随扩展打包的 [SheetJS Community Edition 0.18.5](https://git.sheetjs.com/sheetjs/sheetjs)（Apache-2.0），不从网络加载。

纯数字写成 Excel 数值。前导零（如 `007`）、百分号和电话号码保持文本。

在表格里右键，浏览器菜单会直接出现「下载表格为 Excel」，下载光标下的那一张表。Chrome 在扩展注册了多个菜单项时会把它们收进以扩展名为标题的子菜单，所以右键只保留这一项；其余格式在悬停菜单里。右键下载不随悬停图标的开关消失。

弹窗里可以关掉全部网站的悬停图标，也可以只暂停当前网站。列表、描红滚动和「全部下载」仍在弹窗里。

清单里建议的快捷键是 `Ctrl+Shift+Y`（macOS 为 `Command+Shift+Y`）。如果按下没有反应，到 `chrome://extensions/shortcuts` 里确认已经绑定。

## 权限

| 权限 | 用途 |
| --- | --- |
| 所有网站（内容脚本） | 不打开弹窗也能在表格上显示图标，并跟上后来出现的表格 |
| `contextMenus` | 在表格上右键时显示「下载表格为 Excel」 |
| `storage` | 记住悬停开关、按网站暂停、上次使用的格式，以及格式开关和顺序 |
| `scripting`、`activeTab` | 弹窗里列出当前页表格并滚动到对应位置 |

扩展不会发起网络请求，也不会把表格内容发到别处。安装时浏览器会提示它可以读取所访问网站的数据，因为图标要出现在这些页面上。

<a id="install"></a>

## 安装

### Chrome 网上应用店

在 Chrome 里打开商店页面，点「添加至 Chrome」：

<https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm>

安装后把表格助手固定到工具栏。打开任意普通网页，鼠标停在表格上就会出现小图标。

### 手动加载

开发时可以直接加载本仓库。也可以从 [最新 Release](https://github.com/zcpua/table-extractor/releases/latest) 下载 `table-extractor.zip`，解压后再加载。

1. 用 Chrome 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点「加载已解压的扩展程序」
4. 选中含有 `manifest.json` 的目录（仓库根目录，或解压后的文件夹）
5. 把表格助手固定到工具栏，打开任意网页后点击图标

## 试用测试页

仓库自带 `test/index.html`，里面有销售明细、合并单元格、ARIA 员工名册、div 网格、中文和数字、嵌套表、Shadow DOM、隐藏表、布局表、同源 iframe，以及「加载异步表格」。

在仓库根目录执行：

```bash
python3 -m http.server 8765 -d test
```

浏览器打开 `http://127.0.0.1:8765/`。不要直接双击 HTML：除非在扩展详情里打开「允许访问文件网址」，否则扩展读不到 `file://` 页面。

页面上的「插入动态表格」和「加载异步表格」用来看后出现的表会不会自动带上图标。

## 打包上传

扩展可以直接加载，不需要编译。上传商店时打一个 zip，不要把 `node_modules`、`test` 或 `.git` 放进去。

```bash
npm run pack
```

产物是 `dist/table-extractor.zip`，以及带版本号的 `dist/table-extractor-<version>.zip`。里面有 `manifest.json`、`popup/`、`options/`、`src/`、`lib/`、`icons/`、`fonts/`。打包用 Python 标准库，不依赖系统里的 `zip` 命令。

### Chrome Web Store

商店页面已上架：<https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm>。

更新已上架的版本时：

1. 打开 [Chrome 开发者信息中心](https://chrome.google.com/webstore/devconsole)
2. 如未注册，按页面提示支付一次性开发者注册费
3. 在已有条目里上传新的 `dist/table-extractor.zip`
4. 商店资料里写明：扩展不收集、不上传用户数据；表格只在本机处理。中文详细说明用 `store/listing.md`，不要把全部格式名称写成一行
5. 隐私政策地址用 <https://table.calvino.top/privacy>

Manifest V3 不允许远程代码。Excel 库已经放在 `lib/xlsx.mini.min.js`，请不要改成从 CDN 引入。

## 发布 GitHub Release

不要手打 zip 再上传。推送形如 `v1.4.0` 的标签后，`.github/workflows/release.yml` 会打包、核对 `manifest.json` 的版本与标签一致，并创建 Release。也可以在 Actions 里对已有标签手动运行这个 workflow。

```bash
git checkout main
git pull
git tag v1.4.0
git push origin v1.4.0
```

Release 里会有两个文件：`table-extractor.zip`（固定文件名，网站下载按钮指向 `https://github.com/zcpua/table-extractor/releases/latest/download/table-extractor.zip`）和 `table-extractor-1.4.0.zip`。标签里的版本必须和 manifest 一致，否则 workflow 会失败，不会发 Release。

## 本地检查

```bash
npm install
npm test
npm run e2e
```

`npm test` 用 jsdom 检查识别、TSV、Markdown、CSV 的 BOM，以及 xlsx 里的中文、前导零和数值。`npm run e2e` 会用本机 Chrome 加载扩展，打开测试页，并检查弹窗、复制、CSV 和 xlsx。需要已安装 Google Chrome。

重新生成本地依赖文件：

```bash
npm run vendor   # 从 node_modules 写入 lib/xlsx.mini.min.js
npm run icons    # 绘制工具栏图标
```

## 限制

- 不能在 `chrome://`、`edge://`、新标签页和应用商店页面使用
- 封闭的 Shadow DOM 读不到。`file://` 页面需要在扩展详情里打开「允许访问文件网址」
- div 网格只认结构整齐的重复行（至少 3 行、每行至少 2 个同样数量的子块）。文章段落、导航链接和参差不齐的卡片不会当成表；偶尔也可能把整齐的卡片列表认成网格，它会排在真正的表格后面
- 合并单元格导出后不再是 Excel 的合并格式，而是对齐的空格
- 单次最多导出 5000 行、200 列，超出的部分会截断并在列表里标注
- 单元格里的图片只保留 `alt` 文本
- 隐藏的表格仍出现在弹窗列表里，页面上不显示悬停图标
- 页面若只改了单元格里的文字、没有增删节点，悬停图标里的内容要等下一次扫描（打开弹窗点「重新扫描」，或等页面增删节点）

## 产品网站

`site/` 是 Cloudflare Worker 静态站点，域名 <https://table.calvino.top/>。未知路径会返回 `site/public/404.html`（`wrangler.jsonc` 里的 `not_found_handling` 是 `404-page`）。

```bash
npm install --prefix site
npm run site      # wrangler dev
npm run deploy    # wrangler deploy，需要你自己的 Cloudflare 登录
```

## 目录

```
manifest.json
popup/          弹窗
options/        格式开关和顺序
src/            识别、悬停菜单、右键下载
lib/            随包的 SheetJS 社区版与许可证
icons/
site/           产品网站
store/          商店文案与图片
test/           测试页与自动化测试
```

## 许可

本仓库代码采用 [MIT 许可](LICENSE)。`lib/xlsx.mini.min.js` 是 SheetJS Community Edition，许可证见 `lib/xlsx.LICENSE`（Apache-2.0）。扩展只用它来生成 xlsx，不会解析外部工作簿。

## English

表格助手 (Table Extractor) is a Manifest V3 extension for Chrome. Hover a table on the page you are viewing, then copy or download it. There is no redirect, no ad, and no analytics. Every format is generated in the browser.

Repository: <https://github.com/zcpua/table-extractor>. v1.4.0 is on the [Chrome Web Store](https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm) and on [GitHub Releases](https://github.com/zcpua/table-extractor/releases).

### Install

**Chrome Web Store.** Open the listing and click “Add to Chrome”:

<https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm>

**Load unpacked.** Clone this repository, or download `table-extractor.zip` from the latest GitHub Release and unzip it. Then:

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose “Load unpacked” and select the folder that contains `manifest.json`.
4. Pin the icon. Open any normal web page. The hover icon appears on its own.

The options page chooses which of the 13 formats appear in the hover menu and popup, and in what order. At least one format stays enabled. Quick copy falls back to the first enabled format when its remembered format is turned off.

A local test page is in `test/`. From the repo root:

```bash
python3 -m http.server 8765 -d test
```

Open `http://127.0.0.1:8765/`. `file://` pages need “Allow access to file URLs” on the extension’s details page.

### What you get

- Hover menu with copy and download icons. Excel and Markdown are first, then TSV, CSV, JSON, HTML, SQL, LaTeX, Python, pandas, YAML, ASCII, and R.
- Quick copy of the last format. It starts as TSV.
- Right-click “下载表格为 Excel” for the table under the cursor.
- HTML tables, ARIA grids, same-origin and cross-origin frames, and repeated div grids ranked after real tables.
- Popup toggles: hover icon off globally, or paused for this site.

Excel copy pastes an HTML table. Excel download is a `.xlsx` file built with SheetJS bundled in `lib/` (Apache-2.0). CSV is UTF-8 with a BOM.

The extension does not collect data and does not make network requests. See `site/public/privacy/index.html`.

### Website and store kit

```bash
npm install --prefix site
npm run site
npm run deploy
npm run pack
```

`npm run deploy` runs `wrangler deploy` for the Worker named `table-extractor`. The public site is <https://table.calvino.top/>. You need your own Cloudflare login. `store/` has the Chrome Web Store listing copy. The live listing is <https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm>. Pushing a `v*` tag publishes the extension zip on GitHub Releases.

### License

MIT for this repository. The vendored SheetJS file remains Apache-2.0; see `lib/xlsx.LICENSE`.
