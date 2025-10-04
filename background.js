// Minimal background service worker: sets default settings on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({enabled:true});
});
