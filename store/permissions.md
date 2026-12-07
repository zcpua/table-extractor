# 单一用途、权限说明、远程代码与数据使用

把下面的英文答在 Chrome Web Store / Edge 的审核表里。中文是给你对照的。

## 单一用途 / Single purpose

中文：在用户正在浏览的页面上识别表格，并按用户的点击在本机复制或下载。

English:

Extract tables from the page the user is viewing, and copy or download them on the device when the user clicks.

This is the only purpose. The extension does not inject unrelated content, monetize pages, or proxy browsing.

## 权限 / Permissions

清单里实际声明的是：`storage`、`activeTab`、`scripting`、`contextMenus`，以及 `host_permissions` / 内容脚本的 `<all_urls>`。

没有声明 `clipboardRead` 或 `clipboardWrite`。复制只发生在用户点击之后，使用剪贴板 API 或选区复制。

### `<all_urls>`（内容脚本，含全部框架）

中文：悬停图标要在用户打开普通网页时自己出现，并在表格稍后插入时更新。读取到的单元格只用于当次复制或下载，不传输。

English:

The content script must run on ordinary pages so the hover icon appears without a prior toolbar click, including inside frames, and so tables inserted later are detected. Cell text is used only for the copy or download the user just requested. It is not transmitted.

### `contextMenus`

中文：在检测到的表格上右键时显示「下载表格为 Excel」，并下载光标下的那一张表。不在表格上时该项隐藏。

English:

Shows the single context-menu item “下载表格为 Excel” when the pointer is over a detected table, then downloads that table. The item stays hidden elsewhere.

### `storage`

中文：只在本地记住三件事：悬停图标是否开启、哪些网站被暂停、上次复制的格式。

English:

Stores three preferences on the device only: whether the hover icon is enabled, which hostnames are paused, and the last format used.

### `scripting`

中文：用户打开弹窗时，用它在当前标签页扫描表格、滚动并标出选中的表。

English:

When the user opens the popup, this permission lets the extension scan the current tab and scroll the chosen table into view.

### `activeTab`

中文：用户点开工具栏图标时，允许弹窗访问当前标签页。日常的悬停图标不依赖这一次点击，而依赖内容脚本。

English:

When the user opens the toolbar popup, this grants access to the active tab for that popup. The always-on hover icon uses the content script, not this click.

### Clipboard（未申请独立权限）

中文：如果审核表单里有剪贴板一项，回答：未在清单中请求剪贴板权限。只有用户点击复制后，才把文本写入剪贴板。

English:

If the form asks about clipboard access: the manifest does not request clipboardRead or clipboardWrite. Text is written to the clipboard only after the user clicks copy.

## 远程代码 / Remote code

中文：没有。脚本、样式和 Excel 库都在扩展包内。`lib/xlsx.mini.min.js` 是随包分发的 SheetJS Community Edition 0.18.5，不从网络加载，扩展也不会执行远程代码。

English:

No. Scripts, styles, and the Excel library are packaged with the extension. `lib/xlsx.mini.min.js` is SheetJS Community Edition 0.18.5 shipped inside the zip. It is not loaded from the network, and the extension does not fetch or eval remote code.

## 数据使用披露 / Data-use disclosure

在 “Does this item collect or use user data?” 选 **No**。

理由：Chrome 与 Edge 把 “collect” 理解为离开用户设备。表采不传输表格、不传输浏览记录、不传输个人身份信息，也不在本地之外保存这些内容。

若表单仍按宿主权限追问 “website content”，补充说明：

Website content (table cells) is processed locally, only after the user asks to copy or download a table, and is not transmitted off the device.

对其余认证项：

- 不出售用户数据，也不为出售而传输。
- 不把数据用于与单一用途无关的目的。
- 不用于信用评估或借贷。
- 不把数据交给第三方，除了用户自己的剪贴板和下载目录。

English certification answers:

- I do not sell or transfer user data.
- I do not use or transfer user data for purposes unrelated to the item’s single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.
- I certify the disclosures are true.
