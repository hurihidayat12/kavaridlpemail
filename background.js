// Minimal background service worker: sets default settings on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({enabled:true});
});


function showPopup(hits) {
  const data = encodeURIComponent(hits.join("|"));
  chrome.runtime.sendMessage({action:"openPopup", hits: data});
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "openPopup") {
    chrome.windows.create({
      url: chrome.runtime.getURL("popup.html?hits=" + msg.hits),
      type: "popup",
      width: 480,
      height: 400
    });
  }
  if (msg.action === "override") {
    // Jalankan ulang klik tombol Gmail Kirim
    chrome.scripting.executeScript({
      target: {tabId: sender.tab.id},
      func: () => {
        const btn = document.querySelector('div[aria-label="Kirim"], div[aria-label="Send"]');
        if (btn) btn.click();
      }
    });
  }
});
