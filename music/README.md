# Nie Music 8.0

## GitHub Pages 静态版

将压缩包里的 index.html、.nojekyll 和 assets 一起放到仓库根目录。更新旧站时同时覆盖 HTML 和 assets，保留 assets 的目录结构。选择 GitHub 的 Settings → Pages → Deploy from a branch → main → / (root)。无需构建。请通过 HTTPS 网址访问。

## 音乐与唱鸭

- 搜索使用洛苏的 qqmusic、kgmusic、wymusic，传入 ss，QQ 音乐也接受 mid。搜索结果保存原始关键词和序号。点歌时以 mid 或 ss 与 n 取当前媒体链接。其它平台目录仅用于补充曲目信息、榜单、歌词和歌单。保留了旧版酷我歌单兼容入口。
- 同一版本无可用音源时，会从另两个洛苏接口里匹配相同曲名和歌手的版本。已提供时长时还会比对时长，换源会在底栏注明。试听与会员限制由平台决定。
- 雷达请求 wyrgb，没有地址时会重新抽取。唱鸭请求 sjcy，优先内嵌视频，只有清唱时显示动态封面。点击底栏封面可展开或收起唱鸭，下一首可更换清唱，返回音乐可恢复上一首。浏览器要求再次操作时，轻点底栏播放。
- 语录请求 jhyl。页面内置部分榜单、歌单与热评，实际播放需要联网。收藏、歌单和语录在当前浏览器保存，切换域名前可导出 JSON。

## 需要跨域转发时

默认配置直接请求 api.luosu.top。GitHub Pages 只托管静态文件，若接口未向网页开放跨域读取，或媒体地址只能由取到地址的服务端访问，可使用压缩包里独立的 cloudflare/worker.js。它不需要任何第三方密钥。

1. 在你自己的 Cloudflare Worker 部署 cloudflare/worker.js 的完整模块。该文件仅提供接口，无需另传网页文件。
2. 给 Worker 设置文本变量 PAGES_ORIGIN，值为 GitHub Pages 的来源，例如 https://yourname.github.io 。使用自定义域名时填写自定义域名的 HTTPS 来源，不含仓库路径。此设置控制浏览器跨域读取，无法替代身份验证。
3. 将 index.html 的 nie-api 元标签改为指向自己的服务，例如 `<meta name="nie-api" content="https://your-worker.example.workers.dev/api/" />`。重新上传 index.html。保持 content 为空即可切回直连。
4. Worker 只转发指定接口和媒体域名。搜索词、歌曲标识和临时媒体链接会经部署的服务处理，请仅使用你信任的服务。站点预览已启用同源服务，无需改动。

随包不包含歌曲和视频文件。上游临时链接、跨域规则、区域及平台授权仍可能限制可播放内容。
