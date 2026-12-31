/* global marked, hljs, htmlDocx, mdAPI */
(function () {
  const editor = document.getElementById('editor');
  const preview = document.getElementById('preview');
  const fnameEl = document.getElementById('fname');
  const toastEl = document.getElementById('toast');
  const statChars = document.getElementById('statChars');
  const statLines = document.getElementById('statLines');
  const statMsg = document.getElementById('statMsg');
  const dropOverlay = document.getElementById('dropOverlay');

  // 是否在 Electron 桌面环境（预览面板/浏览器里没有 mdAPI）
  const inElectron = typeof window.mdAPI !== 'undefined';

  const state = {
    name: '未命名',
    filePath: null,
    dirty: false,
  };

  // ---------- Markdown 配置 ----------
  marked.setOptions({
    gfm: true,
    breaks: false,
    highlight: function (code, lang) {
      try {
        if (lang && hljs.getLanguage(lang)) {
          return hljs.highlight(code, { language: lang }).value;
        }
        return hljs.highlightAuto(code).value;
      } catch (e) {
        return code;
      }
    },
  });

  let renderTimer = null;
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 120);
  }

  function render() {
    const md = editor.value;
    preview.innerHTML = marked.parse(md);
    resolveImages();
    updateStats(md);
  }

  // 把相对路径图片换成 data URL（保证预览与导出离线可见）
  async function resolveImages() {
    const imgs = Array.from(preview.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src') || '';
      if (!src || /^(https?:|data:|blob:)/i.test(src)) continue;
      try {
        if (inElectron) {
          const dataUrl = await mdAPI.imageDataUrl(src, state.filePath);
          if (dataUrl) img.setAttribute('src', dataUrl);
        }
        // 浏览器环境：相对路径图片无法定位，跳过
      } catch (e) { /* 忽略单张图片失败 */ }
    }
  }

  function updateStats(md) {
    statChars.textContent = `${md.length} 字符`;
    statLines.textContent = `${md.split('\n').length} 行`;
  }

  function setStatus(msg, isError) {
    statMsg.textContent = msg;
    statMsg.className = isError ? '' : 'ok';
  }

  function toast(msg, isError) {
    toastEl.textContent = msg;
    toastEl.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.className = 'toast'; }, 2800);
  }

  function markDirty(dirty) {
    state.dirty = dirty;
    fnameEl.textContent = (dirty ? '● ' : '') + state.name + '.md';
  }

  // 统一取导出用的原文件名（去掉可能的 .md 扩展名）
  function baseName() {
    return (state.name || 'document').replace(/\.(md|markdown|mdown|txt)$/i, '');
  }

  function applyOpened(name, content, filePath) {
    editor.value = content;
    state.name = name;
    state.filePath = filePath || null;
    markDirty(false);
    render();
    toast('已打开 ' + name + '.md');
    setStatus(filePath ? '已打开：' + filePath : '已打开 ' + name + '.md');
  }

  // ---------- 打开 Markdown ----------
  async function openMarkdown() {
    try {
      if (inElectron) {
        const res = await mdAPI.openFile();
        if (!res) return;
        if (res.error) return toast('打开失败：' + res.error, true);
        applyOpened(res.name, res.content, res.filePath);
      } else {
        // 浏览器降级：隐藏 input 选择文件
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.md,.markdown,.mdown,.txt';
        input.style.display = 'none';
        document.body.appendChild(input);
        input.addEventListener('change', async () => {
          const file = input.files && input.files[0];
          if (!file) { input.remove(); return; }
          const content = await file.text();
          applyOpened(file.name.replace(/\.[^.]+$/, ''), content, null);
          input.remove();
        });
        input.click();
      }
    } catch (e) {
      toast('打开失败：' + e.message, true);
    }
  }

  // 浏览器下载辅助
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- 把文本插入光标处 ----------
  function insertTextAtCursor(text) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.value = editor.value.slice(0, start) + text + editor.value.slice(end);
    const pos = start + text.length;
    editor.selectionStart = editor.selectionEnd = pos;
    editor.focus();
    markDirty(true);
    render();
  }

  // ---------- 粘贴剪贴板内容 ----------
  let pasteCaptureTimer = null;

  // 浏览器 iframe 里 clipboard.readText() 常被安全策略禁用，
  // 改用 paste 事件捕获：点按钮后聚焦编辑区，用户按 ⌘V 时从事件里取文本。
  function pasteViaEvent() {
    editor.focus();
    toast('请按 ⌘V（Windows: Ctrl+V）粘贴');
    setStatus('等待粘贴：请按 ⌘V');

    const onPaste = (e) => {
      editor.removeEventListener('paste', onPaste);
      if (pasteCaptureTimer) { clearTimeout(pasteCaptureTimer); pasteCaptureTimer = null; }
      const text = e.clipboardData && e.clipboardData.getData('text');
      if (typeof text !== 'string' || !text.length) {
        toast('剪贴板里没有文本内容', true);
        return;
      }
      e.preventDefault();
      insertTextAtCursor(text);
      toast('已粘贴 ' + text.length + ' 字符');
      setStatus('已粘贴剪贴板内容');
    };

    // 已安装监听则只聚焦，不重复绑定
    if (editor._pasteCapturing) { editor.focus(); return; }
    editor._pasteCapturing = true;
    editor.addEventListener('paste', onPaste);
    const detach = () => {
      editor.removeEventListener('paste', onPaste);
      editor._pasteCapturing = false;
      pasteCaptureTimer = null;
    };
    pasteCaptureTimer = setTimeout(detach, 15000); // 15 秒后自动失效，避免干扰正常粘贴
  }

  async function pasteFromClipboard() {
    if (inElectron) {
      // 桌面环境：系统剪贴板可直接读，点一下即粘贴
      try {
        const text = await mdAPI.readClipboard();
        if (typeof text === 'string' && text.length) {
          insertTextAtCursor(text);
          toast('已粘贴 ' + text.length + ' 字符');
          setStatus('已粘贴剪贴板内容');
        } else {
          toast('剪贴板里没有文本内容', true);
        }
      } catch (e) {
        pasteViaEvent(); // IPC 异常时降级到 paste 事件
      }
      return;
    }
    // 浏览器 / 预览面板：直接走 paste 事件方案
    pasteViaEvent();
  }

  // ---------- 清空编辑区 ----------
  function clearEditor() {
    if (!editor.value) { toast('编辑区已是空的'); return; }
    let ok = true;
    try { ok = window.confirm('确定清空编辑区全部内容？'); } catch (e) { ok = true; }
    if (!ok) return;
    editor.value = '';
    state.name = '未命名';
    state.filePath = null;
    markDirty(false);
    render();
    editor.focus();
    toast('已清空，可重新输入或打开 MD');
    setStatus('已清空');
  }

  // ---------- 保存 Markdown ----------
  async function saveMarkdown() {
    try {
      if (inElectron) {
        const res = await mdAPI.saveMd(editor.value, state.filePath, state.name);
        if (!res || res.canceled) return;
        if (res.error) return toast('保存失败：' + res.error, true);
        state.filePath = res.filePath;
        state.name = res.filePath.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
        markDirty(false);
        toast('已保存 ' + state.name + '.md');
        setStatus('已保存：' + res.filePath);
      } else {
        downloadBlob(new Blob([editor.value], { type: 'text/markdown;charset=utf-8' }), state.name + '.md');
        markDirty(false);
        toast('已下载 ' + state.name + '.md');
        setStatus('已下载 ' + state.name + '.md（浏览器模式）');
      }
    } catch (e) {
      toast('保存失败：' + e.message, true);
    }
  }

  // ---------- 另存为 PDF ----------
  async function exportPdf() {
    try {
      setStatus('正在生成 PDF…');
      await resolveImages();
      if (inElectron) {
        const res = await mdAPI.exportPdf(preview.innerHTML, baseName(), state.filePath);
        if (!res || res.canceled) { setStatus('已取消导出'); return; }
        if (res.error) { toast('PDF 导出失败：' + res.error, true); setStatus('导出失败', true); return; }
        toast('PDF 已保存：' + res.filePath.split(/[\\/]/).pop());
        setStatus('已导出 PDF：' + res.filePath);
      } else {
        // 浏览器降级：html2canvas 截图 + jsPDF 生成真正的 PDF 文件下载（用原文件名）
        if (typeof jspdf === 'undefined' || typeof html2canvas === 'undefined') {
          toast('PDF 组件未加载', true); setStatus('导出失败', true); return;
        }
        const renderHost = document.createElement('div');
        renderHost.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#222;padding:40px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.7;';
        renderHost.innerHTML = preview.innerHTML;
        document.body.appendChild(renderHost);
        let canvas;
        try {
          canvas = await html2canvas(renderHost, { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: 794 });
        } finally {
          renderHost.remove();
        }
        const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4' });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const margin = 40;
        const drawW = pw - margin * 2;
        const imgH = canvas.height * drawW / canvas.width;
        const pageDrawH = ph - margin * 2;
        if (imgH <= pageDrawH) {
          pdf.addImage(canvas.toDataURL('image/png'), 'PNG', margin, margin, drawW, imgH);
        } else {
          // 多页：按页高切片，避免跨页裁切
          let y = 0;
          const slicePx = Math.floor(pageDrawH * canvas.width / drawW);
          while (y < canvas.height) {
            const h = Math.min(slicePx, canvas.height - y);
            const page = document.createElement('canvas');
            page.width = canvas.width;
            page.height = h;
            page.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
            if (y > 0) pdf.addPage();
            pdf.addImage(page.toDataURL('image/png'), 'PNG', margin, margin, drawW, h * drawW / canvas.width);
            y += h;
          }
        }
        // 用统一的下载函数输出，确保文件名就是原文件名
        downloadBlob(pdf.output('blob'), baseName() + '.pdf');
        toast('PDF 已下载：' + baseName() + '.pdf');
        setStatus('已下载 PDF：' + baseName() + '.pdf（浏览器模式）');
      }
    } catch (e) {
      toast('PDF 导出失败：' + e.message, true);
    }
  }

  // ---------- 另存为 Word ----------
  function normalizedBodyHtml() {
    // 代码高亮的 span 在 docx 里无样式意义，转成带内联色的纯文本包裹
    const clone = document.createElement('div');
    clone.innerHTML = preview.innerHTML;
    clone.querySelectorAll('pre code span').forEach((span) => {
      const color = window.getComputedStyle(span).color;
      const text = document.createTextNode(span.textContent);
      if (color && color !== 'rgb(0, 0, 0)') {
        const wrapper = document.createElement('span');
        wrapper.style.color = color;
        wrapper.appendChild(text);
        span.replaceWith(wrapper);
      } else {
        span.replaceWith(text);
      }
    });
    return clone.innerHTML;
  }

  async function exportWord() {
    try {
      setStatus('正在生成 Word…');
      await resolveImages();
      if (inElectron) {
        const res = await mdAPI.exportWord(normalizedBodyHtml(), baseName(), state.filePath);
        if (!res || res.canceled) { setStatus('已取消导出'); return; }
        if (res.error) { toast('Word 导出失败：' + res.error, true); setStatus('导出失败', true); return; }
        toast('Word 已保存：' + res.filePath.split(/[\\/]/).pop());
        setStatus('已导出 Word：' + res.filePath);
      } else {
        // 浏览器降级：用本地 html-docx.js 生成 docx 并下载（用原文件名）
        if (typeof htmlDocx === 'undefined' || !htmlDocx.asBlob) {
          toast('Word 组件未加载', true); setStatus('导出失败', true); return;
        }
        const style = `body{font-family:"Microsoft YaHei",sans-serif;font-size:11pt}h1{font-size:22pt;border-bottom:2px solid #2c3e50}h2{font-size:17pt;border-bottom:1px solid #ccc}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px}pre{background:#f6f8fa;padding:10px}blockquote{border-left:4px solid #96d0ff;background:#f6f8fa;padding:8px 14px}`;
        const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${style}</style></head><body>${normalizedBodyHtml()}</body></html>`;
        const blob = htmlDocx.asBlob(html, { orientation: 'portrait' });
        downloadBlob(blob, baseName() + '.docx');
        toast('Word 已下载：' + baseName() + '.docx');
        setStatus('已下载 Word：' + baseName() + '.docx（浏览器模式）');
      }
    } catch (e) {
      toast('Word 导出失败：' + e.message, true);
    }
  }

  // ---------- 事件绑定 ----------
  editor.addEventListener('input', () => { markDirty(true); scheduleRender(); });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = editor.selectionStart, en = editor.selectionEnd;
      editor.value = editor.value.slice(0, s) + '  ' + editor.value.slice(en);
      editor.selectionStart = editor.selectionEnd = s + 2;
      markDirty(true); scheduleRender();
    }
  });

  document.getElementById('btnOpen').addEventListener('click', openMarkdown);
  document.getElementById('btnPaste').addEventListener('click', pasteFromClipboard);
  document.getElementById('btnClear').addEventListener('click', clearEditor);
  document.getElementById('btnPdf').addEventListener('click', exportPdf);
  document.getElementById('btnWord').addEventListener('click', exportWord);

  // 浏览器里补一个“保存 MD”按钮（Electron 用菜单 ⌘S）
  if (!inElectron) {
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.id = 'btnSave';
    btn.innerHTML = '<span class="ico">💾</span>保存 MD';
    btn.addEventListener('click', saveMarkdown);
    document.getElementById('btnOpen').after(btn);
  } else {
    mdAPI.onMenu('menu-open', openMarkdown);
    mdAPI.onMenu('menu-save-md', saveMarkdown);
    mdAPI.onMenu('menu-paste', pasteFromClipboard);
    mdAPI.onMenu('menu-clear', clearEditor);
    mdAPI.onMenu('menu-export-pdf', exportPdf);
    mdAPI.onMenu('menu-export-word', exportWord);
  }

  // 预览区外链用系统浏览器打开
  preview.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (a && /^https?:\/\//.test(a.href)) {
      e.preventDefault();
      if (inElectron) mdAPI.openExternal(a.href);
      else window.open(a.href, '_blank', 'noopener');
    }
  });

  // 拖拽打开 md 文件
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault(); dragDepth++; dropOverlay.classList.add('show');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', (e) => {
    e.preventDefault(); dragDepth--; if (dragDepth <= 0) { dragDepth = 0; dropOverlay.classList.remove('show'); }
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault(); dragDepth = 0; dropOverlay.classList.remove('show');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (!/\.(md|markdown|mdown|txt)$/i.test(file.name)) { toast('请拖入 .md 文件', true); return; }
    const content = await file.text();
    applyOpened(file.name.replace(/\.[^.]+$/, ''), content, null);
  });

  // 初始化
  render();
  if (!inElectron) setStatus('浏览器预览模式：打开/保存/导出均可用');
})();
