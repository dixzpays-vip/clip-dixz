// Muxer MP4 kecil: ftyp + moov (di depan) + mdat
function muxMP4(tracks) {
  const enc = new TextEncoder();
  const cat = a => { let n = 0; for (const x of a) n += x.length; const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const u8 = (...v) => new Uint8Array(v);
  const u16 = v => u8(v >>> 8 & 255, v & 255);
  const u32 = v => u8(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255);
  const z = n => new Uint8Array(n);
  const box = (t, ...c) => { const b = cat(c); return cat([u32(b.length + 8), enc.encode(t), b]); };
  const full = (t, ver, flags, ...c) => box(t, u8(ver, 0, 0, flags), ...c);
  const matrix = cat([u32(0x10000), z(12), u32(0x10000), z(12), u32(0x40000000)]);
  const desc = (tag, body) => cat([u8(tag, body.length), body]);

  function entry(t) {
    if (t.type === 'video') {
      const head = [z(6), u16(1), z(16), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), z(4), u16(1), z(32), u16(24), u16(0xffff)];
      if (t.codec === 'avc') return box('avc1', ...head, box('avcC', t.config));
      return box('vp09', ...head, full('vpcC', 1, 0, u8(0, 40, 0x82, 1, 1, 1), u16(0)));
    }
    const head = [z(6), u16(1), z(8), u16(t.channels), u16(16), z(4), u32(48000 * 65536)];
    if (t.codec === 'aac') {
      const dsi = desc(5, t.config);
      const dcd = desc(4, cat([u8(0x40, 0x15, 0, 0, 0), u32(160000), u32(160000), dsi]));
      return box('mp4a', ...head, full('esds', 0, 0, desc(3, cat([u16(2), u8(0), dcd, desc(6, u8(2))]))));
    }
    return box('Opus', ...head, box('dOps', u8(0, t.channels), u16(312), u32(48000), u16(0), u8(0)));
  }

  function trak(t, id, offsets, movieDur) {
    const isV = t.type === 'video';
    const total = t.samples.reduce((a, s) => a + s.duration, 0);
    const runs = [];
    for (const s of t.samples) { const l = runs[runs.length - 1]; if (l && l[1] === s.duration) l[0]++; else runs.push([1, s.duration]); }
    const keys = t.samples.map((s, i) => s.key ? i + 1 : 0).filter(Boolean);
    const stbl = box('stbl',
      full('stsd', 0, 0, u32(1), entry(t)),
      full('stts', 0, 0, u32(runs.length), ...runs.flatMap(r => [u32(r[0]), u32(r[1])])),
      ...(isV ? [full('stss', 0, 0, u32(keys.length), ...keys.map(u32))] : []),
      full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
      full('stsz', 0, 0, u32(0), u32(t.samples.length), ...t.samples.map(s => u32(s.data.length))),
      full('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)));
    return box('trak',
      full('tkhd', 0, 3, z(8), u32(id), z(4), u32(movieDur), z(8), u16(0), u16(0), u16(isV ? 0 : 0x100), u16(0), matrix, u32((isV ? t.width : 0) * 65536), u32((isV ? t.height : 0) * 65536)),
      box('mdia',
        full('mdhd', 0, 0, z(8), u32(t.timescale), u32(total), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, z(4), enc.encode(isV ? 'vide' : 'soun'), z(12), u8(0)),
        box('minf',
          isV ? full('vmhd', 0, 1, z(8)) : full('smhd', 0, 0, z(4)),
          box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          stbl)));
  }

  // urutkan sampel berdasarkan waktu (interleave)
  const order = [];
  tracks.forEach((t, ti) => { let time = 0; t.samples.forEach((s, i) => { order.push({ ti, i, time: time / t.timescale, s }); time += s.duration; }); });
  order.sort((a, b) => a.time - b.time || a.ti - b.ti);
  const movieDur = Math.round(Math.max(...tracks.map(t => t.samples.reduce((a, s) => a + s.duration, 0) / t.timescale)) * 1000);
  const ftyp = box('ftyp', enc.encode('isom'), u32(512), enc.encode('isomiso2mp41'));
  const moov = base => {
    const offs = tracks.map(() => []); let p = base;
    for (const o of order) { offs[o.ti].push(p); p += o.s.data.length; }
    return box('moov',
      full('mvhd', 0, 0, z(8), u32(1000), u32(movieDur), u32(0x10000), u16(0x100), z(10), matrix, z(24), u32(tracks.length + 1)),
      ...tracks.map((t, i) => trak(t, i + 1, offs[i], movieDur)));
  };
  const size = moov(0).length;
  const dataLen = order.reduce((a, o) => a + o.s.data.length, 0);
  return new Blob([ftyp, moov(ftyp.length + size + 8), u32(dataLen + 8), enc.encode('mdat'), ...order.map(o => o.s.data)], { type: 'video/mp4' });
}
