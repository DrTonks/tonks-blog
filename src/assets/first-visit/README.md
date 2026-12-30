# 博客初访公告

hello.mp3 是本站编写的日语公告，由本地 Irodori-TTS v5 Small 参考日花的对白合成。declined.mp3 复用主页拒绝分支。均仅用于站点引导，不代表官方或声优参与。两段开头均保留 350 ms 缓冲。更换配音后需用最终 MP3 更新 mouth.json，并在 src/utils/visit-dialog.ts 核对表情时点。nichika.webp 由站长提供的主页立绘 preview.png 无损转码，第三方素材不适用仓库代码许可。

> あっ、来てくれたんですね！　ホームページのほうも、もう見てくれました？　あの、こことあっちで、テーマの設定とか、コメントのお名前とか、ちゃんと引き継げるようにしたくて。クッキー、使ってもいいですか？

## 运维

- 正常初访使用主页同一套 Spine 动态立绘和默认服装。开合动作来自模型自带的说话动画，静音时跟随打字机，播放配音时用 24 Hz 的录音数据判断是否说话和停顿。后台和紧凑视口暂停渲染，关闭公告释放 WebGL。节省流量、2G、减少动态效果或加载失败时使用备用图，加载超过 1.5 秒先展示备用图。小屏高度不足时只显示文字与操作。
- 更新立绘时，在博客根目录运行 `node scripts/sync-welcome-actor.mjs ../tonks-home --actor-only`。脚本按默认校服的骨骼哈希提取公告用的三个表情，并同步手臂过渡、头部微动作和渲染器所需的类型。核对 `public/assets/welcome/`、`src/utils/welcome/` 和 `src/utils/pet/singingViseme.d.ts`。博客无需加载主页衣橱和日常配音。
- 替换录音时去掉 `--actor-only`，安装 FFmpeg 或通过 `FFMPEG` 指定可执行文件，检查重新生成的 `mouth.json`。在 `src/utils/visit-dialog.ts` 中按日语停顿调整表情时间（秒），静音分支按中文断句切换。只在进入问候或告别时切换身体姿势，句内表情不重启手臂动作。
- 日常构建不需要主页仓库或 FFmpeg。运行库的许可保留在 public/assets/welcome/LICENSE。公开使用前应确认运行库、立绘和声音的使用权限。

- 文案、语音、立绘位于 src/utils/visit-dialog.ts，样式为 src/styles/visit-dialog.css。首次读到公告才加载这个模块。每次打开默认静音，点击名字右侧的扬声器才加载并播放配音。声波仅在实际播放时闪动。浏览器拦截时恢复静音，需再次点击扬声器。只有开启配音且首句已开始播放时，拒绝后才会自动播放第二段。
- 改公告需要让旧访客重新阅读时，同步更新博客 src/utils/site-consent.ts 的 NOTICE_VERSION 和主页 src/lib/welcomePolicy.ts 的 WELCOME_VERSION。使用同一个新版本号。旧版本不会复用新版本的已读标识。发布时两站保持一致，平时发文章无需改版本。
- 两站维护同一份 noticeBridge.ts 和 public/notice-bridge.html。跨站只查询当前版是否已读，不传访客资料。拒绝时清理本站的共享 Cookie，通过各自 localStorage 记录已读。桥只允许来自另一站的父窗口，Apache 需允许该文件的 frame-ancestors 例外，外层 CDN 不能再为它强制 DENY。浏览器禁用存储或桥离线时，可能重复出现公告。
- 已读不等于授权。只有 tonks_consent=allow 才启用共享设置和博客统计。极简模式不使用共享偏好，已存过的 Cookie 仍可随浏览器请求发送。切换极简不会撤销主页授权。
- pnpm dev 后打开 /?welcome=1 可复看，预览选择不会修改状态。默认同一主机名访问博客 4321 和主页 5173，主页改用 4401 时请在博客设置 PUBLIC_HOME_DEV_PORT=4401。测试命令为 node scripts/test-first-visit.mjs，使用 Playwright 和 Edge，可设置 PLAYWRIGHT_MODULE_PATH。
