// Pembaca MP4/MOV: ambil track video (sampel, konfigurasi decoder, rotasi)
function demuxMP4(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const u32 = p => dv.getUint32(p), i32 = p => dv.getInt32(p), u16 = p => dv.getUint16(p);
  const u64 = p => u32(p) * 4294967296 + u32(p + 4);
  const str = (p, n = 4) => String.fromCharCode(...u8.subarray(p, p + n));
  const boxes = (start, end) => {
    const out = [];
    for (let p = start; p + 8 <= end;) {
      let size = u32(p), head = 8;
      if (size === 1) { size = u64(p + 8); head = 16; } else if (size === 0) size = end - p;
      if (size < head) break;
      out.push({ type: str(p + 4), at: p, s: p + head, e: Math.min(end, p + size) });
      p += size;
    }
    return out;
  };
  const child = (b, type) => b && boxes(b.s, b.e).find(x => x.type === type);
  const path = (b, ...t) => t.reduce(child, b);
  const top = boxes(0, buf.byteLength), moov = top.find(b => b.type === 'moov');
  if (!moov) return null;
  const trak = boxes(moov.s, moov.e).find(t => t.type === 'trak' && str(path(t, 'mdia', 'hdlr')?.s + 8) === 'vide');
  if (!trak) return null;
  const tkhd = child(trak, 'tkhd'), v1 = u8[tkhd.s] === 1;
  const trackId = u32(tkhd.s + (v1 ? 20 : 12)), m = tkhd.s + (v1 ? 52 : 40);
  const rotation = (Math.round(Math.atan2(i32(m + 4), i32(m)) / (Math.PI / 2)) * 90 + 360) % 360;
  const mdhd = path(trak, 'mdia', 'mdhd'), timescale = u32(mdhd.s + (u8[mdhd.s] === 1 ? 20 : 12));
  const stbl = path(trak, 'mdia', 'minf', 'stbl'), stsd = child(stbl, 'stsd');
  const entry = boxes(stsd.s + 8, stsd.e)[0];
  const width = u16(entry.s + 24), height = u16(entry.s + 26);
  const inner = boxes(entry.s + 78, entry.e), get = t => inner.find(x => x.type === t);
  const data = b => u8.slice(b.s, b.e), hex = n => n.toString(16).padStart(2, '0'), two = n => String(n).padStart(2, '0');
  let codec, description;
  if (get('avcC')) { description = data(get('avcC')); codec = `avc1.${hex(description[1])}${hex(description[2])}${hex(description[3])}`; }
  else if (get('hvcC')) {
    description = data(get('hvcC'));
    const d = description, space = ['', 'A', 'B', 'C'][d[1] >> 6];
    let compat = ((d[2] << 24) | (d[3] << 16) | (d[4] << 8) | d[5]) >>> 0, rev = 0;
    for (let i = 0; i < 32; i++) { rev = ((rev << 1) | (compat & 1)) >>> 0; compat >>>= 1; }
    const cons = [...d.subarray(6, 12)]; while (cons.length && !cons[cons.length - 1]) cons.pop();
    codec = [`hvc1.${space}${d[1] & 31}`, rev.toString(16).toUpperCase(), `${d[1] & 32 ? 'H' : 'L'}${d[12]}`, ...cons.map(c => c.toString(16).toUpperCase())].join('.');
  } else if (get('vpcC')) { const d = data(get('vpcC')); codec = `vp09.${two(d[4])}.${two(d[5])}.${two(d[6] >> 4)}`; }
  else if (get('av1C')) { const d = data(get('av1C')); codec = `av01.${d[1] >> 5}.${two(d[1] & 31)}${d[2] & 128 ? 'H' : 'M'}.${d[2] & 64 ? (d[2] & 32 ? '12' : '10') : '08'}`; description = d; }
  else return null;

  // daftar nilai dari tabel (jumlah, nilai)
  const expand = (b, signed) => { const out = []; if (!b) return out; for (let i = 0, p = b.s + 8; i < u32(b.s + 4); i++, p += 8) for (let k = u32(p); k > 0; k--) out.push(signed ? i32(p + 4) : u32(p + 4)); return out; };
  const samples = [];
  const stsz = child(stbl, 'stsz'), count = stsz ? u32(stsz.s + 8) : 0;
  let dts = 0;
  if (count) {
    const fixed = u32(stsz.s + 4), size = i => fixed || u32(stsz.s + 12 + i * 4);
    const stco = child(stbl, 'stco'), co64 = child(stbl, 'co64'), co = stco || co64;
    const chunks = Array.from({ length: u32(co.s + 4) }, (_, i) => stco ? u32(co.s + 8 + i * 4) : u64(co.s + 8 + i * 8));
    const stsc = child(stbl, 'stsc');
    const map = Array.from({ length: u32(stsc.s + 4) }, (_, i) => ({ first: u32(stsc.s + 8 + i * 12), per: u32(stsc.s + 12 + i * 12) }));
    const deltas = expand(child(stbl, 'stts')), offs = expand(child(stbl, 'ctts'), true);
    const stss = child(stbl, 'stss');
    const keys = stss && new Set(Array.from({ length: u32(stss.s + 4) }, (_, i) => u32(stss.s + 8 + i * 4)));
    for (let c = 0, j = 0, n = 0; c < chunks.length && n < count; c++) {
      while (j + 1 < map.length && map[j + 1].first <= c + 1) j++;
      let off = chunks[c];
      for (let k = 0; k < map[j].per && n < count; k++, n++) {
        const dur = deltas[n] || 0;
        samples.push({ off, size: size(n), pts: dts + (offs[n] || 0), dur, key: !keys || keys.has(n + 1) });
        off += size(n); dts += dur;
      }
    }
  } else { // MP4 terfragmentasi (moof)
    const trex = boxes(moov.s, moov.e).find(b => b.type === 'mvex');
    const tx = trex && boxes(trex.s, trex.e).find(b => b.type === 'trex' && u32(b.s + 4) === trackId);
    for (const moof of top.filter(b => b.type === 'moof')) for (const traf of boxes(moof.s, moof.e).filter(b => b.type === 'traf')) {
      const tfhd = child(traf, 'tfhd'), f = u32(tfhd.s) & 0xffffff;
      if (u32(tfhd.s + 4) !== trackId) continue;
      let p = tfhd.s + 8, base = moof.at;
      if (f & 1) { base = u64(p); p += 8; }
      if (f & 2) p += 4;
      let dDur = tx ? u32(tx.s + 12) : 0, dSize = tx ? u32(tx.s + 16) : 0, dFlags = tx ? u32(tx.s + 20) : 0;
      if (f & 8) { dDur = u32(p); p += 4; }
      if (f & 16) { dSize = u32(p); p += 4; }
      if (f & 32) dFlags = u32(p);
      const tfdt = child(traf, 'tfdt');
      if (tfdt) dts = u8[tfdt.s] === 1 ? u64(tfdt.s + 4) : u32(tfdt.s + 4);
      let off = base;
      for (const trun of boxes(traf.s, traf.e).filter(b => b.type === 'trun')) {
        const tf = u32(trun.s) & 0xffffff, n = u32(trun.s + 4);
        let q = trun.s + 8, first = null;
        if (tf & 1) { off = base + i32(q); q += 4; }
        if (tf & 4) { first = u32(q); q += 4; }
        for (let i = 0; i < n; i++) {
          let dur = dDur, size = dSize, flags = i === 0 && first !== null ? first : dFlags, cto = 0;
          if (tf & 0x100) { dur = u32(q); q += 4; }
          if (tf & 0x200) { size = u32(q); q += 4; }
          if (tf & 0x400) { flags = u32(q); q += 4; }
          if (tf & 0x800) { cto = i32(q); q += 4; }
          samples.push({ off, size, pts: dts + cto, dur, key: !(flags & 0x10000) });
          off += size; dts += dur;
        }
      }
    }
  }
  if (!samples.length) return null;
  // waktu mulai tampil (edit list), kalau tidak ada pakai pts terkecil
  const elst = path(trak, 'edts', 'elst');
  let start = null;
  if (elst) {
    const long = u8[elst.s] === 1;
    for (let i = 0, p = elst.s + 8; i < u32(elst.s + 4); i++, p += long ? 20 : 12) {
      const t = long ? (i32(p + 8) < 0 ? -1 : u64(p + 8)) : i32(p + 4);
      if (t >= 0) { start = t; break; }
    }
  }
  if (start === null) start = samples.reduce((a, s) => Math.min(a, s.pts), Infinity);
  const end = samples.reduce((a, s) => Math.max(a, s.pts + s.dur), 0);
  return {
    codec, description, width, height, rotation, duration: (end - start) / timescale,
    samples: samples.map(s => ({ data: u8.subarray(s.off, s.off + s.size), time: (s.pts - start) / timescale, dur: s.dur / timescale, key: s.key }))
  };
}

// Decode semua frame berurutan; onFrame harus langsung memakai frame (ditutup sesudahnya)
async function decodeFrames(track, config, onFrame, busy, cancelled) {
  const queue = [];
  let error = null, flushed = false, next = 0, last = performance.now();
  const dec = new VideoDecoder({ output: f => queue.push(f), error: e => error = e });
  try {
    dec.configure(config);
    while (true) {
      if (error) throw error;
      if (cancelled()) return;
      if (queue.length && !busy()) {
        const f = queue.shift();
        try { onFrame(f); } finally { f.close(); }
        last = performance.now();
        continue;
      }
      if (next < track.samples.length && queue.length < 4 && dec.decodeQueueSize < 8) {
        const s = track.samples[next++];
        dec.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.time * 1e6), duration: Math.round(s.dur * 1e6), data: s.data }));
        if (next === track.samples.length) dec.flush().then(() => flushed = true, e => error = error || e);
        continue;
      }
      if (flushed && !queue.length) return;
      if (performance.now() - last > 30000) throw new Error(`decoder video berhenti merespons (${track.codec})`);
      await new Promise(r => setTimeout(r, 4));
    }
  } finally {
    queue.forEach(f => f.close());
    if (dec.state !== 'closed') dec.close();
  }
}
