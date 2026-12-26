# 木炉星篝火 new tab

一个以《星际拓荒》为灵感的 Chrome 新标签页扩展。打开新标签页，在 3D 篝火旁开始一轮专注，或从底部程序坞找回散落在多个窗口里的文档。

[在线体验篝火场景](https://kateliao.github.io/Outer-Wilds-themed-new-tab/) · [安装源码版](#安装源码版) · [标签页管理](#标签页管理) · [权限与隐私](#权限与隐私)

[![Deploy demo](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/actions/workflows/pages.yml/badge.svg)](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/actions/workflows/pages.yml)
[![Package extension](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/actions/workflows/release.yml/badge.svg)](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/actions/workflows/release.yml)

![木炉星篝火 new tab](./docs/screenshots/newtab-home.jpg)

## 标签页管理

点击底部程序坞的标签页图标，在篝火背景上打开全屏管理页。按 Chrome 原生窗口和标签组浏览，或直接输入关键词。点击结果会切换到对应窗口中已经打开的标签页。

![标签页管理界面，按窗口和标签组展示页面缩略图](./docs/screenshots/tab-manager.jpg)

*图中标签与分组为示例数据，缩略图取自本项目的公开截图。*

例如，你在两个窗口里分别打开了「露营装备清单」和「露营路线」。输入「露营」可以同时看到这两个页面，结果会标明各自的窗口和标签组。若只记得清单里写过「防潮垫」，可按下表读取对应网站的正文，再搜索「防潮垫」。

| 想做什么 | 操作 |
| --- | --- |
| 找回一份文档 | 在「全部窗口」搜索标题、分组、网址或页面类型。可用空格组合关键词，例如「营地 文档」 |
| 只看一组标签 | 在顶部选择窗口，或点击左侧带原生组色的标签组。点击分组标题可折叠 |
| 找回刚才看的网页 | 将「按原有分组」切换到「最近访问」。也可以按网站整理显示 |
| 凭画面找页面 | 切换到缩略图视图，点击卡片右上角放大。预览时用 ← / → 翻页 |
| 只记得正文中的一句话 | 在「预览与正文设置」选择网站，点击「读取正文」，再搜索关键词并切到「正文」查看命中片段 |
| 返回篝火 | 点左上角「返回篝火」、再点一次标签页图标，或按 Esc。若有弹窗，Esc 先关闭弹窗 |

搜索框中可用 ↑ / ↓ 选择结果，按 Enter 跳转。程序坞在管理页保持可用，切换模块不会中断正在进行的番茄钟。

## 权限与隐私

首次使用可选「仅查看标签页」或「授权并开启自动预览」。只查标题时，无需开启自动预览或读取正文。

| 功能 | 请求的权限 | 数据处理 |
| --- | --- | --- |
| 查看标签页 | `tabs`、`tabGroups` | 读取普通窗口的标题、网址和分组信息，跳转到已有页面 |
| 自动预览 | 所有网站访问权限 `<all_urls>` | 访问普通网页时捕获首次可见区域，生成 WebP 缩略图。不会自动读取正文 |
| 正文搜索 | `scripting` 和所选网站的访问权限 | 手动读取该网站当前打开页面的可见文字，每页最多 6 万个字符。退出标签页管理即清空正文 |

**为什么部分页面只有图标？** Chrome 只能截取窗口中当前活动页的可见区域。授权前已在后台的标签，需要切过去停留片刻才会生成预览。扩展不会为补图自动切换标签或滚动网页。无痕窗口和浏览器内部页面不截图。动态文档、画布表格及尚未加载的内容可能无法完整检索。

预览图可能包含敏感内容。扩展不会上传截图和正文。自动预览开关保存在本机，图片仅存于 `chrome.storage.session`，每个标签最多一张，每张压缩图上限 32 KiB。缓存预算为 4 MiB，最多 100 张，超限优先淘汰最早的图片。关闭、刷新或更换标签地址会丢弃旧图。重启浏览器或重新加载扩展后，预览会随访问重新生成。

可在「预览与正文设置」查看用量、关闭并清除预览。网站授权可在 Chrome 扩展详情中管理。

## 安装源码版

要体验本页的标签管理功能，请使用 `master` 分支。旧版 [v1.3.0](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/releases/tag/v1.3.0) 的安装包不包含此功能。

1. [下载 master 源码 ZIP](https://github.com/KateLiao/Outer-Wilds-themed-new-tab/archive/refs/heads/master.zip)，解压到一个长期保留的目录。仓库已包含构建好的 3D 场景。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选中直接包含 `manifest.json` 的文件夹。
4. 按 ⌘ + T 或 Ctrl + T 打开一个新标签页。

**更新现有安装**时，先更新原目录的文件，再在扩展管理页点击「重新加载」。如果同时启用了其他新标签页扩展，原有标签可能仍显示其他扩展的页面，请新建一个标签页验证。

## 本地开发

使用 Node.js 20 或更新版本，在项目根目录执行以下命令。

```bash
npm ci
npm run build
npm start
```

访问 [本地预览](http://localhost:6287/newtab.html) 查看场景和番茄钟。在线演示和本地网页使用 `localStorage`，无法读取真实标签页、后台计时或发送扩展通知。测试这些功能时请按上面的步骤加载项目根目录。

## 功能截图

![番茄钟计时](./docs/screenshots/pomodoro.jpg)

![休息烤棉花糖](./docs/screenshots/break.jpg)

## 常用命令

| 命令 | 说明 |
|------|------|
| `npm run build` | 将 `app.js` 及 Three.js 依赖打包为 `dist/app.bundle.js` |
| `npm test` | 模拟 Chrome 环境，检查预览授权、切页、回收和缓存上限 |
| `npm run check` | 检查全部运行时代码语法并完成生产构建 |
| `npm run pack:extension` | 构建并生成可安装的 `release/outer-wilds-new-tab.zip` |
| `npm start` | 启动本地静态预览服务 |

修改 `app.js`、`outer-wilds-vfx.js` 或 `vfx-shaders.js` 后，请重新执行 `npm run build`，再在 Chrome 扩展页点击「重新加载」。

## 自动部署与发布

这个仓库已经内置 GitHub Actions：

| 工作流 | 触发方式 | 产物 |
|--------|----------|------|
| `Deploy demo` | 推送到 `main` / `master` 或手动运行 | 部署在线演示页到 GitHub Pages |
| `Package extension` | 推送 `v*` tag 或手动运行 | 生成 `outer-wilds-new-tab.zip` |

第一次使用 GitHub Pages 时，请在仓库 `Settings -> Pages` 中将 Source 设为 `GitHub Actions`。

推送 tag 后，`Package extension` 会自动构建 ZIP 并创建 GitHub Release。

## 功能摘要

- 可选功能模块：底部程序坞默认启用番茄钟、今日 TODO、快捷导航、稍后再看和标签页管理，设置中可开关模块
- 设置工作台：右上角齿轮打开右侧全高设置面板，分区管理模块、快捷导航与番茄钟参数
- 右侧观测舱面板：hover 预览、click 常驻；面板打开时 canvas 仍全屏，3D 相机轻微平移让构图向左让位
- 今日 TODO：支持快速添加、完成/取消完成、编辑标题、删除、清空已完成；长标题自动换行，且不会按日期自动删除或隐藏
- 快捷导航：设置中添加常用网站，可通过拖动柄调整位置；自动推导 favicon 并在导航面板中生成圆形图标，失败时使用首字兜底
- 稍后再看：工具栏一键保存网页，支持文章/视频分类、消费状态、拖动归类、批量管理与删除撤销
- 经典番茄钟：默认 25 / 5 / 15 分钟，4 轮一长休息，参数可在设置中调整
- 独立音频控制：静音按钮控制专注白噪音与休息音乐，不影响阶段提示音
- 场景联动：专注时弱化时钟、增强篝火动效；专注完成立即进入烤棉花糖近景并同时开始休息
- 旅行者营地：篝火周围新增班卓琴、鼓、大提琴、摇椅、口琴、长笛与 Nomai 面具模型，还原围坐合奏的氛围
- 音频：专注时播放篝火白噪音，专注开始 ding、休息开始 pop；短/长休息循环播放 Timber Hearth 背景音乐
- 后台可靠：关闭标签后由 Service Worker 继续计时；标签在后台时推送浏览器通知
- 确认交互：放弃专注、跳过休息使用统一弹窗，替代浏览器原生 `confirm`
- 可选手动烤火：Idle 状态下双击场景可进入烤棉花糖视角（设置中可关闭）

## 项目结构

| 文件 / 目录 | 说明 |
|-------------|------|
| `manifest.json` | Chrome MV3 扩展配置 |
| `newtab.html` | 新标签页入口 |
| `newtab-main.js` | 应用入口，串联番茄钟与 3D 场景 |
| `feature-settings.js` | 功能模块注册表与模块开关设置 |
| `tabs.js` / `tabs.css` | 跨窗口浏览、分组筛选、页面预览和正文检索 |
| `tab-capture.js` | 后台截图、压缩、会话缓存和清理 |
| `tests/tab-capture.test.js` | 自动预览回归测试 |
| `todo.js` | 今日 TODO 数据控制器 |
| `quick-links.js` | 快捷导航数据控制器与 favicon 推导 |
| `read-later.js` | 稍后再看数据、分类、状态与排序控制器 |
| `pomodoro.js` | 番茄钟状态机与轮次规则 |
| `pomodoro-ui.js` | HUD、SVG 启动坞、右侧观测舱面板、设置工作台、TODO 与快捷导航 UI |
| `confirm-dialog.js` | 统一风格确认弹窗（放弃专注、跳过休息） |
| `audio.js` | 专注白噪音、阶段提示音与休息背景音乐 |
| `storage-adapter.js` | `chrome.storage` / `localStorage` 适配 |
| `background.js` | Service Worker：后台计时与通知 |
| `app.js` | Three.js 篝火场景（Rollup 打包入口） |
| `outer-wilds-vfx.js` / `vfx-shaders.js` | Outer Wilds 风格粒子与着色器 |
| `rollup.config.js` | Rollup 打包配置 |
| `dist/app.bundle.js` | 构建产物，由 `newtab-main.js` 动态加载 |
| `assets/` | GLB 模型、参考图与音频资源 |
| `icons/` | 扩展图标 |
| `docs/screenshots/` | README 展示截图 |
| `docs/PRD.md` | 产品需求文档 |

## 音频资源

| 场景 | 文件 |
|------|------|
| 专注开始 | `assets/floraphonic-short-punchy-sine-wave-ding-10-a-211748.mp3` |
| 休息开始 | `assets/floraphonic-minimal-pop-click-ui-1-198301.mp3` |
| 专注白噪音 | `assets/mixkit-campfire-crackles-1330.mp3` |
| 休息背景 | `assets/Timber Hearth - Andrew Prahlow - SoundLoadMate.com.mp3` |

声音按钮会同时静音专注白噪音与休息背景音乐，但不影响专注/休息开始提示音。三类声音仍可分别通过设置项关闭；用户开启「减少动态效果」时，页面音频会停止播放。

## 3D 模型资源

场景中的飞船与烤棉花糖道具使用了社区创作者在 Sketchfab 上分享的模型，在此特别感谢：

| 用途 | 文件 | 作者 | 许可 | 来源 |
|------|------|------|------|------|
| 背景飞船 | `assets/outer_wilds__the_ship.glb` | [courgeon](https://sketchfab.com/courgeon) | [CC BY-NC 4.0](http://creativecommons.org/licenses/by-nc/4.0/) | [Outer Wilds : The ship](https://sketchfab.com/3d-models/outer-wilds-the-ship-f6797d8650794c8387708f7ef78ee0d5) |
| 烤棉花糖 | `assets/marshmallow_stick.glb` | [Maxitaxx](https://sketchfab.com/maxitaxx) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | [Marshmallow Stick](https://sketchfab.com/3d-models/marshmallow-stick-5b52a3e2c43044619f221777b9342ea2) |
| Nomai 面具 | `assets/outer_wilds_-_nomai_mask_scan.glb` | [09williamsad](https://sketchfab.com/adamw1806) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | [Outer Wilds - Nomai Mask scan](https://sketchfab.com/3d-models/outer-wilds-nomai-mask-scan-cab879e52de8497898dd9c8048a4b5c7) |

感谢 **courgeon**、**Maxitaxx** 与 **09williamsad** 的精美建模，让篝火场景更贴近 Outer Wilds 的氛围。

## 技术说明

- Three.js 加载：扩展 CSP 不允许裸模块名，因此通过 Rollup 将 Three.js 与场景代码打包为单一 ES 模块
- 容错：3D 场景通过动态 `import("./dist/app.bundle.js")` 加载，WebGL 失败时不影响番茄钟
- 持久化：模块/番茄钟设置与快捷导航存 `chrome.storage.sync`；番茄钟会话、TODO 与稍后再看数据存 `chrome.storage.local`

## 文档

详细需求、状态机与变更记录见 [`docs/PRD.md`](./docs/PRD.md)。
