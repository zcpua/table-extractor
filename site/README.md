# 表采产品站

Cloudflare Worker 静态资源站点，Worker 名称是 `table-extractor`。页面在 `public/`。

## 本地预览

在仓库根目录：

```bash
npm install --prefix site
npm run site
```

或在 `site/` 里执行 `npm install` 然后 `npx wrangler dev`。

## 部署

需要已登录的 Cloudflare 账号（`npx wrangler login`）。本仓库不包含凭证，这里不会自动部署。

```bash
npm run deploy
```

该命令在 `site/` 里执行 `wrangler deploy`。上线后的隐私政策地址形如 `https://table-extractor.<你的子域>.workers.dev/privacy`。

商店按钮的地址只写在 `public/config.js`。
