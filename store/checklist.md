# 上架核对清单

压缩包：在仓库根目录运行 `npm run pack`，上传 `dist/biaocai.zip`。包内应有 manifest 1.3.0、16/32/48/128 图标，且没有 `test/`、`site/`、`store/`、`node_modules/`。

隐私政策先部署网站，再把真实地址填进两个商店。占位地址：

`https://table-extractor.<subdomain>.workers.dev/privacy`

图片都在 `store/images/`。

## Chrome Web Store

开发者信息中心：https://chrome.google.com/webstore/devconsole

1. 用要上架的 Google 账号注册开发者。未注册时需要支付一次性注册费（目前为 5 美元）。
2. New item，上传 `dist/biaocai.zip`。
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
9. 提交审核。审核期间不要再把脚本改成从网络加载。

## Edge Add-ons

合作伙伴中心：https://partner.microsoft.com/dashboard/microsoftedge/overview

1. 用 Microsoft 账号登录。Edge 加载项目前不收取上架注册费，但需要完成合作伙伴中心的账号验证。
2. 新建扩展，上传同一个 `dist/biaocai.zip`。
3. 语言 zh-CN 与 en，粘贴 `store/listing.md` 的对应文案。名称可用同一条英文名。
4. 分类选 Productivity。
5. 图标、1280×800 截图、440×280 小图、1400×560 宽图与 Chrome 用同一套文件。Edge 接受这些尺寸。
6. 隐私政策 URL 与 Chrome 相同。说明不收集数据、无远程代码。
7. 提交。

## 你需要自己完成的账号

- GitHub 仓库已是 https://github.com/zcpua/table-extractor 。若推送失败，需要仓库所有者在本机登录 GitHub 后再推 `main`。
- Cloudflare 账号：在仓库根目录 `npx wrangler login`（或在 `site/` 里），然后 `npm run deploy`。部署成功后把 workers.dev 地址写进两个商店的隐私政策栏，并视需要改 `site/public/config.js` 的商店链接。
- Chrome 开发者注册费与 Edge 合作伙伴账号验证只能由你本人完成。
