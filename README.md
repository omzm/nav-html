# 收藏夹

一个纯 **HTML / CSS / JavaScript** 写的个人导航页：无框架、无构建、无数据库，打开即用，改一个数据文件就能增删链接。

## 功能

- 分类侧边栏（手机上是抽屉，高亮跟随滚动位置）、卡片式链接、自动获取网站图标
- 搜索：实时过滤（匹配标题和描述），`Ctrl / ⌘ + K` 聚焦，回车打开第一个结果，`Esc` 清空
- 深色模式：默认跟随系统，右下角按钮可手动切换并记住
- 必应每日壁纸作顶栏背景（自动更新，见下文）
- 一言（每次刷新随机一句，接口不通时用本地句子兜底）、运行天数计时、返回顶部（带滚动进度环）
- 隐私分类：搜索框输入暗号才显示（见下文）

## 文件结构

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构 |
| `style.css` | 全部样式（含深色模式） |
| `app.js` | 全部逻辑：渲染、搜索、暗号门、主题、壁纸、一言 |
| `data.js` | **数据文件**：分类、链接、站点设置都在这里 |
| `icon.svg` | 站点图标（随系统深浅色自动换底色） |
| `apple-touch-icon.png` | iOS 添加到主屏幕用的图标（不透明底） |
| `robots.txt` | 爬虫规则（允许全部抓取） |
| `wallpaper.jpg` | 壁纸兜底图（日常壁纸见下文） |
| `worker/index.js` | Cloudflare Worker：`/wallpaper` 返回必应今日壁纸，其余请求交给静态文件（见下文） |
| `scripts/validate-data.mjs` | 数据校验脚本，检查 data.js 的标题、URL、重复项等，运行 `node scripts/validate-data.mjs` |
| `.github/workflows/validate.yml` | 推送和 PR 时自动运行数据校验 |
| `_headers` | 静态文件缓存头（图标、壁纸缓存一天） |
| `wrangler.jsonc`、`.assetsignore` | Cloudflare 部署配置：站点根目录作静态资源，哪些文件不公开 |

## 怎么改链接

打开 `data.js`，在对应分类的 `links` 里照现有格式加一条：

```js
{ "title": "示例", "url": "https://example.com", "desc": "一句话描述", "icon": "" }
```

- `icon` 留空：自动抓网站图标；填图片 URL：用指定图标；填 emoji 也行
- `desc` 可以留空
- 改完提交并推送，部署平台会自动更新

站点标题、建站日期（运行计时用）、版本号、邮箱、壁纸地址在 `data.js` 的 `SITE_CONFIG` 里。

> 自动获取的网站图标会向第三方图标服务请求该网站的域名。不想这样的链接，可以在 `icon` 里填图片 URL 或 emoji。

> 页面还会请求两个第三方服务：一言接口（`v.api.aa1.cn`）和访问统计（不蒜子 busuanzi），访客的 IP 会被它们看到。不需要的话，删掉 `app.js` 末尾的 `loadQuote()` 调用，以及 `index.html` 里的 busuanzi 脚本和页脚统计那一行即可。

## 部署

仓库根目录就是站点根目录，不需要构建命令。推荐部署在 **Cloudflare Workers（静态资源）**：连接仓库后部署命令用默认的 `npx wrangler deploy`，会读取 `wrangler.jsonc`；**其中的 `name` 要和 Cloudflare 里这个 Worker 的名字一致**。`.assetsignore` 里列出的文件（`worker/`、`wrangler.jsonc`、`README.md` 等）不会作为静态文件公开。部署在 GitHub Pages、Vercel 等纯静态托管上也能用，只是没有 `/wallpaper` 接口，壁纸会一直用仓库里的 `wallpaper.jpg`。

## 隐私分类（暗号门）

- 搜索框输入 **「开门」** 显示隐私分类，输入 **「关门」** 或点横幅上的「退出隐私模式」隐藏；刷新页面会自动关闭
- 隐私数据不以明文放在 `data.js`：整段经 XOR(123) + Base64 编码后存为 `SECRET_DATA`，名字、描述、链接一起编码，在源码里搜不到
- **这只是混淆，不是加密**，懂技术的人仍可解出，仓库公开时更是如此。放进隐私分类的内容不要当作真正的秘密

## 每日壁纸

前端依次尝试：站点自己的 `/wallpaper` → 仓库里的 `wallpaper.jpg` → 渐变底色。

- `/wallpaper` 由 `worker/index.js`（Cloudflare Worker）提供：请求必应的每日壁纸接口，取 1920×1080 原图并原样返回
- 结果在 Cloudflare 边缘缓存一小时，浏览器也缓存一小时，所以必应换图后最迟一小时内同步，页面速度不受影响（壁纸在页面加载完后才预加载、淡入）
- 任何一步失败（必应不通、返回的不是图片）都返回 502 且不缓存，前端自动退回本地图
- 仓库里不再存每日变化的图，也不依赖 GitHub Actions 的定时任务；`wallpaper.jpg` 只作兜底，不会自动更新

## 版本

版本号在 `data.js` 的 `SITE_CONFIG.version`，显示在侧边栏页脚。
