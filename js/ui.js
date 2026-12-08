function say(msg, bad) { $('status').textContent = msg; $('status').classList.toggle('bad', !!bad); if (bad) toast(msg); }
let toastTimer;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3500); }

/* ---------- posisi media ---------- */
function setY(y) { if (!S.media) return; S.y = Math.round(Math.max(S.defY - 1200, Math.min(S.defY + 1200, y))); syncUI(); render(); }
function setX(x) { if (!S.media) return; const max = Math.max(0, Math.round((fgSize()[0] - W) / 2)); S.x = Math.round(Math.max(-max, Math.min(max, x))); syncUI(); render(); }
const defZoom = () => { const [mw, mh] = mediaSize(); return Math.max(1, Math.min(3, 754 / (mh * W / mw))); };
function setZoom(z) {
  if (!S.media) return;
  const move = S.y - S.defY;
  S.zoom = Math.max(1, Math.min(3, z));
  S.defY = Math.round((H - fgSize()[1]) / 2);
  S.y = S.defY + move; setX(S.x);
}
function resetPosition() {
  S.x = 0; Object.assign(S.card, { x: 0, y: 0, zoom: 1 }); Object.assign(S.news, { x: 0, y: 0, zoom: 1 });
  if (S.media) {
    if (S.mode === 'blur') { S.zoom = defZoom(); S.defY = Math.round((H - fgSize()[1]) / 2); }
    else { const h = mediaH(); S.defY = h >= 1700 ? REF_SHIFT : Math.round((1100 - h) / 2); }
    S.y = S.defY;
  }
}

/* ---------- navigasi ---------- */
const photoOnly = () => S.mode === 'kartu' || S.mode === 'berita';
function openPage(name) {
  if (S.busy && name !== 'hasil') return;
  S.page = name;
  document.querySelectorAll('[data-page]').forEach(p => p.hidden = p.dataset.page !== name);
  document.querySelectorAll('[data-nav]').forEach(b => b.setAttribute('aria-current', b.dataset.nav === name ? 'page' : 'false'));
  if (name !== 'editor') S.media?.pause?.();
  if (name === 'beranda') { thumbs(); homeInfo(); }
  if (name === 'editor') { drawText(); render(); syncUI(); }
  if (name === 'hasil') { const vid = S.kind === 'video' && !photoOnly(); $('export').textContent = vid ? 'Buat video MP4' : 'Buat gambar PNG'; $('videoOnly').hidden = !vid; $('frame').textContent = 'Simpan tampilan sekarang sebagai gambar'; }
}
function openTool(name) {
  const same = S.tool === name && !$('panel').hidden;
  S.tool = name;
  $('panel').hidden = same; // ketuk lagi untuk memperbesar pratinjau
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-selected', !same && b.dataset.tool === name));
  document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== name);
  syncUI(); render();
}
function setTemplate(mode) {
  S.mode = mode; resetPosition();
  $('text').value = T().text;
  $('file').accept = mode === 'kartu' || mode === 'berita' ? 'image/*' : 'video/*,image/*';
  $('text').style.textTransform = mode === 'berita' ? 'none' : 'uppercase';
  buildColors(); syncUI(); refresh();
  if (photoOnly() && S.kind === 'video') toast('Template ini khusus foto. Pilih foto di menu Media.');
}
// gambar kecil tiap template, memakai renderer yang sama
function thumbs() {
  const keep = { crop: S.crop, rot: S.rot, flip: S.flip, fx: S.fx, mode: S.mode, media: S.media, kind: S.kind, y: S.y, defY: S.defY, x: S.x, zoom: S.zoom, sel: S.sel, layers: S.layers, card: { ...S.card }, news: { ...S.news } };
  const sample = (w, h) => { const c = mk(w, h), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2d6a72'); gr.addColorStop(1, '#d59a5c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#f1d7bd'; g.beginPath(); g.arc(w / 2, h * .36, h * .13, 0, 7); g.fill(); g.fillStyle = '#243552'; g.beginPath(); g.ellipse(w / 2, h * .82, w * .22, h * .32, 0, 0, 7); g.fill(); return c; };
  S.layers = []; S.sel = null; S.rot = 0; S.flip = false; S.fx = { ...FX0 }; if (S.kind !== 'image') S.crop = null;
  for (const mode of Object.keys(NAMES)) {
    const own = keep.media && keep.kind === 'image';
    S.mode = mode; S.media = own ? keep.media : mode === 'blur' ? sample(1280, 720) : sample(1080, 1500); S.kind = 'image';
    resetPosition(); drawText();
    const c = $(`thumb-${mode}`), g = c.getContext('2d'), full = mk(W, H);
    render(full.getContext('2d')); g.drawImage(full, 0, 0, c.width, c.height);
    $(`card-${mode}`).setAttribute('aria-pressed', mode === keep.mode);
  }
  const card = keep.card, news = keep.news; delete keep.card; delete keep.news; Object.assign(S, keep); Object.assign(S.card, card); Object.assign(S.news, news);
  drawText();
}

/* ---------- sinkron kontrol ---------- */
const px = d => d === 0 ? 'standar' : `${d < 0 ? 'naik' : 'turun'} ${Math.abs(Math.round(d))}`;
function slider(id, value, label) { $(id).value = value; if ($(`${id}Val`)) $(`${id}Val`).textContent = label; }
function syncUI() {
  const m = S.mode, st = T();
  $('tplName').textContent = NAMES[m];
  document.querySelectorAll('[data-only]').forEach(e => e.hidden = !e.dataset.only.split(' ').includes(m));
  slider('pos', S.y - S.defY, px(S.y - S.defY));
  const max = m === 'blur' && S.media ? Math.max(0, Math.round((fgSize()[0] - W) / 2)) : 0;
  $('posx').min = -max; $('posx').max = max; slider('posx', S.x, S.x);
  slider('zoom', Math.round(S.zoom * 100), `${Math.round(S.zoom * 100)}%`);
  slider('blur', S.blur, `${S.blur}%`); slider('shadow', S.shadow, `${S.shadow}%`);
  slider('black', S.blackY, px(S.blackY));
  slider('czoom', Math.round(S.card.zoom * 100), `${Math.round(S.card.zoom * 100)}%`);
  slider('cblur', S.card.blur, `${S.card.blur}%`); slider('cshadow', S.card.shadow, `${S.card.shadow}%`);
  slider('cfadeY', S.card.fadeY, px(S.card.fadeY)); slider('cheadFade', S.card.headFade, S.card.headFade ? `${S.card.headFade}%` : 'mati');
  const N = S.news;
  slider('nzoom', Math.round(N.zoom * 100), `${Math.round(N.zoom * 100)}%`); slider('nblur', N.blur, `${N.blur}%`); slider('nshadow', N.shadow, `${N.shadow}%`); slider('ndimbg', N.bgDim, `${N.bgDim}%`);
  slider('nfadeX', N.fadeX, `${N.fadeX}%`); slider('nfadeS', N.fadeStr, `${N.fadeStr}%`); slider('ndim', N.dim, `${N.dim}%`);
  slider('nsize', N.size, `${N.size}px`); slider('nwidth', N.width, `${N.width}px`); slider('ntexty', N.textY, px(N.textY));
  $('nauto').checked = N.auto; $('nsizeRow').hidden = N.auto; $('nsrcOn').checked = N.srcOn; $('nsrc').value = N.src; $('ncolor').value = N.color; $('nbgClear').hidden = !N.bg;
  $('cfade').checked = S.card.fade; $('bgClear').hidden = !S.card.bg;
  slider('tbold', st.bAdj || 0, `${(st.bAdj || 0) / 10}`); slider('tls', st.lAdj || 0, `${(st.lAdj || 0) / 10}`); slider('tpos', st.textY, px(st.textY)); slider('size', Math.round(st.scale * 100), `${Math.round(st.scale * 100)}%`);
  slider('tsh', st.sh || 0, `${st.sh || 0}%`);
  $('textOn').checked = st.textOn;
  syncFx?.();
  markFonts();
  syncLayers();
}
function buildColors() {
  const box = $('colors'); box.textContent = '';
  T().text.replace(/\s+$/, '').toUpperCase().split('\n').forEach((line, i) => {
    if (!line) return;
    const row = document.createElement('div'); row.className = 'crow';
    const label = document.createElement('span'); label.textContent = line; row.appendChild(label);
    const set = c => { T().colors[i] = c; buildColors(); refresh(); };
    for (const [c, name] of [[WHITE, 'Putih'], [ACCENT[S.mode], 'Biru']]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = c;
      b.setAttribute('aria-label', `${name} baris ${i + 1}`); b.setAttribute('aria-pressed', colorOf(i).toUpperCase() === c);
      b.onclick = () => set(c); row.appendChild(b);
    }
    const p = document.createElement('input'); p.type = 'color'; p.value = colorOf(i).toLowerCase(); p.setAttribute('aria-label', `Warna lain baris ${i + 1}`);
    p.oninput = () => { T().colors[i] = p.value; refresh(); }; p.onchange = () => set(p.value);
    row.appendChild(p); box.appendChild(row);
  });
}

/* ---------- font buatan sendiri: disimpan di IndexedDB ---------- */
const fontDB = () => new Promise((ok, no) => { try { const r = indexedDB.open('clipFonts', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
async function saveFont(rec) { try { const db = await fontDB(); db.transaction('f', 'readwrite').objectStore('f').put(rec); } catch { /* tidak apa-apa kalau tidak bisa disimpan */ } }
async function savedFonts() { try { const db = await fontDB(); return await new Promise(ok => { const q = db.transaction('f').objectStore('f').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); }); } catch { return []; } }

/* ---------- pilihan font ---------- */
const fontList = [];
async function addFace(id, data, name, hide) {
  try { const face = new FontFace(id, data); await face.load(); document.fonts.add(face); if (!hide) fontList.push({ id, name }); }
  catch { toast(`Font ${name} gagal dimuat.`); }
}
function buildFonts() {
  const fill = (boxId, items, pick) => {
    const box = $(boxId); box.textContent = '';
    for (const f of items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'font'; b.dataset.font = f.id || '';
      b.style.fontFamily = f.id || 'inherit'; b.textContent = f.name; b.onclick = () => pick(f.id || null);
      box.appendChild(b);
    }
  };
  fill('titleFonts', [{ id: '', name: 'Sesuai referensi' }, ...fontList], id => { T().font = id; markFonts(); refresh(); });
  fill('layerFonts', fontList, id => edit('font', id));
  markFonts();
}
function markFonts() {
  const mark = (box, id) => [...$(box).children].forEach(b => b.setAttribute('aria-pressed', b.dataset.font === id));
  mark('titleFonts', T().font || ''); mark('layerFonts', S.sel?.font || '');
}

/* ---------- potong media ---------- */
const Crop = { rect: null, ratio: 0, drag: null, size: [1, 1] };
const RATIOS = [['Bebas', 0], ['Asli', -1], ['1:1', 1], ['4:5', .8], ['9:16', .5625], ['16:9', 16 / 9]];
function openCrop() {
  if (!S.media) return toast('Pilih video atau foto dulu.');
  S.media.pause?.();
  const [w, h] = sizeOf(S.media), c = $('cropCanvas'), k = Math.min(1, 900 / Math.max(w, h));
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(S.media, 0, 0, c.width, c.height);
  Crop.size = [c.width, c.height]; Crop.rect = { ...(S.crop || { x: 0, y: 0, w: 1, h: 1 }) }; Crop.ratio = 0;
  $('cropper').hidden = false; fitCrop(); drawCrop(); markRatio();
}
function fitCrop() {
  const stage = $('cropStage').getBoundingClientRect(), [w, h] = Crop.size, k = Math.min(stage.width / w, stage.height / h);
  $('cropArea').style.width = `${w * k}px`; $('cropArea').style.height = `${h * k}px`;
}
function drawCrop() {
  const r = Crop.rect, s = $('cropBox').style;
  s.left = `${r.x * 100}%`; s.top = `${r.y * 100}%`; s.width = `${r.w * 100}%`; s.height = `${r.h * 100}%`;
  $('cropInfo').textContent = `${Math.round(r.w * sizeOf(S.media)[0])} × ${Math.round(r.h * sizeOf(S.media)[1])} px`;
}
const markRatio = () => [...$('ratios').children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.ratio === Crop.ratio));
function setRatio(value) {
  Crop.ratio = value;
  const [w, h] = Crop.size;
  if (value) {
    const target = value < 0 ? w / h : value, rw = Math.min(1, target * h / w), rh = rw * w / h / target;
    Crop.rect = { x: (1 - rw) / 2, y: (1 - rh) / 2, w: rw, h: rh };
  }
  markRatio(); drawCrop();
}
function moveCrop(dx, dy) {
  const { start: s, corner } = Crop.drag, min = .08, [W0, H0] = Crop.size;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (!corner) { Crop.rect = { ...s, x: clamp(s.x + dx, 0, 1 - s.w), y: clamp(s.y + dy, 0, 1 - s.h) }; return drawCrop(); }
  const left = corner.includes('w'), top = corner.includes('n');
  const ax = left ? s.x + s.w : s.x, ay = top ? s.y + s.h : s.y; // sudut seberang tetap
  const maxW = left ? ax : 1 - ax, maxH = top ? ay : 1 - ay;
  let w = clamp(s.w + (left ? -dx : dx), min, maxW), h = clamp(s.h + (top ? -dy : dy), min, maxH);
  if (Crop.ratio) {
    const target = Crop.ratio < 0 ? W0 / H0 : Crop.ratio, perW = W0 / (H0 * target);
    h = w * perW; if (h > maxH) { h = maxH; w = h / perW; }
  }
  Crop.rect = { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h };
  drawCrop();
}
function closeCrop(apply) {
  if (apply) {
    const r = Crop.rect;
    S.crop = r.w > .995 && r.h > .995 ? null : { ...r };
    resetPosition(); syncUI(); refresh();
  }
  $('cropper').hidden = true; Crop.drag = null;
}
function setupCrop() {
  for (const [name, value] of RATIOS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.ratio = value; b.textContent = name;
    b.onclick = () => setRatio(value); $('ratios').appendChild(b);
  }
  const box = $('cropBox');
  box.onpointerdown = e => { e.preventDefault(); box.setPointerCapture(e.pointerId); Crop.drag = { px: e.clientX, py: e.clientY, start: { ...Crop.rect }, corner: e.target.dataset.corner }; };
  box.onpointermove = e => {
    if (!Crop.drag) return;
    const r = $('cropArea').getBoundingClientRect();
    moveCrop((e.clientX - Crop.drag.px) / r.width, (e.clientY - Crop.drag.py) / r.height);
  };
  box.onpointerup = box.onpointercancel = () => Crop.drag = null;
  $('cropOpen').onclick = openCrop;
  $('cropCancel').onclick = () => closeCrop(false);
  $('cropApply').onclick = () => closeCrop(true);
  $('cropReset').onclick = () => { Crop.rect = { x: 0, y: 0, w: 1, h: 1 }; setRatio(0); };
  addEventListener('resize', () => { if (!$('cropper').hidden) fitCrop(); });
}
setupCrop();

/* ---------- elemen tambahan ---------- */
const layerName = L => L.type === 'text' ? (L.text.split('\n')[0] || 'Teks kosong') : L.type === 'shape' ? 'Bentuk' : 'Foto';
const LDEF = { x: W / 2, y: 760, opacity: 1, rot: 0, sh: 0, shb: 20, shd: 8, sw: 0, sc: '#000000', align: 'center', rad: 0, bw: 0, bc: '#ffffff', sq: false, flip: false, hr: 100 };
function syncLayers() {
  const list = $('layerList'); list.textContent = '';
  S.layers.forEach((L, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = `${i + 1}. ${layerName(L).slice(0, 14)}`;
    b.setAttribute('aria-pressed', L === S.sel); b.onclick = () => { S.sel = L; syncLayers(); render(); }; list.appendChild(b);
  });
  const L = S.sel;
  $('layerEdit').hidden = !L; $('layerHint').hidden = !!S.layers.length;
  if (!L) return;
  const t = L.type;
  $('isText').hidden = t !== 'text'; $('isImage').hidden = t !== 'image'; $('isShape').hidden = t !== 'shape'; $('fBentuk').hidden = t === 'text';
  if (t === 'text') {
    if (document.activeElement !== $('ltext')) $('ltext').value = L.text;
    $('lcolor').value = L.color; $('lbox').checked = L.box; $('lboxColor').value = L.boxColor; $('lsw').value = L.sw || 0; $('lswVal').textContent = L.sw || 0; $('lsc').value = L.sc || '#000000';
    [...$('lalign').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (L.align || 'center'))); markFonts();
  } else if (t === 'image') { $('lsq').checked = !!L.sq; $('lflip').checked = !!L.flip; }
  else { $('lfill').value = L.color; slider('lhr', L.hr || 100, `${L.hr || 100}%`); }
  if (t !== 'text') { slider('lrad', L.rad || 0, `${L.rad || 0}%`); slider('lbw', L.bw || 0, L.bw || 0); $('lbc').value = L.bc || '#ffffff'; }
  slider('lsh', L.sh || 0, `${L.sh || 0}%`); slider('lshb', L.shb ?? 20, L.shb ?? 20); slider('lshd', L.shd ?? 8, L.shd ?? 8);
  const [min, max] = t === 'text' ? [20, 220] : [40, 1080];
  $('lsize').min = min; $('lsize').max = max; slider('lsize', L.size, Math.round(L.size)); slider('lrot', L.rot || 0, `${L.rot || 0}°`); slider('lop', Math.round(L.opacity * 100), `${Math.round(L.opacity * 100)}%`);
}
function addLayer(L) { $('panel').scrollTop = 0; S.layers.push(Object.assign({}, LDEF, L)); S.sel = S.layers[S.layers.length - 1]; syncLayers(); render(); }
const edit = (key, value) => { if (!S.sel) return; S.sel[key] = value; syncLayers(); render(); };

/* ---------- muat file ---------- */
async function loadFile(file) {
  if (!file || S.busy) return;
  const isVideo = file.type.startsWith('video') || /\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name);
  if (isVideo && photoOnly()) return toast('Template ini cuma untuk foto.');
  const url = URL.createObjectURL(file), id = ++S.loadId;
  toast('Memuat…');
  try {
    let el;
    if (isVideo) {
      el = document.createElement('video');
      el.playsInline = true; el.preload = 'auto'; el.loop = true; el.className = 'offscreen';
      await new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = no; el.src = url; document.body.appendChild(el); el.load(); });
      if (!el.videoWidth) throw new Error('kosong');
    } else el = await createImageBitmap(file);
    if (id !== S.loadId) { el.remove?.(); el.close?.(); URL.revokeObjectURL(url); return; }
    if (S.kind === 'video') { S.media.pause(); S.media.remove(); } else S.media?.close();
    if (S.url) URL.revokeObjectURL(S.url);
    S.crop = null; S.rot = 0; S.flip = false; S.media = el; S.kind = isVideo ? 'video' : 'image'; S.file = file; S.url = url;
    $('fileName').textContent = file.name; $('transport').hidden = !isVideo;
    // video melebar di template Judul Hitam otomatis pindah ke Blur Video
    const [w, h] = mediaSize();
    if (S.mode === 'hitam' && w > h) setTemplate('blur'); else { resetPosition(); syncUI(); refresh(); }
    if (isVideo) { el.onseeked = () => { if (!S.busy) render(); }; el.currentTime = Math.min(.05, el.duration / 2); }
    $('toast').hidden = true;
  } catch { URL.revokeObjectURL(url); toast('File tidak bisa dibuka. Coba MP4, JPG, atau PNG.'); }
}

/* ---------- brand ---------- */
function saveBrand() {
  try {
    const c = mk(256, 256); circle(c.getContext('2d'), S.brand.avatar, 128, 128, 128);
    localStorage.setItem('clipBrand2', JSON.stringify({ name: S.brand.name, header: S.brand.header, center: S.brand.center, avatar: c.toDataURL('image/png') }));
  } catch {}
}
const fromB64 = (b64, type) => createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type }));
async function loadBrand() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('clipBrand2')); } catch {}
  if (saved) Object.assign(S.brand, { name: saved.name, header: saved.header, center: saved.center });
  try { S.brand.avatar = saved?.avatar ? await fromB64(saved.avatar.split(',')[1], 'image/png') : await createImageBitmap(await (await fetch('assets/avatar.jpg')).blob()); } catch {}
  $('bname').value = S.brand.name; $('bheader').checked = S.brand.header; $('bcenter').checked = S.brand.center;
  showAvatar();
}
function showAvatar() { const c = $('avatarView'); c.getContext('2d').clearRect(0, 0, c.width, c.height); circle(c.getContext('2d'), S.brand.avatar, 80, 80, 80); }

/* ---------- hasil ---------- */
const asFile = o => new File([o.blob], o.name, { type: o.blob.type });
function addResult(blob, name, note) {
  const item = { blob, name }, row = document.createElement('div'); row.className = 'card';
  const info = document.createElement('p'); info.className = 'mute'; info.textContent = `${name}, ${(blob.size / 1048576).toFixed(1)} MB.${note || ''}`;
  const actions = document.createElement('div'); actions.className = 'row';
  const button = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.onclick = fn; actions.appendChild(b); };
  button('Simpan file', 'primary', async () => { try { await saveBlob(item.blob, item.name); toast('Tersimpan.'); } catch (e) { toast(e.code === 'declined' ? 'Dibatalkan.' : `Gagal menyimpan: ${e.message}`); } });
  if (navigator.canShare?.({ files: [asFile(item)] })) button('Bagikan', '', () => navigator.share({ files: [asFile(item)] }).catch(e => { if (e.name !== 'AbortError') toast('Tidak bisa dibagikan.'); }));
  row.append(info, actions); $('results').prepend(row);
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/\D/g, '');
async function stillImage() {
  outputBuffers = makeBuffers();
  const [out, g] = cleanCanvas(); drawText();
  render(g, S.kind === 'video' ? await currentFrame() : S.media);
  const blob = await new Promise(r => out.toBlob(r, 'image/png'));
  if (!blob) throw new Error('memori tidak cukup');
  return blob;
}
// gambar dari video diambil lewat decoder supaya boleh diekspor
async function currentFrame() {
  const source = await readTrack();
  if (!source) return S.media;
  const at = S.media.currentTime, [c, g] = cleanCanvas(...sizeOf(S.media)); // ukuran asli, dipotong saat render
  let done = false;
  const { rotation } = source.track;
  await decodeFrames(source.track, source.configs[0], f => {
    if (done) return;
    const w = f.displayWidth, h = f.displayHeight, k = rotation % 180 ? c.width / h : c.width / w;
    g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); g.rotate(rotation * Math.PI / 180); g.drawImage(f, -w / 2, -h / 2, w, h);
    done = f.timestamp / 1e6 >= at - .02;
  }, () => false, () => done);
  return c;
}
async function doExport(still) {
  if (S.busy) return;
  if (!S.media) return say('Belum ada video atau foto. Pilih dulu di menu Editor.', true);
  if (photoOnly() && S.kind === 'video') return say('Template ini butuh foto, bukan video.', true);
  const video = S.kind === 'video' && !still;
  S.busy = true; S.cancel = false; S.media.pause?.();
  $('export').disabled = $('frame').disabled = true;
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  try {
    drawText();
    if (video) {
      $('progress').hidden = false; $('bar').value = 0;
      const out = await exportVideo();
      if (!out) return say('Dibatalkan.');
      addResult(out.blob, `clip-${stamp()}.mp4`, out.note); logHist?.(`clip-${stamp()}.mp4`, out.blob.size);
    } else { say('Membuat gambar…'); const img = await stillImage(); addResult(img, `clip-${stamp()}.png`); logHist?.(`clip-${stamp()}.png`, img.size); }
    say('Selesai. Tekan "Simpan file".');
  } catch (e) { say(`Gagal membuat file: ${e.message}`, true); }
  finally {
    S.busy = false; $('export').disabled = $('frame').disabled = false; $('progress').hidden = true;
    lock?.release?.(); render();
  }
}

/* ---------- gerakan jari di pratinjau ---------- */
let drag = null, pinch = null;
const fingers = new Map();
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
const toCanvas = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
const zoomNow = () => S.tool === 'tambah' ? S.sel?.size : S.mode === 'blur' ? S.zoom : S.mode === 'kartu' ? S.card.zoom : S.mode === 'berita' ? S.news.zoom : null;
function applyZoom(v) {
  if (S.tool === 'tambah') return edit('size', Math.max(+$('lsize').min, Math.min(+$('lsize').max, v)));
  if (S.mode === 'blur') return setZoom(v);
  (S.mode === 'berita' ? S.news : S.card).zoom = Math.max(1, Math.min(3, v)); syncUI(); render();
}
canvas.onpointerdown = e => {
  if (S.busy) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { drag = null; const z = zoomNow(); pinch = z ? { d: spread(), z } : null; return; }
  const [cx, cy] = toCanvas(e), k = H / canvas.getBoundingClientRect().height;
  let move;
  if (S.tool === 'tambah') {
    const hit = [...S.layers].reverse().find(L => { const [w, h] = layerBox(ctx, L); return Math.abs(cx - L.x) < w / 2 + 30 && Math.abs(cy - L.y) < h / 2 + 30; });
    if (hit) { S.sel = hit; syncLayers(); render(); }
    const L = S.sel; if (!L) return;
    const x = L.x, y = L.y; move = (dx, dy) => { L.x = Math.max(0, Math.min(W, x + dx)); L.y = Math.max(0, Math.min(H, y + dy)); render(); };
  } else if (S.tool === 'teks') {
    if (S.mode === 'berita') { const v = S.news.textY; move = (dx, dy) => { S.news.textY = Math.round(Math.max(-500, Math.min(500, v + dy))); syncUI(); render(); }; }
    else { const v = T().textY; move = (dx, dy) => { T().textY = Math.round(Math.max(-1050, Math.min(650, v + dy))); syncUI(); refresh(); }; }
  } else if (S.mode === 'berita') {
    const { x, y } = S.news; move = (dx, dy) => { S.news.x = x + dx; S.news.y = y + dy; render(); };
  } else if (S.mode === 'kartu') {
    const { x, y } = S.card; move = (dx, dy) => { S.card.x = x + dx; S.card.y = y + dy; render(); };
  } else if (S.mode === 'hitam' && S.tool === 'atur') {
    const v = S.blackY; move = (dx, dy) => { S.blackY = Math.round(Math.max(-700, Math.min(600, v + dy))); syncUI(); render(); };
  } else {
    const x = S.x, y = S.y; move = (dx, dy) => { setY(y + dy); if (S.mode === 'blur') setX(x + dx); };
  }
  drag = { px: e.clientX, py: e.clientY, k, move };
};
canvas.onpointermove = e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && fingers.size === 2) return applyZoom(pinch.z * spread() / pinch.d);
  if (drag) drag.move((e.clientX - drag.px) * drag.k, (e.clientY - drag.py) * drag.k);
};
canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); drag = null; pinch = null; };

/* ---------- pasang kontrol ---------- */
const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
const range = (id, fn) => on(id, 'input', () => fn(+$(id).value));
const pickFile = (id, fn) => on(id, 'change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) fn(f); });
document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => openPage(b.dataset.nav));
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => openTool(b.dataset.tool));
for (const mode of Object.keys(NAMES)) on(`card-${mode}`, 'click', () => { setTemplate(mode); openPage('editor'); });
on('tplName', 'click', () => openPage('beranda'));
pickFile('file', f => loadFile(f));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); });

range('pos', v => setY(S.defY + v)); range('posx', setX);
on('up', 'click', () => setY(S.y - 20)); on('down', 'click', () => setY(S.y + 20));
on('reset', 'click', () => { resetPosition(); syncUI(); render(); });
range('zoom', v => setZoom(v / 100));
range('blur', v => { S.blur = v; syncUI(); render(); });
range('shadow', v => { S.shadow = v; syncUI(); render(); });
range('black', v => { S.blackY = v; syncUI(); render(); });
range('czoom', v => { S.card.zoom = v / 100; syncUI(); render(); });
range('cblur', v => { S.card.blur = v; syncUI(); render(); });
range('cshadow', v => { S.card.shadow = v; syncUI(); render(); });
range('cfadeY', v => { S.card.fadeY = v; syncUI(); render(); });
range('cheadFade', v => { S.card.headFade = v; syncUI(); render(); });
const N = () => S.news;
range('nzoom', v => { N().zoom = v / 100; syncUI(); render(); });
range('nblur', v => { N().blur = v; syncUI(); render(); });
range('nshadow', v => { N().shadow = v; syncUI(); render(); });
range('ndimbg', v => { N().bgDim = v; syncUI(); render(); });
range('nfadeX', v => { N().fadeX = v; syncUI(); render(); });
range('nfadeS', v => { N().fadeStr = v; syncUI(); render(); });
range('ndim', v => { N().dim = v; syncUI(); render(); });
range('nsize', v => { N().size = v; syncUI(); render(); });
range('nwidth', v => { N().width = v; syncUI(); render(); });
range('ntexty', v => { N().textY = v; syncUI(); render(); });
on('nauto', 'change', () => { N().auto = $('nauto').checked; syncUI(); render(); });
on('nsrcOn', 'change', () => { N().srcOn = $('nsrcOn').checked; render(); });
on('nsrc', 'input', () => { N().src = $('nsrc').value; render(); });
on('ncolor', 'input', () => { N().color = $('ncolor').value; render(); });
pickFile('nbgFile', async f => { try { N().bg = await createImageBitmap(f); syncUI(); render(); } catch { toast('Foto latar tidak bisa dibuka.'); } });
on('nbgClear', 'click', () => { N().bg = null; syncUI(); render(); });
on('nreset', 'click', () => { Object.assign(S.news, { zoom: 1, x: 0, y: 0, blur: 90, shadow: 85, bgDim: 35, fadeX: 30, fadeStr: 100, dim: 70, auto: true, size: 40, width: 470, textY: 0, color: '#d4d4d4' }); syncUI(); render(); });
on('cfade', 'change', () => { S.card.fade = $('cfade').checked; render(); });
pickFile('bgFile', async f => { try { S.card.bg = await createImageBitmap(f); syncUI(); render(); } catch { toast('Foto latar tidak bisa dibuka.'); } });
on('bgClear', 'click', () => { S.card.bg = null; syncUI(); render(); });
on('aturReset', 'click', () => {
  Object.assign(S, { blur: 100, shadow: 50, blackY: 0 }); Object.assign(S.card, { blur: 90, shadow: 85, fade: true, fadeY: 0, headFade: 90 });
  resetPosition(); syncUI(); render();
});

on('text', 'input', () => { T().text = $('text').value; buildColors(); refresh(); });
on('textOn', 'change', () => { T().textOn = $('textOn').checked; render(); });
range('tpos', v => { T().textY = v; syncUI(); refresh(); });
range('tbold', v => { T().bAdj = v; syncUI(); refresh(); });
range('tls', v => { T().lAdj = v; syncUI(); refresh(); });
range('size', v => { T().scale = v / 100; syncUI(); refresh(); });
on('textReset', 'click', () => { Object.assign(T(), { textY: 0, scale: 1, colors: [], bAdj: 0, lAdj: 0 }); buildColors(); syncUI(); refresh(); });
pickFile('fontFile', async f => {
  try {
    const id = 'Custom' + Date.now(), buf = await f.arrayBuffer(), name = f.name.replace(/\.\w+$/, '').slice(0, 18);
    const face = new FontFace(id, buf.slice(0)); await face.load(); document.fonts.add(face);
    fontList.push({ id, name }); saveFont({ id, name, buf });
    T().font = id; buildFonts(); refresh(); toast('Font disimpan di HP ini.');
  } catch { toast('Font tidak bisa dibaca. Pakai .ttf atau .otf.'); }
});
on('addText', 'click', () => addLayer({ type: 'text', text: 'TEKS BARU', size: 72, color: '#ffffff', font: 'ClipMont', box: false, boxColor: '#78aa05' }));
pickFile('addImage', async f => { try { addLayer({ type: 'image', img: await createImageBitmap(f), size: 320 }); } catch { toast('Gambar tidak bisa dibuka.'); } });
on('ltext', 'input', () => edit('text', $('ltext').value));
on('lcolor', 'input', () => edit('color', $('lcolor').value));
on('lbox', 'change', () => edit('box', $('lbox').checked));
on('lboxColor', 'input', () => edit('boxColor', $('lboxColor').value));
range('lsize', v => edit('size', v)); range('lop', v => edit('opacity', v / 100));
on('lcenter', 'click', () => edit('x', W / 2));
on('ldup', 'click', () => { const L = S.sel; if (L) addLayer({ ...L, y: Math.min(H, L.y + 90) }); });
on('lfront', 'click', () => { const i = S.layers.indexOf(S.sel); if (i >= 0) { S.layers.push(...S.layers.splice(i, 1)); syncLayers(); render(); } });
on('ldel', 'click', () => { S.layers = S.layers.filter(L => L !== S.sel); S.sel = S.layers[S.layers.length - 1] || null; syncLayers(); render(); });

pickFile('avatarFile', async f => { try { S.brand.avatar = await createImageBitmap(f); showAvatar(); saveBrand(); toast('Foto profil diganti.'); } catch { toast('Foto tidak bisa dibuka.'); } });
on('bname', 'input', () => { S.brand.name = $('bname').value; saveBrand(); });
on('bheader', 'change', () => { S.brand.header = $('bheader').checked; saveBrand(); });
on('bcenter', 'change', () => { S.brand.center = $('bcenter').checked; saveBrand(); });

on('play', 'click', async () => { const v = S.media; if (!v?.play) return; if (v.paused) { try { await v.play(); } catch { toast('Video tidak bisa diputar.'); } } else v.pause(); });
range('seek', v => { if (S.media?.duration) S.media.currentTime = v / 1000 * S.media.duration; });
on('quality', 'change', () => S.bitrate = +$('quality').value);
on('export', 'click', () => doExport(false));
on('frame', 'click', () => doExport(true));
on('cancel', 'click', () => S.cancel = true);

function loop() {
  if (!S.busy && S.kind === 'video' && S.page === 'editor') {
    const v = S.media;
    $('play').textContent = v.paused ? 'Putar' : 'Jeda';
    if (!v.paused) { render(); $('seek').value = v.currentTime / v.duration * 1000 || 0; }
    $('time').textContent = `${v.currentTime.toFixed(1)} / ${v.duration.toFixed(1)} dtk`;
  }
  requestAnimationFrame(loop);
}
(async () => {
  await loadBrand();
  for (const f of FONTS) await addFace(f.id, `url(assets/fonts/${f.file})`, f.name, f.ui);
  for (const r of await savedFonts()) await addFace(r.id, r.buf, r.name);
  buildFonts();
  $('text').value = T().text; buildColors(); syncUI(); refresh(); openPage('beranda'); loop(); histReset();
})();

/* ---------- keyboard: pratinjau tetap kelihatan ---------- */
(() => {
  const vv = window.visualViewport, root = document.documentElement;
  const fit = () => {
    root.style.setProperty('--vh', (vv ? vv.height : innerHeight) + 'px');
    root.style.setProperty('--vt', (vv ? vv.offsetTop : 0) + 'px');
    if (scrollY || scrollX) scrollTo(0, 0);
  };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  addEventListener('resize', fit); fit();
  const typing = e => e.target.matches && e.target.matches('textarea,input[type=text]');
  document.addEventListener('focusin', e => { if (typing(e)) { document.body.classList.add('typing'); setTimeout(() => { fit(); const p = $('panel'); if (p.contains(e.target)) p.scrollTop = Math.max(0, e.target.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - 8); }, 250); } });
  document.addEventListener('focusout', e => { if (typing(e)) setTimeout(() => { if (!document.activeElement || !typing({ target: document.activeElement })) { document.body.classList.remove('typing'); fit(); } }, 80); });
})();
