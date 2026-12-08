/* ---------- simpan & ekspor ---------- */
async function saveBlob(blob, filename) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/* ---------- ekspor ---------- */
async function pick(Enc, list) {
  for (const c of list) { try { if ((await Enc.isConfigSupported(c.cfg)).supported) return c; } catch {} }
  return null;
}
// Video diputar sekali dari awal dan tiap frame ditangkap saat tampil (tanpa seek per frame).
// emit(i) dipanggil berurutan untuk frame keluaran ke-0..n-1 pada FPS tetap.
async function captureFrames(v, n, emit, queueSize, paint) {
  v.pause(); v.loop = false; v.muted = true;
  if (v.currentTime > 0) await new Promise(ok => { const t = setTimeout(ok, 4000); v.addEventListener('seeked', () => { clearTimeout(t); ok(); }, { once: true }); v.currentTime = 0; });
  v.playbackRate = .5; // pelan supaya tidak ada frame yang terlewat
  let i = 0, has = false, done = false, handle = 0, last = performance.now(), lastT = -1;
  const useRVFC = 'requestVideoFrameCallback' in v;
  const next = () => { if (!done) handle = useRVFC ? v.requestVideoFrameCallback(onFrame) : requestAnimationFrame(() => onFrame(0, { mediaTime: v.currentTime })); };
  let finish, fail;
  const result = new Promise((ok, no) => { finish = ok; fail = no; });
  const stop = err => { if (done) return; done = true; clearInterval(watch); v.pause(); err ? fail(err) : finish(); };
  function onFrame(_, meta) {
    if (done) return;
    try {
      const t = meta.mediaTime;
      if (t !== lastT) {
        lastT = t; last = performance.now();
        // slot sebelum waktu frame ini diisi frame sebelumnya
        while (has && i < n && (i + .5) / FPS < t) emit(i++);
        paint(); has = true;
      }
      next();
    } catch (e) { stop(e); }
  }
  const watch = setInterval(() => {
    try {
      if (S.cancel) return stop();
      if (document.hidden) { v.pause(); last = performance.now(); return; }
      if (v.ended) {
        if (!has) { paint(); has = true; }
        while (i < n) emit(i++);
        return stop();
      }
      if (i >= n) return stop();
      if (queueSize() > 8) { v.pause(); last = performance.now(); return; }
      if (v.paused) v.play().catch(stop);
      const idle = performance.now() - last;
      if (idle > 20000) stop(new Error('pemutaran video macet. Coba tutup aplikasi lain, atau pakai video MP4 lain'));
      else if (idle > 3000 && useRVFC) { v.cancelVideoFrameCallback(handle); if (v.currentTime !== lastT) onFrame(0, { mediaTime: v.currentTime }); else next(); }
    } catch (e) { stop(e); }
  }, 30);
  next();
  v.play().catch(stop);
  try { await result; }
  finally { v.playbackRate = 1; v.loop = true; v.muted = false; }
}
const copy = chunk => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };

async function encodeAudio(duration, file = S.file, gain = 1, loop = false) {
  let buf;
  const ac = new OfflineAudioContext(2, 1, 48000);
  try { buf = await ac.decodeAudioData(await file.arrayBuffer()); }
  catch { return { track: null, note: ' Audio tidak terbaca, hasilnya tanpa suara.' }; }
  if (!window.AudioEncoder) return { track: null, note: ' Browser ini tidak bisa memproses audio, hasilnya tanpa suara.' };
  const ch = Math.min(2, buf.numberOfChannels), base = { sampleRate: 48000, numberOfChannels: ch, bitrate: 160000 };
  const c = await pick(AudioEncoder, [{ name: 'aac', cfg: { ...base, codec: 'mp4a.40.2' } }, { name: 'opus', cfg: { ...base, codec: 'opus' } }]);
  if (!c) return { track: null, note: ' Encoder audio tidak ada, hasilnya tanpa suara.' };
  const track = { type: 'audio', codec: c.name, channels: ch, timescale: 48000, samples: [], config: null };
  let err = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) track.config = new Uint8Array(meta.decoderConfig.description.slice ? meta.decoderConfig.description.slice(0) : meta.decoderConfig.description.buffer);
      track.samples.push({ data: copy(chunk), duration: Math.round((chunk.duration || (c.name === 'aac' ? 21333 : 20000)) * .048), key: true });
    }, error: e => err = e
  });
  enc.configure(c.cfg);
  const total = loop ? Math.round(duration * 48000) : Math.min(buf.length, Math.round(duration * 48000));
  for (let p = 0; p < total; p += 4800) {
    const n = Math.min(4800, total - p), data = new Float32Array(n * ch);
    for (let i = 0; i < ch; i++) {
      const src = buf.getChannelData(i);
      if (!loop && gain === 1) data.set(src.subarray(p, p + n), i * n);
      else for (let j = 0; j < n; j++) { const q = p + j, fade = Math.min(1, (total - q) / 24000); data[i * n + j] = src[q % src.length] * gain * fade; }
    }
    const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(p / 48000 * 1e6), data });
    enc.encode(ad); ad.close();
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  if (c.name === 'aac' && !track.config) track.config = new Uint8Array(ch === 2 ? [0x11, 0x90] : [0x11, 0x88]);
  return { track: track.samples.length ? track : null, note: c.name === 'opus' ? ' Audio memakai Opus; kalau aplikasi tujuan tidak bersuara, ekspor ulang di Chrome Android/Windows.' : '' };
}

// Kanvas baru khusus hasil: tidak pernah tersentuh pemutar video, jadi selalu boleh diekspor
function cleanCanvas(w = W, h = H) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { alpha: false })];
}
async function readTrack() {
  if (!window.VideoDecoder) return null;
  let track = null;
  try { track = demuxMP4(await S.file.arrayBuffer()); } catch (e) { console.warn(e); }
  if (!track) return null;
  const base = { codec: track.codec, codedWidth: track.width, codedHeight: track.height, ...(track.description ? { description: track.description } : {}) };
  const configs = [];
  for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
    const cfg = { ...base, hardwareAcceleration };
    try { if ((await VideoDecoder.isConfigSupported(cfg)).supported) configs.push(cfg); } catch {}
  }
  return configs.length ? { track, configs } : null;
}

async function exportVideo() {
  outputBuffers = makeBuffers();
  if (!window.VideoEncoder) throw new Error('Browser ini belum bisa membuat MP4. Pakai Chrome terbaru.');
  const v = S.media;
  const source = await readTrack();
  const duration = source ? source.track.duration : v.duration;
  if (!isFinite(duration) || duration <= 0) throw new Error('Durasi video tidak terbaca. Coba file MP4 lain.');
  const [out, g] = cleanCanvas();
  const base = { width: W, height: H, bitrate: S.bitrate, framerate: FPS };
  const c = await pick(VideoEncoder, [
    { name: 'avc', cfg: { ...base, codec: 'avc1.640028', avc: { format: 'avc' } } },
    { name: 'avc', cfg: { ...base, codec: 'avc1.4d0028', avc: { format: 'avc' } } },
    { name: 'avc', cfg: { ...base, codec: 'avc1.420028', avc: { format: 'avc' } } },
    { name: 'vp9', cfg: { ...base, codec: 'vp09.00.40.08' } }]);
  if (!c) throw new Error('Perangkat ini tidak punya encoder video 1080x1920.');
  v.pause();
  say('Memproses audio…');
  const audio = await encodeAudio(duration);
  const track = { type: 'video', codec: c.name, width: W, height: H, timescale: 30000, samples: [], config: null };
  let err = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const d = meta?.decoderConfig?.description;
      if (d) track.config = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      track.samples.push({ data: copy(chunk), duration: 1000, key: chunk.type === 'key' });
    }, error: e => err = e
  });
  enc.configure(c.cfg);
  const n = Math.max(1, Math.round(duration * FPS));
  const emit = i => {
    if (err) throw err;
    const frame = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    enc.encode(frame, { keyFrame: i % 60 === 0 }); frame.close();
    $('bar').value = (i + 1) / n;
    say(`Merender ${Math.round((i + 1) / n * 100)}%. Jangan tutup atau pindah tab.`);
  };
  say('Merender 0%…');
  if (!source) { // format selain MP4/MOV: rekam dari pemutaran
    await captureFrames(v, n, emit, () => enc.encodeQueueSize, () => render(g, v));
  } else {
    const { rotation } = source.track;
    let oriented = null, og = null, i = 0, has = false;
    const paint = f => {
      const w = f.displayWidth, h = f.displayHeight, side = rotation % 180 !== 0;
      if (!oriented) [oriented, og] = cleanCanvas(side ? h : w, side ? w : h);
      og.setTransform(1, 0, 0, 1, oriented.width / 2, oriented.height / 2);
      og.rotate(rotation * Math.PI / 180);
      og.drawImage(f, -w / 2, -h / 2, w, h);
      render(g, oriented);
    };
    for (let c = 0; c < source.configs.length; c++) {
      try {
        await decodeFrames(source.track, source.configs[c], f => {
          const t = f.timestamp / 1e6;
          // frame sebelum titik mulai hanya dipakai sebagai gambar awal
          while (has && i < n && (i + .5) / FPS < t) emit(i++);
          paint(f); has = true;
        }, () => enc.encodeQueueSize > 8, () => S.cancel);
        break;
      } catch (e) { // decoder HP gagal: ulangi dengan decoder software kalau ada
        if (i > 0 || c === source.configs.length - 1) throw e;
        has = false;
      }
    }
    if (!S.cancel) {
      if (!has) throw new Error('tidak ada frame yang bisa dibaca dari video ini');
      while (i < n) emit(i++);
    }
  }
  if (S.cancel) { enc.close(); return null; }
  await enc.flush(); enc.close();
  if (err) throw err;
  return { blob: muxMP4(audio.track ? [track, audio.track] : [track]), note: audio.note + (c.name === 'vp9' ? ' Perangkat ini tidak punya encoder H.264, jadi dipakai VP9.' : '') };
}


async function exportSeries(cvs, metas) {
  outputBuffers = makeBuffers();
  if (!window.VideoEncoder) throw new Error('Browser ini belum bisa membuat MP4. Pakai Chrome terbaru.');
  const total = metas.reduce((a, m) => a + m.dur, 0), n = Math.max(1, Math.round(total * FPS));
  const [out, g] = cleanCanvas();
  const base = { width: W, height: H, bitrate: S.bitrate, framerate: FPS };
  const c = await pick(VideoEncoder, [
    { name: 'avc', cfg: { ...base, codec: 'avc1.640028', avc: { format: 'avc' } } },
    { name: 'avc', cfg: { ...base, codec: 'avc1.4d0028', avc: { format: 'avc' } } },
    { name: 'avc', cfg: { ...base, codec: 'avc1.420028', avc: { format: 'avc' } } },
    { name: 'vp9', cfg: { ...base, codec: 'vp09.00.40.08' } }]);
  if (!c) throw new Error('Perangkat ini tidak punya encoder video 1080x1920.');
  let audio = { track: null, note: '' };
  if (S.music) { say('Memproses musik…'); audio = await encodeAudio(total, S.music, S.musicVol / 100, true); }
  const track = { type: 'video', codec: c.name, width: W, height: H, timescale: 30000, samples: [], config: null };
  let err = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const d = meta?.decoderConfig?.description;
      if (d) track.config = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      track.samples.push({ data: copy(chunk), duration: 1000, key: chunk.type === 'key' });
    }, error: e => err = e
  });
  enc.configure(c.cfg);
  for (let i = 0; i < n; i++) {
    if (S.cancel) { enc.close(); return null; }
    if (err) throw err;
    compose(g, cvs, metas, Math.min(total - 1e-6, i / FPS));
    const frame = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    enc.encode(frame, { keyFrame: i % 60 === 0 }); frame.close();
    $('bar').value = (i + 1) / n;
    if (i % 6 === 0) say(`Merender ${Math.round((i + 1) / n * 100)}%. Jangan tutup atau pindah tab.`);
    while (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 8));
    if (i % 4 === 0) await new Promise(r => setTimeout(r, 0));
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  return { blob: muxMP4(audio.track ? [track, audio.track] : [track]), note: audio.note + (c.name === 'vp9' ? ' Perangkat ini tidak punya encoder H.264, jadi dipakai VP9.' : '') };
}
