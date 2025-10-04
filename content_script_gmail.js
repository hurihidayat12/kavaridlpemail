/* Kavari DLP - Gmail-specific content script (POC)
   Hooks Gmail Send button(s), scans compose content for PII patterns,
   blocks send by stopping click event and shows modal.
   NOTE: POC. Gmail DOM may change; selectors may need tuning.
*/

(() => {
  // Detection patterns (tunable). Improve/replace for production.
  const patterns = {
    nik: /\b\d{6}(?:0[1-9]|[12][0-9]|3[01]|[4-7][0-9])(?:0[1-9]|1[0-2])\d{4}\b/g,
    npwp: /\b(?:\d{15}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3})\b/g,
    phone: /\b(?:\+62|0)8[1-9][0-9]{6,11}\b/g,
    credit_card: /(?:\b\d{4}[- ]?){3,5}\d{1,4}\b/g,
    bank_account: /\b\d{8,20}\b/g,
    email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  };
  const SENSITIVE = ['nik','npwp','bank_account','credit_card'];

  // Read user settings (which patterns enabled)
  let enabledPatterns = null;
  chrome.storage.sync.get(['pats','enabled'], (res)=>{
    enabledPatterns = res.pats || null;
  });

  function isPatternEnabled(key) {
    if (enabledPatterns === null) return true;
    if (enabledPatterns[key] === undefined) return true;
    return !!enabledPatterns[key];
  }

  function scanText(text) {
    const hits = [];
    for (const [k, reg] of Object.entries(patterns)) {
      if (!isPatternEnabled(k)) continue;
      try {
        const m = text.match(reg);
        if (m && m.length) hits.push({type:k, matches: Array.from(new Set(m)).slice(0,5)});
      } catch(e){}
    }
    return hits;
  }
/* DEBUG VERSION - Kavari DLP (Gmail) */
/* Replace your content_script_gmail.js with this file, reload extension & Gmail tab */
(function(){
  console.log('[kav-dlp] debug script loaded');

  const patterns = {
    nik: /\b\d{6}(?:0[1-9]|[12][0-9]|3[01]|[4-7][0-9])(?:0[1-9]|1[0-2])\d{4}\b/g,
    npwp: /\b(?:\d{15}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3})\b/g,
    phone: /\b(?:\+62|0)8[1-9][0-9]{6,11}\b/g,
    credit_card: /(?:\b\d{4}[- ]?){3,5}\d{1,4}\b/g,
    bank_account: /\b\d{8,20}\b/g,
    email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  };

  function scanText(text){
    const hits = [];
    for(const [k, r] of Object.entries(patterns)){
      try{
        const m = text.match(r);
        if(m && m.length) hits.push({type:k, matches: Array.from(new Set(m)).slice(0,5)});
      }catch(e){ console.warn('[kav-dlp] pattern err', k, e) }
    }
    return hits;
  }

  function createModal(hits){
    removeModal();
    const modal = document.createElement('div');
    modal.id = 'kav-dlp-modal';
    modal.style.zIndex = 2147483647;
    modal.innerHTML = `
      <div style="position:fixed;inset:0;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
        <div style="background:#07122b;color:white;padding:16px;border-radius:12px;max-width:520px;width:90%;font-family:Arial, sans-serif;">
          <h3 style="margin:0 0 8px 0">🚨 Pengiriman Diblokir oleh Kavari DLP</h3>
          <div style="color:#c9d1d9">Ditemukan data pribadi sensitif: </div>
          <ul id="kav-dlp-list" style="color:#ffd97a"></ul>
          <div style="display:flex;gap:8px;margin-top:12px">
            <button id="kav-dlp-edit" style="flex:1;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:transparent;color:#bfe1ff">Edit</button>
            <button id="kav-dlp-override" style="flex:1;padding:8px;border-radius:8px;border:0;background:linear-gradient(90deg,#06b6d4,#7c3aed);color:white">Kirim Sekali</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const list = modal.querySelector('#kav-dlp-list');
    hits.forEach(h=>{
      const li = document.createElement('li'); li.textContent = `${h.type}: ${h.matches.join(', ')}`; list.appendChild(li);
    });
    modal.querySelector('#kav-dlp-edit').addEventListener('click', ()=> removeModal());
    modal.querySelector('#kav-dlp-override').addEventListener('click', ()=>{
      window.dispatchEvent(new CustomEvent('kav-dlp-override'));
      removeModal();
    });
  }

  function removeModal(){
    const m = document.getElementById('kav-dlp-modal');
    if(m) m.remove();
  }

  function gatherComposeText(composeEl){
    try{
      let parts = [];
      const body = composeEl.querySelector('[aria-label="Isi pesan"], [aria-label="Message Body"], [role="textbox"]');
      if(body) parts.push(body.innerText || body.textContent || '');
      const subj = composeEl.querySelector('input[name="subjectbox"], input[aria-label="Subject"], input[placeholder="Subjek"]');
      if(subj) parts.push(subj.value || subj.getAttribute('value') || '');
      composeEl.querySelectorAll('input[aria-label*="Kepada"], input[aria-label*="To"], input[aria-label*="CC"], input[aria-label*="BCC"]').forEach(i=> parts.push(i.value||''));
      parts.push(composeEl.innerText || composeEl.textContent || '');
      return parts.join('\n');
    }catch(e){
      console.warn('[kav-dlp] gather error', e);
      return '';
    }
  }

  function hookSendButtons(composeEl){
    if(!composeEl) return;
    // Use multiple event types and capture phase
    const selectors = ['div[aria-label="Kirim"]','div[aria-label="Send"]','.T-I.J-J5-Ji.aoO.T-I-atl','[role="button"][data-tooltip^="Kirim"]'];
    const nodes = [];
    selectors.forEach(s => composeEl.querySelectorAll(s).forEach(n => nodes.push(n)));
    nodes.forEach(btn=>{
      if(btn.dataset.kavBound) return;
      btn.dataset.kavBound = '1';
      console.log('[kav-dlp] binding button', btn, 'in compose', composeEl);
      const handler = function(e){
        try{
          // allow override flag
          if(composeEl.__kav_override){ delete composeEl.__kav_override; console.log('[kav-dlp] override present, allowing send'); return; }
          const text = gatherComposeText(composeEl);
          const hits = scanText(text);
          if(hits.length){
            console.log('[kav-dlp] PII detected, blocking send', hits);
            e.stopImmediatePropagation();
            e.preventDefault();
            createModal(hits);
            const overrideHandler = ()=> { composeEl.__kav_override = true; window.removeEventListener('kav-dlp-override', overrideHandler); };
            window.addEventListener('kav-dlp-override', overrideHandler);
          } else {
            console.log('[kav-dlp] no PII found, allow send');
          }
        }catch(err){ console.error('[kav-dlp] handler err', err) }
      };
      // bind at capture phase for pointerdown, mousedown, click
      btn.addEventListener('pointerdown', handler, true);
      btn.addEventListener('mousedown', handler, true);
      btn.addEventListener('click', handler, true);
    });
  }

  // Handle keyboard shortcut Ctrl/Cmd + Enter inside compose
  function attachKeyHandler(composeEl){
    if(!composeEl || composeEl.dataset.kavKeyBound) return;
    composeEl.dataset.kavKeyBound = '1';
    composeEl.addEventListener('keydown', function(e){
      const ctrlEnter = (e.key === 'Enter' && (e.ctrlKey || e.metaKey));
      if(!ctrlEnter) return;
      try{
        if(composeEl.__kav_override){ delete composeEl.__kav_override; return; }
        const text = gatherComposeText(composeEl);
        const hits = scanText(text);
        if(hits.length){
          console.log('[kav-dlp] Ctrl+Enter detected with PII, blocking');
          e.stopImmediatePropagation();
          e.preventDefault();
          createModal(hits);
          const overrideHandler = ()=> { composeEl.__kav_override = true; window.removeEventListener('kav-dlp-override', overrideHandler); };
          window.addEventListener('kav-dlp-override', overrideHandler);
        }
      }catch(err){console.error('[kav-dlp] key handler err', err)}
    }, true);
  }

  // Find compose windows and hook them
  function observeComposes(){
    const composes = Array.from(document.querySelectorAll('div[role="dialog"], div[aria-label^="Kotak Tulis"], div[role="textbox"]'));
    if(composes.length === 0) console.log('[kav-dlp] no compose windows found yet');
    composes.forEach(c=>{
      try{
        hookSendButtons(c);
        attachKeyHandler(c);
      }catch(e){ console.warn('[kav-dlp] observe hook err', e) }
    });
  }

  const mo = new MutationObserver((mut)=>{
    observeComposes();
  });
  mo.observe(document.body, {childList:true, subtree:true});
  // initial
  setTimeout(()=> observeComposes(), 1200);

  // OPTIONAL: monkeypatch fetch/XHR to log outgoing requests (DEBUG ONLY)
  (function(){
    const origFetch = window.fetch;
    window.fetch = function(...args){
      try{
        const body = args[1] && args[1].body;
        if(body && typeof body === 'string' && /(\d{16}|\+62|0\d{8,})/.test(body)){
          console.log('[kav-dlp][fetch] outgoing fetch body likely contains PII', body.slice(0,200));
          // NOTE: don't block here; blocking fetch can break Gmail. We only log.
        }
      }catch(e){}
      return origFetch.apply(this, args);
    };
    const origXHR = window.XMLHttpRequest;
    function XHRProxy(){
      const xhr = new origXHR();
      const send = xhr.send;
      xhr.send = function(body){
        try{
          if(body && typeof body === 'string' && /(\d{16}|\+62|0\d{8,})/.test(body)){
            console.log('[kav-dlp][xhr] outgoing XHR body likely contains PII', body.slice(0,200));
          }
        }catch(e){}
        return send.apply(this, arguments);
      };
      return xhr;
    }
    window.XMLHttpRequest = XHRProxy;
    console.log('[kav-dlp] fetch/XHR monkeypatch installed (DEBUG - logs only)');
  })();

})();

function showPopup(hits) {
  const data = encodeURIComponent(hits.join("|"));
  chrome.runtime.sendMessage({action:"openPopup", hits: data});
}

  // Modal UI
  function createModal(hits) {
    removeModal();
    const modal = document.createElement('div');
    modal.id = 'kav-dlp-modal';
    modal.innerHTML = `
      <div class="kav-dlp-backdrop"></div>
      <div class="kav-dlp-card" role="dialog" aria-modal="true" aria-labelledby="kav-dlp-title">
        <div class="kav-dlp-header">
          <img src="${chrome.runtime.getURL('icons/icons.png')}" alt="Kavari DLP" />
          <div><h2 id="kav-dlp-title">Pengiriman Diblokir</h2><div class="kav-dlp-sub">Terdeteksi informasi sensitif (UU PDP)</div></div>
        </div>
        <div class="kav-dlp-body">
          <ul id="kav-dlp-list"></ul>
          <div class="kav-dlp-actions">
            <button id="kav-dlp-edit">Edit Email</button>
            <button id="kav-dlp-override">Kirim Sekali</button>
          </div>
        </div>
      </div>
    `;
    const style = document.createElement('style');
    style.id = 'kav-dlp-style';
    style.textContent = `
      .kav-dlp-backdrop{position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:2147483646;}
      .kav-dlp-card{position:fixed;left:50%;top:48%;transform:translate(-50%,-50%);width:460px;max-width:94%;background:linear-gradient(135deg,#07122b,#041025);color:#fff;border-radius:12px;padding:16px;z-index:2147483647;font-family:Inter,Arial,sans-serif;box-shadow:0 12px 40px rgba(2,6,23,0.7)}
      .kav-dlp-header{display:flex;gap:12px;align-items:center}
      .kav-dlp-header img{width:48px;height:48px;border-radius:8px}
      .kav-dlp-header h2{margin:0;font-size:18px}
      .kav-dlp-sub{font-size:13px;color:#c9d1d9;margin-top:4px}
      .kav-dlp-body{margin-top:12px}
      #kav-dlp-list{color:#ffd97a;max-height:160px;overflow:auto;padding-left:18px}
      .kav-dlp-actions{display:flex;gap:10px;margin-top:12px}
      #kav-dlp-edit{flex:1;padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:transparent;color:#bfe1ff;cursor:pointer}
      #kav-dlp-override{flex:1;padding:10px;border-radius:8px;border:0;background:linear-gradient(90deg,#06b6d4,#7c3aed);color:white;cursor:pointer}
    `;
    document.body.appendChild(style);
    document.body.appendChild(modal);

    const list = modal.querySelector('#kav-dlp-list');
    hits.forEach(h=>{
      const li = document.createElement('li');
      li.textContent = `${h.type}: ${h.matches.join(', ')}`;
      list.appendChild(li);
    });

    modal.querySelector('#kav-dlp-edit').addEventListener('click', ()=> removeModal());
    modal.querySelector('#kav-dlp-override').addEventListener('click', ()=> {
      window.dispatchEvent(new CustomEvent('kav-dlp-override'));
      removeModal();
    });
  }

  function removeModal() {
    const m = document.getElementById('kav-dlp-modal');
    const s = document.getElementById('kav-dlp-style');
    if (m) m.remove();
    if (s) s.remove();
    const b = document.querySelector('.kav-dlp-backdrop');
    if (b) b.remove();
  }

  // Gather text from compose window: body, subject, recipients
  function gatherComposeText(composeRoot) {
    let parts = [];
    try {
      const body = composeRoot.querySelector('[aria-label="Isi pesan"], [aria-label="Message Body"], [role="textbox"]');
      if (body) parts.push(body.innerText || body.textContent || '');
      const subj = composeRoot.querySelector('input[name="subjectbox"], input[placeholder="Subjek"], input[aria-label="Subject"]');
      if (subj) parts.push(subj.value || subj.getAttribute('value') || '');
      composeRoot.querySelectorAll('input[aria-label*="Kepada"], input[aria-label*="To"], input[aria-label*="CC"], input[aria-label*="BCC"]').forEach(i=> parts.push(i.value||''));
      parts.push(composeRoot.innerText || composeRoot.textContent || '');
    } catch(e){}
    return parts.join('\n');
  }

  // Hook send buttons in a compose window element
  function hookSendButtonInCompose(composeEl) {
    if (!composeEl) return;
    const sendBtns = composeEl.querySelectorAll('div[aria-label="Kirim"], div[aria-label="Send"], .T-I.J-J5-Ji.aoO.T-I-atl, [role="button"][data-tooltip^="Kirim"]');
    sendBtns.forEach(btn => {
      if (btn.dataset.kavBound) return;
      btn.dataset.kavBound = "1";
      btn.addEventListener('click', function(e) {
        try {
          if (composeEl.__kav_override) { delete composeEl.__kav_override; return; }
          const text = gatherComposeText(composeEl);
          const hits = scanText(text);
          if (hits.length) {
            e.stopImmediatePropagation();
            e.preventDefault();
            createModal(hits);
            const overrideHandler = ()=> { composeEl.__kav_override = true; window.removeEventListener('kav-dlp-override', overrideHandler); };
            window.addEventListener('kav-dlp-override', overrideHandler);
          }
        } catch(err){ console.error('kav-dlp hook err',err); }
      }, true);
    });
  }

  // Observe for compose windows created dynamically
  function observeComposes() {
    const composes = Array.from(document.querySelectorAll('div[role="dialog"], div[aria-label^="Kotak Tulis"], div[role="textbox"]')).filter(el=> el.querySelector && el.innerText.length>0);
    composes.forEach(c=> hookSendButtonInCompose(c));
  }

  const mo = new MutationObserver((mut)=> {
    try { observeComposes(); } catch(e){}
  });
  mo.observe(document.body, {childList:true, subtree:true});

  // initial
  setTimeout(()=> observeComposes(), 1500);
})();
