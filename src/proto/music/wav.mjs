// 最简单的 WAV 读写：PCM 16/24/32 位与 32 位浮点；读出来是每声道一条 Float32Array
import fs from 'node:fs';
export function readWav(path) {
  const b = fs.readFileSync(path); let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    else if (id === 'data') { data = [p + 8, Math.min(n, b.length - p - 8)]; }
    p += 8 + n + (n & 1);
  }
  const { ch, sr, bits, tag } = fmt, bps = bits / 8, frames = Math.floor(data[1] / (bps * ch));
  const out = Array.from({ length: ch }, () => new Float32Array(frames));
  let q = data[0];
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++, q += bps) {
    let v;
    if (bits === 16) v = b.readInt16LE(q) / 32768;
    else if (bits === 24) v = b.readIntLE(q, 3) / 8388608;
    else if (bits === 32 && tag === 3) v = b.readFloatLE(q);
    else if (bits === 32) v = b.readInt32LE(q) / 2147483648;
    else v = (b[q] - 128) / 128;
    out[c][i] = v;
  }
  return { sr, ch: out };
}
export function writeWav(path, chans, sr) {
  const n = chans[0].length, C = chans.length, b = Buffer.alloc(44 + n * C * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * C * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(C, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * C * 2, 28); b.writeUInt16LE(C * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * C * 2, 40);
  let q = 44; for (let i = 0; i < n; i++) for (let c = 0; c < C; c++, q += 2) { const v = Math.max(-1, Math.min(1, chans[c][i])); b.writeInt16LE(Math.round(v * 32767), q); }
  fs.writeFileSync(path, b);
}
