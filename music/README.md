# Nie Music

[在线体验](https://xiaolnne.shop/music/) · [播放器入口](./index.html) · [音乐 API 仓库](https://github.com/XiaoLnn/music-api) · [返回仓库首页](../README.md)

Nie Music 是一个无需前端构建的网页音乐播放器。首页根据推荐歌单生成专辑封面拼图，播放页用简化的进度条为同步歌词留出空间。收藏与歌单保存在当前浏览器，打开网站就可以开始使用。

## 使用指南

- **找歌**　输入歌名或歌手，查看网易云音乐、QQ 音乐和酷狗音乐的结果。向下滚动可继续加载。也可以用「雷达」随机选歌，或用「随机唱鸭」听清唱片段。
- **导入歌单**　粘贴网易云或 QQ 音乐的公开歌单链接。只输入数字 ID 时需要选择平台。预览中会列出已读取的歌曲数量，重复导入会合并已有条目。
- **同步歌词**　点播放栏封面进入播放页，点歌词可跳转。右上角菜单提供播放控制。支持 Media Session 的浏览器可向系统提供曲名、歌手、封面和进度。锁屏显示和后台播放由系统决定，关闭页面后无法保证继续播放。
- **保存音乐库**　更换浏览器或域名前，先在设置里导出 JSON。备份包含收藏和歌单，不包含音频文件。

### 音质与下载

| 音源 | 可选档位 | 初始播放档位 |
| --- | --- | --- |
| 网易云音乐 | 超清母带、Hi-Res、无损、极高 | Hi-Res |
| QQ 音乐 | 臻品母带、Hi-Res、无损、高品质 | 高品质 |

播放和下载可以分别选档。下载高规格音源时优先检查 FLAC 文件头，文件名按「歌名 - 歌手」生成。MP3 和 FLAC 会尝试写入封面与歌词。浏览器支持流式下载时可在下载管理器查看进度，其他情况下页面显示接收进度，完成后再保存。下载结束前请保持页面打开。

曲目、试听范围和实际音质取决于平台返回的数据。请仅保存有权下载的内容。仓库不包含歌曲音频。

## 本地运行

在仓库根目录执行以下命令，需要 Python 3。

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

打开 <http://127.0.0.1:8080/music/>。静态页面可以直接预览。若要联调在线功能，请在自己的后端允许该本地来源，并更新下面的接口地址。直接双击 HTML 会影响模块加载和下载组件。

## 部署到自己的域名

1. 部署 [music-api](https://github.com/XiaoLnn/music-api) 到 Netlify。按后端仓库的 `netlify.toml` 使用 `public` 和 `netlify/functions`。
2. 将后端环境变量 `PAGES_ORIGIN` 设为前端来源，例如 `https://example.org`，不带 `/music/`。多个来源用英文逗号分隔。修改后重新部署。
3. 编辑 [index.html](./index.html) 的 `nie-api` 元标签，并同步修改 `preconnect` 的域名。以下地址需要换成自己的服务。

   ```html
   <meta name="nie-api" content="https://your-site.netlify.app/api/">
   <link rel="preconnect" href="https://your-site.netlify.app" crossorigin>
   ```

4. 在 GitHub Pages 选择从 `main` 分支的根目录发布。保留 `music/` 目录结构。若使用自己的域名，替换仓库根目录的 `CNAME` 和站点地图中的域名。使用 GitHub 默认域名时移除自定义域名配置。
5. 在 HTTPS 下检查搜索、播放、歌词、切换音质和下载。发布新版静态文件时，同步更新入口中的 JS 与 CSS 版本参数。

> **账号与隐私**　基础接口可以独立使用。可选的 QQ 接口会将服务端配置的 Cookie 用于第三方请求，公开访问可能消耗账号额度。自行部署时建议保持关闭，直到完成访问控制并确认服务可信。不要把 Cookie 写入前端、仓库或日志。跨域来源限制不能替代身份验证。

## 维护入口

| 文件 | 用途 |
| --- | --- |
| [index.html](./index.html) | 页面结构、接口地址与资源版本 |
| [assets/js/app.js](./assets/js/app.js) | 播放队列、搜索、歌词、弹窗和下载流程 |
| [assets/js/library.js](./assets/js/library.js) | 歌曲数据处理、歌单合并及 LRC 解析 |
| [assets/js/music.js](./assets/js/music.js) | 静态曲库与备用请求逻辑 |
| [assets/css/app.css](./assets/css/app.css) · [glass.css](./assets/css/glass.css) | 响应式布局和玻璃界面 |
| [download-sw.js](./download-sw.js) | 在下载专用路径中向浏览器传送音频流 |
| [legacy-pages/](./legacy-pages/) · [cloudflare/](./cloudflare/) | 旧版 Pages Functions 与 Worker，当前 Netlify 部署不依赖这些文件 |

前端采用 [Apache License 2.0](./LICENSE)。第三方平台、商标和媒体内容的权利归各自权利人所有。
