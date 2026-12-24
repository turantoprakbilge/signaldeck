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
  getAiModels: () => ipcRenderer.invoke('ai:models'),
  warmAI: (payload) => ipcRenderer.invoke('ai:warm', payload),
  askAI: (payload) => ipcRenderer.invoke('ai:ask', payload),
  onAiStream: (cb) => subscribe('ai:stream', cb),
  uploadAiAttachment: (payload) => ipcRenderer.invoke('ai:upload', payload),
  cancelAI: () => ipcRenderer.invoke('ai:cancel'),
  getSchedulerStatus: () => ipcRenderer.invoke('scheduler:status'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  toggleWidget: (scope, id, enabled) => ipcRenderer.invoke('widgets:toggle', { scope, id, enabled }),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  toggleBookmark: (id) => ipcRenderer.invoke('data:bookmark', id),
  toggleDismiss: (id, dismissed = true) => ipcRenderer.invoke('data:dismiss', { id, dismissed }),
  clearDismissed: () => ipcRenderer.invoke('data:dismissClear'),

  // Media Deck (Spotify, YouTube Music, YouTube & Live SMTC)
  getMediaState: () => ipcRenderer.invoke('media:state'),
  getMediaPresets: () => ipcRenderer.invoke('media:presets'),
  mediaControl: (action, value) => ipcRenderer.invoke('media:control', { action, value }),
  selectMediaSession: (sessionId) => ipcRenderer.invoke('media:selectSession', sessionId),
  reportDeckState: (payload) => ipcRenderer.send('media:reportDeckState', payload),
  launchMediaApp: (platform, url, mode) => ipcRenderer.invoke('media:launch', { platform, url, mode }),
  searchYouTubeMusic: (query, filter) => ipcRenderer.invoke('media:searchYTM', { query, filter }),
  searchYouTube: (query) => ipcRenderer.invoke('media:searchYT', { query }),
  getYouTubeFeeds: () => ipcRenderer.invoke('media:feeds'),
  refreshYouTubeFeeds: () => ipcRenderer.invoke('media:refreshFeeds'),
  resolveSpotify: (input) => ipcRenderer.invoke('media:resolveSpotify', input),
  resolveYouTube: (input) => ipcRenderer.invoke('media:resolveYouTube', input),
  resolveYouTubeChannel: (input, category) => ipcRenderer.invoke('media:resolveChannel', { input, category }),
  openMediaPopout: (payload) => ipcRenderer.invoke('media:openPopout', payload),
  openMediaAuth: (payload) => ipcRenderer.invoke('media:openAuth', payload),
  clearMediaSession: (partition) => ipcRenderer.invoke('media:clearSession', partition),
  getCleanUserAgent: () => ipcRenderer.invoke('media:ua'),
  fetchYouTubePlaylist: (input) => ipcRenderer.invoke('media:fetchPlaylist', input),
  getGoogleAuthStatus: () => ipcRenderer.invoke('google:status'),
  connectGoogleOAuth: (creds) => ipcRenderer.invoke('google:connect', creds),
  syncGoogleLibrary: () => ipcRenderer.invoke('google:sync'),
  getGooglePlaylistItems: (playlistId) => ipcRenderer.invoke('google:playlistItems', playlistId),
  disconnectGoogleOAuth: () => ipcRenderer.invoke('google:disconnect'),

  onDataUpdated: (cb) => subscribe('data:updated', cb),
  onMarketsUpdated: (cb) => subscribe('markets:updated', cb),
  onConfigUpdated: (cb) => subscribe('config:updated', cb),
  onRefreshProgress: (cb) => subscribe('refresh:progress', cb),
  onBookmarksUpdated: (cb) => subscribe('data:bookmarks', cb),
  onDismissedUpdated: (cb) => subscribe('data:dismissed', cb),
  onMediaUpdated: (cb) => subscribe('media:updated', cb),
  onDeckCommand: (cb) => subscribe('media:deckCommand', cb),
  onMediaFeedsUpdated: (cb) => subscribe('media:feedsUpdated', cb),
  onMediaAuthComplete: (cb) => subscribe('media:authComplete', cb),
  onGoogleLoginHelp: (cb) => subscribe('media:googleLoginHelp', cb),
  onGoogleAuthUpdated: (cb) => subscribe('google:updated', cb)
});
