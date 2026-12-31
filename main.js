const { app, BrowserWindow, ipcMain, dialog, Menu, shell, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTMLtoDOCX = require('html-to-docx');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'MD 转换器 — Markdown 转 PDF / Word',
    backgroundColor: '#f5f6f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

function buildMenu() {
  const template = [
    {
      label: 'MD 转换器',
      submenu: [
        { role: 'about', label: '关于' },
        { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '文件',
      submenu: [
        {
          label: '打开 Markdown…',
          accelerator: 'CmdOrCtrl+O',
          click: () => mainWindow && mainWindow.webContents.send('menu-open'),
        },
        {
          label: '保存 Markdown…',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindow && mainWindow.webContents.send('menu-save-md'),
        },
        { type: 'separator' },
        {
          label: '另存为 PDF…',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => mainWindow && mainWindow.webContents.send('menu-export-pdf'),
        },
        {
          label: '另存为 Word…',
          accelerator: 'CmdOrCtrl+Shift+W',
          click: () => mainWindow && mainWindow.webContents.send('menu-export-word'),
        },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        {
          label: '粘贴剪贴板内容到光标处',
          accelerator: 'CmdOrCtrl+Shift+V',
          click: () => mainWindow && mainWindow.webContents.send('menu-paste'),
        },
        { role: 'selectAll', label: '全选' },
        { type: 'separator' },
        {
          label: '清空编辑区',
          accelerator: 'CmdOrCtrl+Shift+K',
          click: () => mainWindow && mainWindow.webContents.send('menu-clear'),
        },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'togglefullscreen', label: '切换全屏' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ---------- IPC ----------

// 打开 Markdown 文件
ipcMain.handle('open-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: '打开 Markdown 文件',
    filters: [
      { name: 'Markdown 文件', extensions: ['md', 'markdown', 'mdown', 'txt'] },
      { name: '所有文件', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (canceled || !filePaths.length) return null;
  try {
    const content = fs.readFileSync(filePaths[0], 'utf-8');
    return {
      name: path.basename(filePaths[0], path.extname(filePaths[0])),
      content,
      filePath: filePaths[0],
    };
  } catch (e) {
    return { error: String(e.message || e) };
  }
});

// 保存 Markdown 到指定路径（⌘S：原路径直接覆盖；无路径则走另存对话框）
ipcMain.handle('save-md', async (event, content, filePath, defaultName) => {
  try {
    let target = filePath;
    if (!target) {
      const res = await dialog.showSaveDialog(mainWindow, {
        title: '保存 Markdown',
        defaultPath: `${defaultName || 'document'}.md`,
        filters: [
          { name: 'Markdown 文件', extensions: ['md'] },
          { name: '文本文件', extensions: ['txt'] },
        ],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      target = res.filePath;
    }
    fs.writeFileSync(target, content, 'utf-8');
    return { ok: true, filePath: target };
  } catch (e) {
    return { error: String(e.message || e) };
  }
});

// 读取本地图片并转成 data URL（让相对路径图片在预览与导出中都能显示）
ipcMain.handle('image-dataurl', async (event, src, baseFilePath) => {
  try {
    if (/^(https?:|data:)/i.test(src)) return null; // 网络图 / dataURL 交由浏览器处理
    let imgPath = src.replace(/^file:\/\//i, '');
    if (!path.isAbsolute(imgPath) && baseFilePath) {
      imgPath = path.resolve(path.dirname(baseFilePath), imgPath);
    }
    try {
      imgPath = decodeURIComponent(imgPath);
    } catch (_) {}
    if (!fs.existsSync(imgPath)) return null;
    const ext = path.extname(imgPath).toLowerCase();
    const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.bmp': 'image/bmp' }[ext] || 'application/octet-stream';
    const buf = fs.readFileSync(imgPath);
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch (e) {
    return null;
  }
});

function buildPrintHtml(bodyHtml) {
  const docCss = fs.readFileSync(path.join(__dirname, 'doc-style.css'), 'utf-8');
  const hlCss = fs.readFileSync(path.join(__dirname, 'vendor', 'github.min.css'), 'utf-8');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>${hlCss}</style>
<style>${docCss}</style>
</head>
<body>
<article class="doc">${bodyHtml}</article>
</body>
</html>`;
}

// 另存为 PDF
ipcMain.handle('export-pdf', async (event, bodyHtml, defaultName, srcPath) => {
  let printWin;
  let tmpPath;
  try {
    const dir = srcPath ? path.dirname(srcPath) : undefined;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: '另存为 PDF',
      defaultPath: dir ? path.join(dir, `${defaultName || 'document'}.pdf`) : `${defaultName || 'document'}.pdf`,
      filters: [{ name: 'PDF 文件', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    tmpPath = path.join(os.tmpdir(), `mdconv-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
    fs.writeFileSync(tmpPath, buildPrintHtml(bodyHtml), 'utf-8');

    printWin = new BrowserWindow({
      show: false,
      webPreferences: { offscreen: true, nodeIntegration: false, contextIsolation: true },
    });
    await printWin.loadFile(tmpPath);

    const pdfBuffer = await printWin.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      marginsType: 0,
      preferCSSPageSize: true,
      landscape: false,
    });
    fs.writeFileSync(filePath, pdfBuffer);
    return { ok: true, filePath };
  } catch (e) {
    return { error: String(e.message || e) };
  } finally {
    if (printWin) printWin.destroy();
    if (tmpPath && fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
});

// 另存为 Word：用 html-to-docx 生成原生 docx（Word/WPS/Pages/LibreOffice 全兼容）
ipcMain.handle('export-word', async (event, bodyHtml, defaultName, srcPath) => {
  try {
    const dir = srcPath ? path.dirname(srcPath) : undefined;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: '另存为 Word',
      defaultPath: dir ? path.join(dir, `${defaultName || 'document'}.docx`) : `${defaultName || 'document'}.docx`,
      filters: [{ name: 'Word 文档', extensions: ['docx'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    const fullHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>${bodyHtml}</body></html>`;
    const docxBuffer = await HTMLtoDOCX(fullHtml, null, {
      orientation: 'portrait',
      pageSize: { width: 11906, height: 16838 }, // A4 (twip)
      margins: { top: 1134, right: 1021, bottom: 1134, left: 1021, header: 720, footer: 720 },
      font: 'Microsoft YaHei',
      fontSize: '11pt',
      lang: 'zh-CN',
      title: defaultName || 'document',
      tableHeader: true,
    });
    fs.writeFileSync(filePath, docxBuffer);
    return { ok: true, filePath };
  } catch (e) {
    return { error: String(e.message || e) };
  }
});

ipcMain.handle('open-external', async (event, url) => {
  if (typeof url === 'string' && /^https?:\/\//.test(url)) shell.openExternal(url);
});

// 读取系统剪贴板纯文本
ipcMain.handle('read-clipboard', async () => {
  try {
    return clipboard.readText();
  } catch (e) {
    return '';
  }
});
