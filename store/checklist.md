# 上架核对清单

压缩包：在仓库根目录运行 `npm run pack`，上传 `dist/table-extractor.zip`。包内应有 manifest 1.4.0、16/32/48/128 图标，且没有 `test/`、`site/`、`store/`、`node_modules/`。

隐私政策地址：

`https://table.calvino.top/privacy`

图片都在 `store/images/`。

## Chrome Web Store

开发者信息中心：https://chrome.google.com/webstore/devconsole

1. 用要上架的 Google 账号注册开发者。未注册时需要支付一次性注册费（目前为 5 美元）。
2. 商店条目已上架：`https://chromewebstore.google.com/detail/%E8%A1%A8%E6%A0%BC%E5%8A%A9%E6%89%8B-table-extractor/aianfhelnibnmgpdjdimhdjgiiedcgbm`。以后更新时，在该条目里上传新的 `dist/table-extractor.zip`。
3. 语言选中文和英文，分别粘贴 `store/listing.md` 里对应的名称、简短说明、详细说明。
4. 分类选 Productivity。
5. 图标用 `store/images/icon-128.png`。
6. 至少上传 1 张 1280×800 截图，建议 4 张都传：`screenshot-1-hover-menu.png` 到 `screenshot-4-popup.png`。
7. 小宣传图 `promo-440x280.png`。可选宽宣传图 `marquee-1400x560.png`。
8. Privacy：
   - 隐私政策 URL 填部署后的 `/privacy`。
   - Single purpose 粘贴 `store/permissions.md` 的英文单一用途。
   - Permission justification 按该文件逐项粘贴。
   - Remote code：No。
   - Data usage：不收集用户数据，并按该文件回答认证问题。
9. 提交更新。不要把脚本改成从网络加载。

## 你需要自己完成的账号

- GitHub 仓库已是 https://github.com/zcpua/table-extractor 。发版时推送 `v1.4.0` 这样的标签，不要自己上传 zip。
- Cloudflare 账号：在仓库根目录 `npx wrangler login`（或在 `site/` 里），然后 `npm run deploy`。站点域名是 https://table.calvino.top/ 。
- Chrome 开发者注册费只能由你本人完成。
