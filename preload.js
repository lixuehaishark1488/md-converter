const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mdAPI', {
  openFile: () => ipcRenderer.invoke('open-file'),
  saveMd: (content, filePath, defaultName) => ipcRenderer.invoke('save-md', content, filePath, defaultName),
  imageDataUrl: (src, baseFilePath) => ipcRenderer.invoke('image-dataurl', src, baseFilePath),
  exportPdf: (bodyHtml, defaultName, srcPath) => ipcRenderer.invoke('export-pdf', bodyHtml, defaultName, srcPath),
  exportWord: (bodyHtml, defaultName, srcPath) => ipcRenderer.invoke('export-word', bodyHtml, defaultName, srcPath),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  readClipboard: () => ipcRenderer.invoke('read-clipboard'),
  onMenu: (channel, callback) => {
    const valid = ['menu-open', 'menu-save-md', 'menu-paste', 'menu-clear', 'menu-export-pdf', 'menu-export-word'];
    if (valid.includes(channel)) {
      ipcRenderer.on(channel, (_event, ...args) => callback(...args));
    }
  },
});
