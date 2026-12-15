# 商店文案 / Store listing copy

建议名称 / Suggested name (Chrome 名称上限 75 字符):

`表格助手 Table Extractor - Copy Tables to Excel`

建议分类 / Category: Productivity（效率工具）

隐私政策 URL：

`https://table.calvino.top/privacy`

Chrome 网上应用店已上架（v1.4.0）：

`https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm`

网站上的下载按钮仍指向 GitHub Release 的 `table-extractor.zip`。商店链接写在 `site/public/config.js`。详细说明里不要把全部格式名称排成一行，否则会被判成关键词堆砌（Yellow Argon）。

## zh-CN

### 简短说明（不超过 132 个字符）

悬停网页表格，立刻在本机复制或下载。Excel、Markdown 等 13 种格式。不跳转、无广告、不上传。

### 详细说明

表格助手让你在正在看的网页上复制或下载表格，不用跳到别的网站，也没有广告。

鼠标停在表格上会出现一个小图标。点开菜单后，点格式名称或剪贴板图标就会复制，并提示「已复制」；向下的箭头则把同一格式存成文件。最上方的「一键复制」重复上次用过的格式，默认是适合贴进 Excel、Google 表格和 WPS 的 TSV。

支持复制或下载为表格软件、文本和数据分析常用的多种格式，并且可以在设置里选择显示哪些格式、调整它们的顺序。复制为 Excel 时得到的是可以直接贴进表格软件的表格；下载为 Excel 时得到的是 .xlsx 文件。CSV 文件使用带 BOM 的 UTF-8 编码，用 Excel 打开中文不会乱码。

在表格里右键，可以选择「下载表格为 Excel」，只下载光标下的那一张表。

除了 HTML 表格和 ARIA 网格，结构整齐、又没有 table 标签的重复行也会被识别，并排在真正的表格后面。稍后才出现的表格会自动带上图标。

所有转换都在你的浏览器里完成。扩展不收集数据，也不把表格发到任何服务器。可以在弹窗里关闭悬停图标，或只暂停当前网站。

## en

### Short description (132 characters or fewer)

Hover a web table and copy or download it on your device. Excel, Markdown, and 11 more formats. No redirects or ads.

### Detailed description

表格助手 (Table Extractor) copies or downloads a table on the page you are already viewing. It does not redirect you, and it does not show ads.

Hover a table and a small icon appears. Open it, then click the format name or the clipboard icon to copy, with a “已复制” confirmation. The down-arrow saves that same format as a file. “一键复制” at the top repeats the last format you used. It starts as TSV, which pastes into Excel, Google Sheets, and WPS.

Copy or download into the formats commonly used by spreadsheet software, plain text, and data analysis, and choose which formats to show and in what order from settings. Copying as Excel produces a table you can paste straight into a spreadsheet. Downloading as Excel produces a .xlsx file. CSV files use UTF-8 with a BOM, so Chinese does not turn into garbled text in Excel.

Right-click inside a table and choose “下载表格为 Excel” to download that table only.

The extension reads HTML tables, ARIA grids, and repeated div rows that have no table tag. Div grids are listed after real tables. Tables that appear later are picked up automatically.

Conversion happens in your browser. The extension collects no data and does not send table contents to a server. Turn the hover icon off globally, or pause it for the current site, from the popup.
