const W = 1080, H = 1920, FPS = 30, BG = '#040201', WHITE = '#FFFFFF';
const FADE = [[875, 0], [925, .03], [975, .09], [1025, .19], [1075, .32], [1125, .46], [1175, .61], [1225, .75], [1275, .87], [1338, 1]];
// Angka hasil ukur dari tiap referensi (kanvas 1080x1920)
const HITAM_GEO = { capTop: 1138, cap: 47, pitch: 65, sx: 1.104, ls: 0.87, thin: 0.75, maxW: 1040, font: 'ClipAnton' };
const GEO = {
  hitam: HITAM_GEO, blur: HITAM_GEO,
  kartu: { capTop: 1195, cap: 46, pitch: 64.5, sx: 1.03, ls: 1.3, thin: 0, bold: 1.5, maxW: 740, font: 'ClipOutfit', widths: true }
};
const REF_SHIFT = -382;
const CARD = { x: 150, y: 446, w: 780, h: 966 }, PHOTO = { x: 153, y: 554, w: 774, h: 568 };
const ACCENT = { hitam: '#0388FD', blur: '#0388FD', kartu: '#03A0FC', berita: '#03A0FC' };
const NAMES = { hitam: 'Judul Hitam', blur: 'Blur Video', kartu: 'Kartu Foto', berita: 'Kutipan Berita' };
const $ = id => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d', { alpha: false });
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const textLayer = mk(W, H), tmp = mk(W, H);

const tpl = (text, textOn) => ({ text, textOn, colors: [], scale: 1, textY: 0, font: null, bAdj: 0, lAdj: 0, sh: 0 });
const FX0 = { bright: 100, contrast: 100, sat: 100, sepia: 0, gray: 0, hue: 0, vig: 0, preset: 'normal' };
const PRESETS = { normal: {}, hangat: { bright: 104, contrast: 104, sat: 118, sepia: 22, hue: -6 }, dingin: { bright: 102, contrast: 104, sat: 108, hue: 12 }, hitamputih: { gray: 100, contrast: 112 }, sinematik: { contrast: 122, sat: 88, bright: 94, sepia: 12 }, vivid: { contrast: 112, sat: 145, bright: 103 }, pudar: { contrast: 88, sat: 80, bright: 108 }, kuno: { sepia: 60, contrast: 108, bright: 96 } };
const S = {
  mode: 'hitam', media: null, kind: null, file: null, url: null,
  y: 0, defY: 0, x: 0, zoom: 1.24, blur: 100, shadow: 50, blackY: 0,
  t: {
    hitam: tpl('BROKER BODONG ATAU LEGAL?\nTONTON 1 MENIT BISA SELAMATKAN\nTABUNGAN MASA DEPANMU.', true),
    blur: tpl('TULIS JUDUL DI SINI', false),
    kartu: tpl("INI DIA CARANYA\nAGAR SA'AT PUASA\nGAK MUDAH LEMAS", true),
    berita: tpl('Tempel paragraf berita di sini. Teks akan otomatis dipotong per baris dan diperbesar sampai pas dengan foto.', true)
  },
  news: { zoom: 1, x: 0, y: 0, blur: 90, shadow: 85, bgDim: 35, fadeX: 30, fadeStr: 100, dim: 70, auto: true, size: 40, width: 470, textY: 0, color: '#d4d4d4', srcOn: true, src: 'sumber : beritajatim.com', top: 438, bg: null },
  card: { zoom: 1, x: 0, y: 0, blur: 90, shadow: 85, fade: true, fadeY: 0, headFade: 90, bg: null },
  brand: { name: 'clips_dixz', avatar: null, header: false, center: false },
  crop: null, rot: 0, flip: false, fx: { ...FX0 }, 
  layers: [], sel: null, bitrate: 10_000_000, tool: 'media', page: 'template', busy: false, cancel: false, loadId: 0
};
const T = () => S.t[S.mode];

const sizeOf = m => [m.videoWidth || m.width, m.videoHeight || m.height];
const mediaSize = () => { const [w, h] = sizeOf(S.media), r = S.crop ? [w * S.crop.w, h * S.crop.h] : [w, h]; return (S.rot || 0) % 2 ? [r[1], r[0]] : r; };
const mediaH = () => { const [w, h] = mediaSize(); return h * W / w; };
const fgSize = (zoom = S.zoom) => { const [mw, mh] = mediaSize(); return [W * zoom, mh * W / mw * zoom]; };
const colorOf = i => T().colors[i] || (i === 0 ? WHITE : ACCENT[S.mode]);

/* ---------- teks utama template ---------- */
// menggambar satu baris, rata tengah di (cx, base)
function drawLine(g, line, cx, base, size, color, o) {
  const t = tmp.getContext('2d');
  t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, W, H);
  t.font = `${size}px ${o.font}`;
  const chars = [...line];
  const xs = chars.map((_, j) => t.measureText(chars.slice(0, j).join('')).width + o.gap * j);
  const w = (t.measureText(line).width + o.gap * Math.max(0, chars.length - 1)) * o.sx;
  t.setTransform(o.sx, 0, 0, 1, cx - w / 2, base);
  t.textBaseline = 'alphabetic'; t.fillStyle = color; t.lineJoin = 'round'; t.lineWidth = o.thin * 2;
  chars.forEach((c, j) => t.fillText(c, xs[j], 0));
  if (o.bold) { t.strokeStyle = color; t.lineWidth = o.bold * 2; chars.forEach((c, j) => t.strokeText(c, xs[j], 0)); }
  if (o.thin) { // tipiskan goresan supaya setebal referensi
    t.globalCompositeOperation = 'destination-out';
    chars.forEach((c, j) => t.strokeText(c, xs[j], 0));
    t.globalCompositeOperation = 'source-over';
  }
  g.drawImage(tmp, 0, 0);
}
function drawText() {
  const g = textLayer.getContext('2d'), t = tmp.getContext('2d'), G = GEO[S.mode], st = T();
  g.clearRect(0, 0, W, H);
  if (S.mode === 'berita') return;
  const custom = st.font, font = custom || G.font; // font bawaan = gaya referensi
  t.setTransform(1, 0, 0, 1, 0, 0); t.font = `100px ${font}`;
  const capRatio = t.measureText('H').actualBoundingBoxAscent / 100 || .75;
  const sx = custom ? 1 : G.sx, ls = custom ? 0 : G.ls + (st.lAdj || 0) / 10;
  const widthAt = (line, k) => { t.font = `${G.cap * k / capRatio}px ${font}`; return (t.measureText(line).width + ls * k * Math.max(0, [...line].length - 1)) * sx; };
  const rows = [];
  st.text.replace(/\s+$/, '').toUpperCase().split('\n').forEach((line, src) => {
    let cur = '';
    for (const word of line.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && widthAt(next, st.scale) > G.maxW) { rows.push({ line: cur, src }); cur = word; }
      else cur = next;
    }
    rows.push({ line: cur, src });
  });
  rows.forEach(({ line, src }, i) => {
    if (!line) return;
    let k = st.scale;
    const full = widthAt(line, k);
    if (full > G.maxW) k *= G.maxW / full;
    const base = G.capTop + st.textY + G.cap * st.scale + i * G.pitch * st.scale;
    if (base < 0 || base - 200 > H) return;
    drawLine(g, line, W / 2, base, G.cap * k / capRatio, colorOf(src), { font, sx, gap: ls * k, thin: custom ? 0 : G.thin * k, bold: custom ? 0 : Math.max(0, (G.bold || 0) + (st.bAdj || 0) / 10) * k });
  });
}

/* ---------- latar blur ---------- */
const SMALL = 5, PAD = 40;
const makeBuffers = () => ({ a: mk(W / SMALL, H / SMALL), b: mk(W / SMALL + PAD * 2, H / SMALL + PAD * 2), c: mk(W / SMALL, H / SMALL), crop: mk(2, 2) });
const previewBuffers = makeBuffers();
let outputBuffers = makeBuffers(), buffers = previewBuffers;
function cropped(source) {
  const c = S.crop, rot = S.rot || 0, flip = S.flip;
  if (!source || (!c && !rot && !flip)) return source;
  const [w, h] = sizeOf(source), sx = c ? w * c.x : 0, sy = c ? h * c.y : 0, sw = c ? w * c.w : w, sh = c ? h * c.h : h;
  const cw = Math.max(2, Math.round(sw)), ch = Math.max(2, Math.round(sh)), odd = rot % 2, ow = odd ? ch : cw, oh = odd ? cw : ch, out = buffers.crop;
  if (out.width !== ow || out.height !== oh) { out.width = ow; out.height = oh; }
  const g = out.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ow, oh);
  g.translate(ow / 2, oh / 2); g.rotate(rot * Math.PI / 2); if (flip) g.scale(-1, 1);
  g.drawImage(source, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch);
  return out;
}
function fxFilter() {
  const f = S.fx || FX0, p = [];
  if (f.bright !== 100) p.push(`brightness(${f.bright}%)`);
  if (f.contrast !== 100) p.push(`contrast(${f.contrast}%)`);
  if (f.sat !== 100) p.push(`saturate(${f.sat}%)`);
  if (f.sepia) p.push(`sepia(${f.sepia}%)`);
  if (f.gray) p.push(`grayscale(${f.gray}%)`);
  if (f.hue) p.push(`hue-rotate(${f.hue}deg)`);
  return p.length ? p.join(' ') : 'none';
}
function blurredBg(source, amount) {
  const { a: bgA, b: bgB, c: bgC } = buffers;
  const [mw, mh] = sizeOf(source), w = bgA.width, h = bgA.height, k = Math.max(w / mw, h / mh);
  const a = bgA.getContext('2d'), b = bgB.getContext('2d'), c = bgC.getContext('2d');
  a.imageSmoothingQuality = 'high';
  a.drawImage(source, (w - mw * k) / 2, (h - mh * k) / 2, mw * k, mh * k);
  b.drawImage(bgA, 0, 0, w, 1, PAD, 0, w, PAD); b.drawImage(bgA, 0, h - 1, w, 1, PAD, h + PAD, w, PAD);
  b.drawImage(bgA, PAD, PAD);
  b.drawImage(bgB, PAD, 0, 1, bgB.height, 0, 0, PAD, bgB.height); b.drawImage(bgB, PAD + w - 1, 0, 1, bgB.height, PAD + w, 0, PAD, bgB.height);
  c.clearRect(0, 0, w, h);
  c.filter = amount ? `blur(${55 / SMALL * amount / 100}px)` : 'none';
  c.drawImage(bgB, -PAD, -PAD);
  c.filter = 'none';
  return bgC;
}
function dropShadow(g, x, y, w, h, strength, times = 1, blur = 40 + strength * .8) {
  if (!strength) return;
  g.save();
  g.shadowColor = `rgba(0,0,0,${Math.min(.95, strength / 100 * 1.1)})`;
  g.shadowBlur = blur;
  g.fillStyle = '#000';
  while (times--) g.fillRect(x, y, w, h);
  g.restore();
}
function circle(g, img, cx, cy, r) {
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (img) { const [w, h] = sizeOf(img), s = Math.min(w, h); g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2); }
  else { g.fillStyle = '#6d5575'; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
  g.restore();
}
function placeholder(g, x, y, w, h, msg) {
  g.fillStyle = '#1b2230'; g.fillRect(x, y, w, h);
  g.fillStyle = '#8d9ab3'; g.textAlign = 'center'; g.font = '48px system-ui, sans-serif';
  g.fillText(msg, x + w / 2, y + h / 2); g.textAlign = 'left';
}

/* ---------- tiga template ---------- */
function paintHitam(g, source) {
  let bottom = H;
  if (source) {
    const h = mediaH();
    g.filter = fxFilter(); g.drawImage(source, 0, S.y, W, h); g.filter = 'none';
    bottom = S.y + h;
    if (S.y > 0) { const gr = g.createLinearGradient(0, S.y, 0, S.y + 140); gr.addColorStop(0, BG); gr.addColorStop(1, 'rgba(4,2,1,0)'); g.fillStyle = gr; g.fillRect(0, S.y - 1, W, 142); }
  } else placeholder(g, 0, 0, W, 1338, 'Pilih video atau foto');
  const lift = Math.min(S.blackY, bottom - FADE[FADE.length - 1][0]);
  const y0 = FADE[0][0] + lift, y1 = FADE[FADE.length - 1][0] + lift;
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [y, a] of FADE) gr.addColorStop((y + lift - y0) / (y1 - y0), `rgba(4,2,1,${a})`);
  g.fillStyle = gr; g.fillRect(0, y0, W, y1 - y0);
  g.fillStyle = BG; g.fillRect(0, y1 - 1, W, Math.max(0, H - y1 + 1));
}
function paintBlur(g, source) {
  if (!source) return placeholder(g, 0, 583, W, 754, 'Pilih video melebar');
  const [w, h] = fgSize(), left = (W - w) / 2 + S.x;
  g.filter = fxFilter(); g.drawImage(blurredBg(source, S.blur), 0, 0, W, H); g.filter = 'none';
  dropShadow(g, left, S.y, w, h, S.shadow);
  g.filter = fxFilter(); g.drawImage(source, left, S.y, w, h); g.filter = 'none';
}
function paintCard(g, source) {
  const c = S.card;
  if (S.kind === 'video') source = null; // template ini khusus foto
  const back = c.bg || source;
  const side = S.brand.header ? 3 : 0, left = CARD.x + side, width = CARD.w - side * 2; // tanpa header: foto penuh sampai tepi
  if (back) { g.filter = fxFilter(); g.drawImage(blurredBg(back, c.blur), 0, 0, W, H); g.filter = 'none'; }
  else { g.fillStyle = '#232a3a'; g.fillRect(0, 0, W, H); }
  dropShadow(g, CARD.x, CARD.y, CARD.w, CARD.h, c.shadow, 3, 50);
  g.fillStyle = '#000'; g.fillRect(CARD.x, CARD.y, CARD.w, CARD.h);
  const top = S.brand.header ? PHOTO.y : CARD.y, ph = PHOTO.y + PHOTO.h - top;
  if (source) {
    const [mw, mh] = sizeOf(source), k = Math.max(width / mw, ph / mh) * c.zoom, w = mw * k, h = mh * k;
    c.x = Math.max(-(w - width) / 2, Math.min((w - width) / 2, c.x));
    c.y = Math.max(-(h - ph) / 2, Math.min((h - ph) / 2, c.y));
    g.save(); g.beginPath(); g.rect(left, top, width, ph); g.clip();
    g.filter = fxFilter(); g.drawImage(source, left + (width - w) / 2 + c.x, top + (ph - h) / 2 + c.y, w, h); g.filter = 'none';
    g.restore();
  } else placeholder(g, left, top, width, ph, 'Pilih foto');
  if (c.fade) {
    const fy = c.fadeY || 0, y0 = 940 + fy, y1 = 1122 + fy, gr = g.createLinearGradient(0, y0, 0, y1);
    [[0, 0], [.35, .22], [.62, .65], [.84, .94], [1, 1]].forEach(([p, a]) => gr.addColorStop(p, `rgba(0,0,0,${a})`));
    g.save(); g.beginPath(); g.rect(left, top, width, ph); g.clip();
    g.fillStyle = gr; g.fillRect(left, y0, width, y1 - y0); if (y1 < top + ph) { g.fillStyle = '#000'; g.fillRect(left, y1 - 1, width, top + ph - y1 + 1); }
    g.restore();
  }
  if (S.brand.header && source && c.headFade > 0) { // hitam pudar di bawah header, menyatu dengan foto
    const len = c.headFade * 2.2, gr = g.createLinearGradient(0, top, 0, top + len);
    [[0, 1], [.3, .8], [.6, .4], [.85, .12], [1, 0]].forEach(([p, a]) => gr.addColorStop(p, `rgba(0,0,0,${a})`));
    g.fillStyle = gr; g.fillRect(left, top, width, len);
  }
  if (S.brand.header) {
    circle(g, S.brand.avatar, 215, 499, 32);
    g.fillStyle = '#b9b9b9'; g.font = '23px ClipMont, system-ui'; g.textBaseline = 'middle';
    g.fillText(S.brand.name, 266, 500, 560); g.textBaseline = 'alphabetic';
  }
  if (S.brand.center) circle(g, S.brand.avatar, 539, 1085, 71);
}


/* ---------- template 4: kutipan berita ---------- */
const NEWS_FONT = 'FLora, Georgia, serif';
// pecah paragraf jadi baris rata: cari jumlah baris paling sedikit, lalu seimbangkan panjangnya
function wrapBalanced(t, text, maxW) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [];
  const w = s => t.measureText(s).width;
  let n = 0, cur = '';
  for (const x of words) { const nx = cur ? cur + ' ' + x : x; if (cur && w(nx) > maxW) { n++; cur = x; } else cur = nx; }
  n++;
  // DP: minimalkan jumlah kuadrat sisa lebar, dengan n baris
  const N = words.length, pre = [''];
  const seg = (i, j) => words.slice(i, j).join(' ');
  const INF = 1e18, best = Array.from({ length: n + 1 }, () => Array(N + 1).fill(INF)), from = Array.from({ length: n + 1 }, () => Array(N + 1).fill(0));
  best[0][0] = 0;
  for (let k = 1; k <= n; k++) for (let j = 1; j <= N; j++) for (let i = k - 1; i < j; i++) {
    if (best[k - 1][i] >= INF) continue;
    const lw = w(seg(i, j)); if (lw > maxW && j - i > 1) continue;
    const cost = best[k - 1][i] + (k === n ? 0 : (maxW - lw) ** 2) + (k === n ? (maxW - lw) ** 2 * .15 : 0);
    if (cost < best[k][j]) { best[k][j] = cost; from[k][j] = i; }
  }
  if (best[n][N] >= INF) return words.reduce((r, x) => { const l = r[r.length - 1]; if (l && w(l + ' ' + x) <= maxW) r[r.length - 1] = l + ' ' + x; else r.push(x); return r; }, []);
  const out = []; let j = N;
  for (let k = n; k >= 1; k--) { const i = from[k][j]; out.unshift(seg(i, j)); j = i; }
  return out;
}
function newsLayout(g) {
  const n = S.news, st = S.t.berita, top = n.top, bot = top + 1042 - 70, maxH = bot - top - 60;
  const text = st.text.trim() ? st.text : ' ';
  const fit = size => { g.font = `700 ${size}px ${NEWS_FONT}`; const rows = wrapBalanced(g, text, n.width); return { size, rows, h: rows.length * size * 1.3 }; };
  if (!n.auto) return fit(n.size);
  let lo = 18, hi = 52, res = fit(lo);
  while (lo <= hi) { const mid = (lo + hi) >> 1, r = fit(mid); if (r.h <= maxH) { res = r; lo = mid + 1; } else hi = mid - 1; }
  return res;
}
function paintBerita(g, source) {
  const n = S.news, top = n.top, ph = 1042, back = n.bg || source;
  if (back) { g.filter = fxFilter(); g.drawImage(blurredBg(back, n.blur), 0, 0, W, H); g.filter = 'none'; }
  else { g.fillStyle = '#232a3a'; g.fillRect(0, 0, W, H); }
  if (n.bgDim) { g.fillStyle = `rgba(0,0,0,${n.bgDim / 100})`; g.fillRect(0, 0, W, H); }
  dropShadow(g, 0, top, W, ph, n.shadow, 3, 50);
  g.fillStyle = '#000'; g.fillRect(0, top, W, ph);
  if (source) {
    const [mw, mh] = sizeOf(source), k = Math.max(W / mw, ph / mh) * n.zoom, w = mw * k, h = mh * k;
    n.x = Math.max(-(w - W) / 2, Math.min((w - W) / 2, n.x)); n.y = Math.max(-(h - ph) / 2, Math.min((h - ph) / 2, n.y));
    g.save(); g.beginPath(); g.rect(0, top, W, ph); g.clip();
    g.filter = fxFilter(); g.drawImage(source, (W - w) / 2 + n.x, top + (ph - h) / 2 + n.y, w, h); g.filter = 'none';
    g.restore();
  } else placeholder(g, 0, top, W, ph, 'Pilih foto');
  // sisi kanan memudar ke hitam
  if (n.fadeStr) {
    const x0 = W * n.fadeX / 100, gr = g.createLinearGradient(x0, 0, W, 0), a = n.fadeStr / 100;
    [[0, 0], [.25, .3], [.5, .72], [.75, .95], [1, 1]].forEach(([p, v]) => gr.addColorStop(p, `rgba(0,0,0,${v * a})`));
    g.fillStyle = gr; g.fillRect(x0, top, W - x0, ph);
  }
  // hitam tambahan di belakang teks supaya sisi kanan tidak terlalu terang
  if (n.dim) {
    const gr = g.createLinearGradient(0, top, 0, top + ph);
    [[0, .15], [.5, .45], [1, .6]].forEach(([p, v]) => gr.addColorStop(p, `rgba(0,0,0,${v * n.dim / 100})`));
    const x0 = W * .42, hg = g.createLinearGradient(x0, 0, W * .62, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)');
    const m = mk(W, ph), mg = m.getContext('2d'); mg.fillStyle = gr; mg.translate(0, -top); mg.fillRect(0, top, W, ph); mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.globalCompositeOperation = 'destination-in'; mg.fillStyle = hg; mg.fillRect(0, 0, W, ph);
    g.drawImage(m, 0, top);
  }
  if (S.t.berita.textOn) {
    const L = newsLayout(g), right = 997, lh = L.size * 1.3, y0 = top + (ph - 70) / 2 - L.rows.length * lh / 2 + n.textY;
    g.save(); g.font = `700 ${L.size}px ${NEWS_FONT}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = n.color; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
    L.rows.forEach((r, i) => g.fillText(r, right, y0 + L.size + i * lh));
    g.restore();
  }
  if (n.srcOn && n.src) {
    g.save(); g.font = `700 24px ${NEWS_FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.fillText(n.src, 28, top + ph - 24, 640); g.restore();
  }
}

/* ---------- elemen tambahan ---------- */
const rr = (g, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
function layerBox(g, L) {
  if (L.type === 'image') { const [w, h] = sizeOf(L.img); return [L.size, L.sq ? L.size : h * L.size / w]; }
  if (L.type === 'shape') return [L.size, L.size * (L.hr || 100) / 100];
  g.font = `${L.size}px ${L.font}`;
  const rows = (L.text || ' ').split('\n');
  return [Math.max(...rows.map(r => g.measureText(r).width)) + L.size * .5, rows.length * L.size * 1.2 + L.size * .15];
}
const shadowOn = (g, L) => { if (L.sh) { g.shadowColor = `rgba(0,0,0,${Math.min(.95, L.sh / 100)})`; g.shadowBlur = L.shb || 0; g.shadowOffsetY = L.shd || 0; } };
const shadowOff = g => { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; };
function paintLayers(g) {
  for (const L of S.layers) {
    g.save(); g.globalAlpha = L.opacity;
    const [w, h] = layerBox(g, L), x = -w / 2, y = -h / 2, rad = Math.min(w, h) / 2 * (L.rad || 0) / 100;
    g.translate(L.x, L.y); if (L.rot) g.rotate(L.rot * Math.PI / 180);
    if (L.type === 'image') {
      if (L.flip) g.scale(-1, 1);
      const [iw, ih] = sizeOf(L.img), sq = Math.min(iw, ih), clip = rad > 0 || L.sq;
      const draw = () => L.sq ? g.drawImage(L.img, (iw - sq) / 2, (ih - sq) / 2, sq, sq, x, y, w, h) : g.drawImage(L.img, x, y, w, h);
      if (clip) {
        if (L.sh) { shadowOn(g, L); g.fillStyle = '#000'; rr(g, x, y, w, h, rad); g.fill(); shadowOff(g); }
        g.save(); rr(g, x, y, w, h, rad); g.clip(); draw(); g.restore();
      } else { shadowOn(g, L); draw(); shadowOff(g); }
      if (L.bw) { g.lineWidth = L.bw; g.strokeStyle = L.bc || '#fff'; rr(g, x, y, w, h, rad); g.stroke(); }
    } else if (L.type === 'shape') {
      shadowOn(g, L); g.fillStyle = L.color; rr(g, x, y, w, h, rad); g.fill(); shadowOff(g);
      if (L.bw) { g.lineWidth = L.bw; g.strokeStyle = L.bc || '#fff'; rr(g, x, y, w, h, rad); g.stroke(); }
    } else {
      g.font = `${L.size}px ${L.font}`; g.textBaseline = 'middle';
      if (L.box) { shadowOn(g, L); g.fillStyle = L.boxColor; rr(g, x, y, w, h, L.size * .18); g.fill(); shadowOff(g); }
      else if (!L.sw) shadowOn(g, L);
      const al = L.align || 'center', tx = al === 'left' ? x + L.size * .25 : al === 'right' ? x + w - L.size * .25 : 0;
      g.textAlign = al; g.lineJoin = 'round';
      const rows = L.text.split('\n'), at = i => y + L.size * (.68 + i * 1.2);
      if (L.sw && !L.box) { shadowOn(g, L); g.lineWidth = L.sw * 2; g.strokeStyle = L.sc || '#000'; rows.forEach((r, i) => g.strokeText(r, tx, at(i))); shadowOff(g); }
      else if (L.sw) { g.lineWidth = L.sw * 2; g.strokeStyle = L.sc || '#000'; rows.forEach((r, i) => g.strokeText(r, tx, at(i))); }
      g.fillStyle = L.color; rows.forEach((r, i) => g.fillText(r, tx, at(i)));
    }
    g.restore();
  }
}

function render(g = ctx, source = S.media) {
  g.imageSmoothingQuality = 'high';
  g.fillStyle = BG; g.fillRect(0, 0, W, H);
  if (!S.media) source = null;
  buffers = g === ctx ? previewBuffers : outputBuffers;
  source = cropped(source);
  ({ hitam: paintHitam, blur: paintBlur, kartu: paintCard, berita: paintBerita })[S.mode](g, source);
  if (S.fx && S.fx.vig) {
    const gr = g.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .78);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${S.fx.vig / 100 * .85})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  if (S.mode !== 'berita' && T().textOn) {
    const sh = T().sh || 0;
    if (sh) { g.save(); g.shadowColor = `rgba(0,0,0,${Math.min(.95, sh / 100 + .2)})`; g.shadowBlur = sh * .5; g.shadowOffsetY = sh * .12; g.drawImage(textLayer, 0, 0); g.restore(); }
    else g.drawImage(textLayer, 0, 0);
  }
  paintLayers(g);
  if (g === ctx && !S.busy && S.tool === 'tambah' && S.sel) { // bingkai pilihan hanya di pratinjau
    const [w, h] = layerBox(g, S.sel);
    g.save(); g.translate(S.sel.x, S.sel.y); if (S.sel.rot) g.rotate(S.sel.rot * Math.PI / 180); g.setLineDash([18, 12]); g.lineWidth = 5; g.strokeStyle = '#f3e6c8';
    g.strokeRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16); g.restore();
  }
}
const refresh = () => { drawText(); render(); };
