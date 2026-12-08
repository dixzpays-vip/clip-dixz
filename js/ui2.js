/* ---------- fitur tambahan: warna, elemen, undo, beranda, setelan ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const wireChips = (id, fn) => [...$(id).children].forEach(b => b.onclick = () => fn(b.dataset.v));

/* navigasi pintas */
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
  const [page, tool] = b.dataset.go.split(':');
  openPage(page);
  if (tool && !(S.tool === tool && !$('panel').hidden)) openTool(tool);
});

/* ---------- warna & putar ---------- */
const FXS = [['fbright', 'bright', '%'], ['fcontrast', 'contrast', '%'], ['fsat', 'sat', '%'], ['fsepia', 'sepia', '%'], ['fgray', 'gray', '%'], ['fhue', 'hue', '°'], ['fvig', 'vig', '%']];
function syncFx() {
  const f = S.fx;
  FXS.forEach(([id, k, u]) => slider(id, f[k], `${f[k]}${u}`));
  [...$('presets').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (f.preset || '')));
}
FXS.forEach(([id, k]) => range(id, v => { S.fx[k] = v; S.fx.preset = ''; syncFx(); render(); }));
wireChips('presets', v => { S.fx = { ...FX0, ...PRESETS[v], preset: v }; syncFx(); render(); });
on('fxReset', 'click', () => { S.fx = { ...FX0 }; syncFx(); render(); });
on('rot', 'click', () => { if (!S.media) return toast('Pilih video atau foto dulu.'); S.rot = ((S.rot || 0) + 1) % 4; resetPosition(); syncUI(); render(); });
on('flip', 'click', () => { if (!S.media) return toast('Pilih video atau foto dulu.'); S.flip = !S.flip; render(); });
range('tsh', v => { T().sh = v; syncUI(); render(); });

/* ---------- elemen tambahan ---------- */
[['lsh', 'sh'], ['lshb', 'shb'], ['lshd', 'shd'], ['lsw', 'sw'], ['lrad', 'rad'], ['lbw', 'bw'], ['lhr', 'hr'], ['lrot', 'rot']].forEach(([id, k]) => range(id, v => edit(k, v)));
on('lsc', 'input', () => edit('sc', $('lsc').value)); on('lbc', 'input', () => edit('bc', $('lbc').value)); on('lfill', 'input', () => edit('color', $('lfill').value));
on('lsq', 'change', () => edit('sq', $('lsq').checked)); on('lflip', 'change', () => edit('flip', $('lflip').checked));
wireChips('lalign', v => edit('align', v));
on('addRect', 'click', () => addLayer({ type: 'shape', size: 560, hr: 60, color: '#f07a2b', rad: 12 }));
on('addOval', 'click', () => addLayer({ type: 'shape', size: 400, hr: 100, color: '#2c9e9b', rad: 100 }));
document.querySelectorAll('#emoji button').forEach(b => b.onclick = () => addLayer({ type: 'text', text: b.dataset.e, size: 170, color: '#ffffff', font: 'system-ui, "Noto Color Emoji", "Apple Color Emoji", sans-serif', box: false, boxColor: '#000000' }));

/* ---------- undo / redo ---------- */
const HK = ['mode', 'crop', 'rot', 'flip', 'y', 'defY', 'x', 'zoom', 'blur', 'shadow', 'blackY', 't', 'card', 'news', 'layers', 'fx'];
const REFS = [], HS = { stack: [], i: 0 };
const isRef = v => v && typeof v === 'object' && ((typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) || v instanceof HTMLCanvasElement || v instanceof HTMLVideoElement);
const refOf = o => { let i = REFS.indexOf(o); if (i < 0) i = REFS.push(o) - 1; return i; };
function snap() {
  const o = {}; for (const k of HK) o[k] = S[k]; o.selI = S.layers.indexOf(S.sel);
  return JSON.stringify(o, (k, v) => isRef(v) ? { __r: refOf(v) } : v);
}
function histApply(str) {
  const o = JSON.parse(str, (k, v) => v && v.__r !== undefined ? REFS[v.__r] : v);
  for (const k of HK) S[k] = o[k];
  S.sel = S.layers[o.selI] || null;
  $('text').value = T().text; buildColors(); syncUI(); drawText(); render();
}
function histReset() { HS.stack = [snap()]; HS.i = 0; syncTop(); }
function commit() {
  if (S.busy || !HS.stack.length) return;
  const s = snap();
  if (s === HS.stack[HS.i]) return;
  HS.stack.length = HS.i + 1; HS.stack.push(s); if (HS.stack.length > 60) HS.stack.shift(); HS.i = HS.stack.length - 1; syncTop();
}
function undo() { commit(); if (HS.i > 0) { HS.i--; histApply(HS.stack[HS.i]); syncTop(); } }
function redo() { if (HS.i < HS.stack.length - 1) { HS.i++; histApply(HS.stack[HS.i]); syncTop(); } }
function syncTop() {
  $('undo').disabled = HS.i <= 0; $('redo').disabled = HS.i >= HS.stack.length - 1;
}
let commitTimer = 0;
['change', 'pointerup', 'keyup', 'click'].forEach(ev => document.addEventListener(ev, e => {
  if (e.target.closest && e.target.closest('#undo,#redo')) return;
  clearTimeout(commitTimer); commitTimer = setTimeout(commit, 320);
}, true));
on('undo', 'click', undo); on('redo', 'click', redo);

/* ---------- beranda: riwayat ---------- */
function logHist(name, size) {
  const h = store.get('clipHist', []); h.unshift({ n: name, s: size, t: Date.now() }); store.set('clipHist', h.slice(0, 30)); homeInfo();
}
function homeInfo() {
  const h = store.get('clipHist', []), box = $('hist'); box.textContent = '';
  $('statOut').textContent = h.length;
  if (!h.length) { const d = document.createElement('div'); d.textContent = 'Belum ada hasil.'; box.appendChild(d); }
  h.slice(0, 6).forEach(x => {
    const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('i');
    a.textContent = x.n.replace(/^clip-/, ''); b.textContent = `${(x.s / 1048576).toFixed(1)}MB`; d.append(a, b); box.appendChild(d);
  });
}

/* ---------- setelan ---------- */
function applyTheme(t) { document.documentElement.dataset.theme = t; [...$('themes').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t)); }
applyTheme(store.get('clipTheme', 'light'));
wireChips('themes', v => { applyTheme(v); store.set('clipTheme', v); });
on('wipe', 'click', () => {
  ['clipBrand2', 'clipHist', 'clipTheme'].forEach(store.del);
  try { indexedDB.deleteDatabase('clipFonts'); } catch {}
  homeInfo(); toast('Data tersimpan dihapus. Muat ulang halaman untuk kembali ke awal.');
});
