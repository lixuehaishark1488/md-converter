# MD转换器（md-converter）

一个**完全离线**的 Markdown 转 PDF / Word 跨平台桌面小工具，支持 macOS 与 Windows。左侧编辑，右侧实时预览，一键导出。

## 功能

- **打开 / 保存 Markdown**：`⌘O` 打开，`⌘S` 保存；支持把 `.md` 文件拖进窗口
- **粘贴 / 清除**：`⌘⇧V` 粘贴剪贴板文本到光标处，`⌘⇧K` 清空编辑区
- **实时预览**：编辑时自动刷新右侧预览
- **导出 PDF**：`⌘⇧P`，A4 矢量输出，文字可选，中文使用系统字体渲染
- **导出 Word**：`⌘⇧W`，生成原生 `.docx`，兼容 Word / WPS / Pages / LibreOffice
- **原文件名保存**：打开 `报告.md` 后，默认导出为 `报告.pdf` / `报告.docx`，默认保存到原文件所在目录
- 支持表格、代码高亮、图片、引用、列表等常用 Markdown 语法
- 所有依赖本地化，**无需联网，不上传任何文档内容**

## 快速开始

### 直接打包使用

需要 Node.js 18+。

**macOS：**

```bash
npm install
npm run build:mac
open "dist/mac-arm64/MD转换器.app"
```

> 应用未做代码签名。首次双击若被 macOS 拦截，请右键 → 打开 → 再点「打开」。
>
> 也可以直接双击项目里的 `一键打包.command`，它会自动安装依赖、检查语法并打包。

**Windows：**

```bash
npm install
npm run build:win
```

产物为 `dist/` 下的免安装 `MD转换器 Portable.exe`，双击即可运行，无需安装。

### 开发运行

```bash
npm install
npm start
```

## 快捷键

| 功能 | macOS |
| --- | --- |
| 打开 Markdown | `⌘O` |
| 保存 Markdown | `⌘S` |
| 粘贴剪贴板 | `⌘⇧V` |
| 清空编辑区 | `⌘⇧K` |
| 导出 PDF | `⌘⇧P` |
| 导出 Word | `⌘⇧W` |

## 技术栈

- **Electron 38**：桌面窗口与原生 PDF 打印引擎
- **marked**：Markdown 解析
- **highlight.js**：代码高亮
- **html-to-docx**：生成原生 OpenXML Word 文档
- **jsPDF + html2canvas**：浏览器兼容模式下的 PDF 导出

前端库全部放在 `vendor/`，运行时完全离线。

## 项目结构

```text
md-converter/
├── main.js             # 主进程：窗口、菜单、文件读写、PDF/Word 导出
├── preload.js          # 安全桥接层
├── renderer.js         # 实时预览、粘贴/清除、导出触发
├── index.html          # 界面
├── styles.css          # 界面样式
├── doc-style.css       # PDF 打印排版样式
├── vendor/             # 本地前端库
├── 一键打包.command     # macOS 一键打包脚本
├── 使用说明.md
├── package.json
└── dist/               # 打包产物（不提交到 Git）
```

## 构建

```bash
npm install
npm run build
```

- macOS：`npm run build:mac`，产物位于 `dist/mac-arm64/MD转换器.app`
- Windows：`npm run build:win`，产物为 `dist/MD转换器 Portable.exe`（免安装）

可在 macOS 或 Windows 上按上述命令本地构建。自动构建配置需要额外的 GitHub `workflow` 授权，当前未启用。

## 致谢

本项目使用了以下开源库，感谢它们的作者：

- [marked](https://github.com/markedjs/marked) — MIT
- [highlight.js](https://github.com/highlightjs/highlight.js) — BSD-3-Clause
- [html-to-docx](https://github.com/privateOmega/html-to-docx) — MIT（桌面端 Word 导出）
- [html-docx-js](https://github.com/evidence-dev/html-docx-js) — MIT（浏览器兼容模式）
- [jsPDF](https://github.com/parallax/jsPDF) — MIT
- [html2canvas](https://github.com/niklasvh/html2canvas) — MIT

## 许可证

[MIT](LICENSE) © 2026 Shark Lee
