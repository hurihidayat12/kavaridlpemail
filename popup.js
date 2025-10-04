document.addEventListener('DOMContentLoaded', ()=>{
  const enabled = document.getElementById('enabled');
  const patterns = {
    nik: {label:'NIK (16 digit)', enabled:true},
    npwp: {label:'NPWP (15 digit)', enabled:true},
    phone: {label:'Nomor Telepon (08/ +62)', enabled:true},
    credit_card: {label:'Nomor Kartu Kredit', enabled:true},
    bank_account: {label:'Nomor Rekening', enabled:true},
    email: {label:'Alamat Email', enabled:false}
  };
  const pdiv = document.getElementById('patterns');
  Object.keys(patterns).forEach(k=>{
    const d = document.createElement('label');
    d.innerHTML = `<input type="checkbox" data-key="${k}" ${patterns[k].enabled?'checked':''}/> ${patterns[k].label}`;
    pdiv.appendChild(d);
  });
  chrome.storage.sync.get(['enabled','pats'], (res)=>{
    if (res.enabled !== undefined) enabled.checked = res.enabled;
    if (res.pats) {
      document.querySelectorAll('#patterns input[type=checkbox]').forEach(cb=>{
        const k = cb.dataset.key;
        if (res.pats[k] === false) cb.checked = false;
      });
    }
  });
  document.getElementById('save').addEventListener('click', ()=>{
    const pats = {};
    document.querySelectorAll('#patterns input[type=checkbox]').forEach(cb=> pats[cb.dataset.key]=cb.checked );
    chrome.storage.sync.set({enabled: enabled.checked, pats});
    const saved = document.createElement('div'); saved.textContent='Tersimpan!'; saved.style.marginTop='8px'; document.body.appendChild(saved);
  });
});
