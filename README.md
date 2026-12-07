# 表采

表采是一个 Manifest V3 浏览器扩展，用于 **Chrome** 和 **Edge**。它只在你打开弹窗时读取当前标签页，找出页面上的表格，并把它们复制或下载到本地。没有后台服务器，也不会把表格内容上传到任何地方。

## 能识别什么

- 普通 HTML `<table>`，包含 `thead`、`tbody`、`tfoot`
- `rowspan` / `colspan`：拉成对齐的网格，值留在左上角，被合并覆盖的格子留空，避免同一数字被加两次
- 嵌套表格：内层单独成表；外层对应单元格写成「（嵌套表格）」，不再重复内层文字
- ARIA 网格：`role="table"` / `role="grid"`，以及 `row`、`cell`、`gridcell`、`columnheader`、`rowheader`，含 `aria-rowspan`、`aria-colspan`、`aria-colindex`
- 开放的 Shadow DOM
- 同源 iframe（每个框架单独扫描）
- 打开弹窗之后才出现的表格：页面结构变化时会提示重新扫描，也可以随时点「重新扫描」

只有一行或只有一列、又没有表头的表格，会当成布局表排到列表末尾。`role="presentation"` 和 `role="none"` 的表格会跳过。

## 可以怎么拿走

每个表格都可以：

- **复制**：TSV（制表符分隔）。粘贴到 Excel、Google 表格或 WPS 时会落进各列。单元格里如果有制表符、引号或换行，会按常规规则加引号。
- **MD**：复制为 Markdown 表格。
- **CSV**：UTF-8，文件开头带 BOM（字节 `EF BB BF`），Excel 打开中文不会乱码。
- **Excel**：`.xlsx`。生成库是随扩展打包的 [SheetJS Community Edition 0.18.5](https://git.sheetjs.com/sheetjs/sheetjs)（Apache-2.0），不从 CDN 加载。
- **全部下载**：一个工作簿，当前列表里每个表格各占一个工作表。数据表在前，布局表在后。

纯数字会写成 Excel 数值，方便求和。前导零（如 `007`）、百分号和电话号码会保持为文本。

可选：打开「悬浮按钮」后，鼠标停在表格上会出现「复制 / CSV / Excel」。这个开关记在本机。

悬停或点击列表中的一项，页面上对应表格会描红并滚到视野里。

清单里建议的快捷键是 `Ctrl+Shift+Y`（macOS 为 `Command+Shift+Y`）。如果按下没有反应，到 `chrome://extensions/shortcuts` 或 `edge://extensions/shortcuts` 里确认已经绑定。

## 权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 只在你点开表采时，临时访问当前标签页 |
| `scripting` | 把识别脚本注入当前页 |
| `storage` | 记住悬浮按钮是否打开 |

没有 `<all_urls>`，也没有远程代码。更新扩展或刷新页面后，需要重新打开一次弹窗，悬浮按钮才会再次出现。这是 `activeTab` 的限制。

## 在 Chrome 里加载未打包扩展

1. 用 Chrome 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点「加载已解压的扩展程序」
4. 选中本仓库根目录（里面要有 `manifest.json`）
5. 把表采固定到工具栏，打开任意网页后点击图标

## 在 Edge 里加载

1. 打开 `edge://extensions`
2. 打开左下角「开发人员模式」
3. 点「加载解压缩的扩展」
4. 选择同一个目录

Edge 与 Chrome 使用同一套 Manifest V3 文件，不需要单独构建。

## 试用测试页

仓库自带 `test/index.html`，里面有销售明细、合并单元格、ARIA 员工名册、中文和数字、嵌套表、Shadow DOM、隐藏表、布局表，以及一个同源 iframe。

在仓库根目录执行：

```bash
python3 -m http.server 8765 -d test
```

浏览器打开 `http://127.0.0.1:8765/`。不要直接双击 HTML：除非在扩展详情里打开「允许访问文件网址」，否则扩展读不到 `file://` 页面。

页面上的「插入动态表格」用来试重新扫描。

## 打包上传

扩展可以直接加载，不需要编译。上传商店时打一个 zip，不要把 `node_modules`、`test` 或 `.git` 放进去。

```bash
npm run pack
```

产物是 `dist/biaocai.zip`，里面有 `manifest.json`、`popup/`、`src/`、`lib/`、`icons/`。

也可以手动打包：

```bash
zip -r biaocai.zip manifest.json popup src lib icons
```

### Chrome Web Store

1. 打开 [Chrome 开发者信息中心](https://chrome.google.com/webstore/devconsole)
2. 如未注册，按页面提示支付一次性开发者注册费
3. 新建项目并上传 `dist/biaocai.zip`
4. 商店资料里写明：扩展不收集、不上传用户数据；表格只在本机处理

Manifest V3 不允许远程代码。Excel 库已经放在 `lib/xlsx.mini.min.js`，请不要改成从 CDN 引入。

### Edge 加载项

1. 打开 [Microsoft 合作伙伴中心的 Edge 加载项](https://partner.microsoft.com/dashboard/microsoftedge/overview)
2. 创建新扩展，上传同一个 zip
3. 隐私声明同样写「不收集用户数据」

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
- 跨域 iframe 读不到；封闭的 Shadow DOM 读不到
- 只用 `<div>` 摆出来、又没有表格语义（没有 `<table>`，也没有 `role="table"` / `role="grid"`）的版面认不出
- 合并单元格导出后不再是 Excel 的合并格式，而是对齐的空格
- 单次最多导出 5000 行、200 列，超出的部分会截断并在列表里标注
- 单元格里的图片只保留 `alt` 文本
- 悬浮按钮和自动发现只在当次打开弹窗之后有效，刷新页面要再开一次
- 页面若只改了单元格里的文字、没有增删节点，需要手动点「重新扫描」

## 目录

```
manifest.json
popup/          弹窗页面
src/extract.js  识别与 CSV / TSV / Markdown / xlsx
src/content.js  注入页面：高亮、悬浮按钮、监听后续表格
src/background.js
lib/            SheetJS 社区版与许可证
icons/
test/           测试页与自动化测试
```

## 许可

扩展源码以仓库中的文件为准，可自由修改自用。`lib/xlsx.mini.min.js` 是 SheetJS Community Edition，许可证见 `lib/xlsx.LICENSE`（Apache-2.0）。扩展只用它来生成 xlsx，不会解析外部工作簿。
