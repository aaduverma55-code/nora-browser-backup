const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('noraContextMenuBridge', {
    exec: (payload) => ipcRenderer.send('nora-ctx:exec', payload),
    close: () => ipcRenderer.send('nora-ctx:close')
});
