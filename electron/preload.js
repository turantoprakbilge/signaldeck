const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('signalDeck', {
  getData: () => ipcRenderer.invoke('data:get'),
  refreshData: (opts) => ipcRenderer.invoke('data:refresh', opts),
  refreshMarkets: () => ipcRenderer.invoke('markets:refresh'),
  getSchedulerStatus: () => ipcRenderer.invoke('scheduler:status'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  toggleWidget: (scope, id, enabled) => ipcRenderer.invoke('widgets:toggle', { scope, id, enabled }),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  toggleBookmark: (id) => ipcRenderer.invoke('data:bookmark', id),
  toggleDismiss: (id, dismissed = true) => ipcRenderer.invoke('data:dismiss', { id, dismissed }),

  onDataUpdated: (cb) => subscribe('data:updated', cb),
  onConfigUpdated: (cb) => subscribe('config:updated', cb),
  onRefreshProgress: (cb) => subscribe('refresh:progress', cb),
  onBookmarksUpdated: (cb) => subscribe('data:bookmarks', cb),
  onDismissedUpdated: (cb) => subscribe('data:dismissed', cb)
});
