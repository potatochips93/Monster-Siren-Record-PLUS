const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopLyricsAPI', {
  onState: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('lyrics:state', handler);
    return () => ipcRenderer.removeListener('lyrics:state', handler);
  },
  onTime: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('lyrics:time', handler);
    return () => ipcRenderer.removeListener('lyrics:time', handler);
  },
  toggleLock: () => ipcRenderer.send('lyrics:toggleLock'),
  closeWindow: () => ipcRenderer.send('lyrics:disable'),
});
