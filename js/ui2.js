/* ---------- fitur tambahan: warna, elemen, undo, seri, beranda, setelan ---------- */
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
const HK = ['mode', 'crop', 'rot', 'flip', 'y', 'defY', 'x', 'zoom', 'blur', 'shadow', 'blackY', 't', 'card', 'layers', 'fx', 'dur', 'trans', 'kb'];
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
  $('slideLabel').textContent = S.slides.length > 1 ? `Slide ${S.cur + 1} dari ${S.slides.length}` : 'Geser dan cubit di pratinjau';
}
let commitTimer = 0;
['change', 'pointerup', 'keyup', 'click'].forEach(ev => document.addEventListener(ev, e => {
  if (e.target.closest && e.target.closest('#undo,#redo')) return;
  clearTimeout(commitTimer); commitTimer = setTimeout(commit, 320);
}, true));
on('undo', 'click', undo); on('redo', 'click', redo);

/* ---------- seri: beberapa slide ---------- */
const PK = ['mode', 'media', 'kind', 'file', 'url', 'crop', 'rot', 'flip', 'y', 'defY', 'x', 'zoom', 'blur', 'shadow', 'blackY', 't', 'card', 'layers', 'sel', 'fx', 'dur', 'trans', 'kb'];
const grab = () => { const o = {}; for (const k of PK) o[k] = S[k]; return o; };
const put = o => { for (const k of PK) S[k] = o[k]; };
const saveCur = () => { if (S.slides.length) S.slides[S.cur] = grab(); };
const blankFrom = src => ({
  mode: src.mode, media: null, kind: null, file: null, url: null, crop: null, rot: 0, flip: false, y: 0, defY: 0, x: 0, zoom: 1.24,
  blur: src.blur, shadow: src.shadow, blackY: src.blackY, t: JSON.parse(JSON.stringify(src.t)), card: { ...src.card, x: 0, y: 0, zoom: 1 },
  layers: src.layers.map(l => ({ ...l })), sel: null, fx: { ...src.fx }, dur: src.dur, trans: src.trans, kb: src.kb
});
function withSlide(sl, fn) {
  const saved = grab(); put(sl);
  try { drawText(); return fn(); } finally { put(saved); drawText(); }
}
function afterSwitch() {
  $('fileName').textContent = S.file ? S.file.name : 'Belum ada file';
  $('transport').hidden = S.kind !== 'video';
  $('file').accept = S.mode === 'kartu' || S.slides.length > 1 ? 'image/*' : 'video/*,image/*';
  $('text').value = T().text; buildColors(); syncUI(); drawText(); render(); histReset();
}
function goSlide(i) {
  saveCur(); S.media?.pause?.(); put(S.slides[i]); S.cur = i;
  if (S.media && S.kind === 'image' && !S.y && !S.defY) resetPosition();
  afterSwitch();
}
function addSlide(dup) {
  if (S.kind === 'video') return toast('Seri cuma untuk foto. Ganti media slide ini dengan foto dulu.');
  if (!S.slides.length) { S.slides = [grab()]; S.cur = 0; }
  saveCur();
  const src = S.slides[S.cur], n = blankFrom(src);
  if (dup) Object.assign(n, { media: src.media, kind: src.kind, file: src.file, url: src.url, crop: src.crop && { ...src.crop }, rot: src.rot, flip: src.flip, y: src.y, defY: src.defY, x: src.x, zoom: src.zoom, card: { ...src.card } });
  S.slides.splice(S.cur + 1, 0, n); goSlide(S.cur + 1);
  return n;
}
function moveSlide(d) {
  if (S.slides.length < 2) return; saveCur();
  const j = S.cur + d; if (j < 0 || j >= S.slides.length) return;
  [S.slides[S.cur], S.slides[j]] = [S.slides[j], S.slides[S.cur]]; S.cur = j; buildSeri();
}
function delSlide() {
  if (S.slides.length < 2) return toast('Minimal ada satu slide.');
  saveCur(); const gone = S.slides.splice(S.cur, 1)[0];
  if (gone.url && !S.slides.some(s => s.url === gone.url)) URL.revokeObjectURL(gone.url);
  S.cur = Math.min(S.cur, S.slides.length - 1); put(S.slides[S.cur]);
  if (S.slides.length === 1) S.slides = [];
  afterSwitch(); buildSeri();
}
function thumbOf(sl) {
  const c = mk(152, 270), g = c.getContext('2d');
  try { withSlide(sl, () => { const [f, fg] = cleanCanvas(); render(fg, S.media); g.drawImage(f, 0, 0, c.width, c.height); }); } catch { g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height); }
  return c;
}
function buildSeri() {
  if (S.slides.length) saveCur();
  const list = S.slides.length ? S.slides : [grab()], box = $('strip'); box.textContent = '';
  list.forEach((sl, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'slide';
    const n = document.createElement('span'); n.textContent = i + 1;
    b.append(thumbOf(sl), n); b.setAttribute('aria-pressed', i === S.cur);
    b.onclick = () => { if (S.slides.length) { goSlide(i); buildSeri(); } };
    box.appendChild(b);
  });
  slider('sdur', Math.round(S.dur * 10), `${S.dur.toFixed(1)} dtk`);
  [...$('strans').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.trans));
  [...$('skb').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.kb));
  const total = list.reduce((a, s) => a + s.dur, 0);
  $('seriInfo').textContent = `${list.length} slide, total ${total.toFixed(1)} dtk.`;
  $('musicName').textContent = S.music ? S.music.name : 'Tanpa musik'; $('musicClear').hidden = !S.music;
  slider('mvol', S.musicVol, `${S.musicVol}%`);
  syncTop();
}
on('sAdd', 'click', () => { if (addSlide(false) === undefined) return; openPage('editor'); openTool('media'); toast('Pilih foto untuk slide baru.'); });
on('sDup', 'click', () => { if (addSlide(true) === undefined) return; buildSeri(); });
on('sLeft', 'click', () => moveSlide(-1)); on('sRight', 'click', () => moveSlide(1)); on('sDel', 'click', delSlide);
on('sEdit', 'click', () => openPage('editor'));
range('sdur', v => { S.dur = v / 10; slider('sdur', v, `${S.dur.toFixed(1)} dtk`); buildSeriInfo(); });
function buildSeriInfo() { const list = S.slides.length ? S.slides : [grab()]; saveCur(); $('seriInfo').textContent = `${list.length} slide, total ${list.reduce((a, s) => a + s.dur, 0).toFixed(1)} dtk.`; }
wireChips('strans', v => { S.trans = v; buildSeri(); });
wireChips('skb', v => { S.kb = v; buildSeri(); });
pickFile('musicFile', f => { S.music = f; buildSeri(); toast('Musik dipilih.'); });
on('musicClear', 'click', () => { S.music = null; buildSeri(); });
range('mvol', v => { S.musicVol = v; slider('mvol', v, `${v}%`); });

function seriList() { if (S.slides.length) saveCur(); return S.slides.length ? S.slides : [grab()]; }
function seriCheck() {
  const list = seriList();
  if (list.some(s => !s.media)) return 'Ada slide yang belum ada fotonya.';
  if (list.length > 1 && list.some(s => s.kind === 'video')) return 'Seri cuma untuk foto.';
  return '';
}
function prepSeries() {
  const list = seriList();
  return {
    cvs: list.map(sl => withSlide(sl, () => { const [c, g] = cleanCanvas(); render(g, S.media); return c; })),
    metas: list.map(s => ({ dur: s.dur, trans: s.trans, kb: s.kb }))
  };
}
async function exportSeriesNow() { const e = seriCheck(); if (e) throw new Error(e); const { cvs, metas } = prepSeries(); return exportSeries(cvs, metas); }
let seriRaf = 0;
function stopSeri() { cancelAnimationFrame(seriRaf); seriRaf = 0; $('sPlay').textContent = '▶ Putar seri'; }
on('sPlay', 'click', () => {
  if (seriRaf) return stopSeri();
  const e = seriCheck(); if (e) return toast(e);
  outputBuffers = makeBuffers();
  const { cvs, metas } = prepSeries(), total = metas.reduce((a, m) => a + m.dur, 0);
  const sv = $('seriView'), sg = sv.getContext('2d'), [o, og] = cleanCanvas(), t0 = performance.now();
  $('sPlay').textContent = '■ Berhenti';
  const step = () => {
    const t = (performance.now() - t0) / 1000;
    if (t > total) return stopSeri();
    compose(og, cvs, metas, t); sg.drawImage(o, 0, 0, sv.width, sv.height); seriRaf = requestAnimationFrame(step);
  };
  seriRaf = requestAnimationFrame(step);
});

/* ---------- beranda: riwayat ---------- */
function logHist(name, size) {
  const h = store.get('clipHist', []); h.unshift({ n: name, s: size, t: Date.now() }); store.set('clipHist', h.slice(0, 30)); homeInfo();
}
function homeInfo() {
  const h = store.get('clipHist', []), box = $('hist'); box.textContent = '';
  $('statOut').textContent = h.length; $('statSeri').textContent = Math.max(1, S.slides.length);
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
