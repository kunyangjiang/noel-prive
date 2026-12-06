// 扫描采样目录：从文件名读音名，再用自相关测实际音高，算出每个乐器文件夹的八度偏差，写 samples.json
import fs from 'node:fs'; import path from 'node:path'; import { readWav } from './wav.mjs';
const ROOT = 'E:/Noël Privé/_audio_src';
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.toLowerCase().endsWith('.wav') ? [path.join(d, e.name)] : []);
function pitch(ch, sr) {
  const x = ch[0], s0 = Math.floor(sr * .25), N = Math.min(Math.floor(sr * .35), x.length - s0 - 2000);
  if (N < 2000) return null;
  let best = 0, bl = 0; const minL = Math.floor(sr / 1800), maxL = Math.min(Math.floor(sr / 26), 1999);
  const r = []; let e0 = 0; for (let i = 0; i < N; i++) e0 += x[s0 + i] ** 2;
  for (let L = minL; L <= maxL; L++) { let s = 0, e1 = 0; for (let i = 0; i < N; i++) { s += x[s0 + i] * x[s0 + i + L]; e1 += x[s0 + i + L] ** 2; } r[L] = s / Math.sqrt(e0 * e1 + 1e-12); }
  for (let L = minL + 1; L < maxL; L++) if (r[L] > .8 * Math.max(...r.slice(minL, maxL).filter(Number.isFinite)) && r[L] >= r[L - 1] && r[L] >= r[L + 1]) { bl = L; best = r[L]; break; }
  if (!bl) return null;
  return 69 + 12 * Math.log2(sr / bl / 440);
}
const files = walk(ROOT), out = {};
for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/'), dir = path.dirname(rel), name = path.basename(rel);
  const m = name.match(/_([A-G]#?)(-?\d)(?=[_.])/);
  const vel = +(name.match(/_v(\d)/)?.[1] || 0) || ({ pp: 1, p: 2, mp: 2, mf: 3, f: 4, ff: 5 }[name.match(/_(pp|p|mp|mf|f|ff)\d?[_.]/)?.[1]] || 3);
  const named = m ? 12 * (+m[2] + 1) + NOTE[m[1]] : null;
  let det = null, len = 0;
  try { const w = readWav(f); len = w.ch[0].length / w.sr; if (named !== null || /Timpani/.test(name)) det = pitch(w.ch, w.sr); } catch (e) { console.log('bad', rel, e.message); continue; }
  (out[dir] ||= []).push({ file: rel, named, det: det && +det.toFixed(2), vel, len: +len.toFixed(2) });
}
for (const [dir, arr] of Object.entries(out)) {
  const offs = arr.filter(s => s.named !== null && s.det !== null).map(s => Math.round((s.det - s.named) / 12) * 12).sort((a, b) => a - b);
  const off = offs.length ? offs[offs.length >> 1] : 0;
  arr.forEach(s => s.midi = s.named !== null ? s.named + off : s.det && Math.round(s.det));
  console.log(dir.padEnd(60), arr.length, 'off', off, 'offs', [...new Set(offs)].join(','), 'len', Math.min(...arr.map(s => s.len)), '-', Math.max(...arr.map(s => s.len)));
}
fs.writeFileSync('samples.json', JSON.stringify(out));
