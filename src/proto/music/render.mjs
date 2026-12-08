// 离线渲染：node render.mjs A|B → ../tree/godcue-A.wav（或 -B）＋ cue-A.json
// 采样：VSCO 2 CE 与 VCSL（Versilian Studios，CC0）。我听不到声音，所以：
//   · 每条音轨先单独渲染、测"发声时的响度"，再按角色对齐到目标电平；
//   · 输出每一段的整体响度和"手机外放频段"（300–5000 Hz）的响度，检查情绪曲线在手机上是否还成立；
//   · 检查爆音。
import fs from 'node:fs'; import path from 'node:path';
import { readWav, writeWav } from './wav.mjs';
import { SR, TOTAL, build, T } from './scores.mjs';

const VAR = (process.argv[2] || 'A').toUpperCase();
const { tracks, sfx, cue } = build(VAR);
const ROOT = 'E:/Noël Privé/_audio_src/';
const OUT = path.resolve(import.meta.dirname, '../tree/');
const S = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'samples.json'), 'utf8'));
const LEN = Math.ceil(TOTAL * SR);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const VS = 'VSCO-2-CE/', VC = 'VCSL/';
const INST = {
  flute: { dir: VS + 'Woodwinds/Flute/susvib', pan: -.2, send: .55, db: -21, rel: .4 },
  oboe: { dir: VS + 'Woodwinds/Oboe/Vib', pan: .12, send: .5, db: -19, rel: .35 },
  clar: { dir: VS + 'Woodwinds/Clarinet/susLong', pan: -.05, send: .5, db: -22, rel: .35 },
  horn: { dir: VS + 'Brass/F Horn/sus', pan: -.3, send: .6, db: -17, rel: .45 },
  horn2: { dir: VS + 'Brass/F Horn/sus', pan: -.42, send: .6, db: -19, rel: .45 },
  tbn: { dir: VS + 'Brass/Tenor Trombone/sus', pan: .32, send: .55, db: -20, rel: .4 },
  tuba: { dir: VS + 'Brass/Tuba/sus', pan: .45, send: .5, db: -22, rel: .4, drive: 1 },
  vln: { dir: VS + 'Strings/Violin Section/susVib', trem: VS + 'Strings/Violin Section/Trem', pan: -.5, send: .5, db: -17, rel: .6 },
  vln2: { dir: VS + 'Strings/Violin Section/susVib', pan: -.25, send: .5, db: -20, rel: .6 },
  viola: { dir: VS + 'Strings/Viola Section/susvib', trem: VS + 'Strings/Viola Section/trem', pan: .12, send: .5, db: -20, rel: .6 },
  violaspic: { dir: VS + 'Strings/Viola Section/spic', kind: 'hit', pan: .1, send: .4, db: -24, ring: .3 },
  cello: { dir: VS + 'Strings/Cello Section/susvib', trem: VS + 'Strings/Cello Section/trem', pan: .35, send: .45, db: -18, rel: .6 },
  cellospic: { dir: VS + 'Strings/Cello Section/spic', kind: 'hit', pan: .3, send: .4, db: -21, ring: .35 },
  bass: { dir: VS + 'Strings/Solo Contrabass/SusVib', pan: .5, send: .4, db: -20, rel: .7, drive: 1 },
  harp: { dir: VS + 'Strings/Harp', kind: 'hit', pan: -.6, send: .55, db: -21, ring: 2.5 },
  glock: { dir: VS + 'Percussion/Glock', kind: 'hit', pan: .2, send: .7, db: -28, ring: 4 },
  chimes: { dir: VC + 'Idiophones/Struck Idiophones/Hand Chimes', kind: 'hit', pan: .25, send: .75, db: -25, ring: 6 },
  timp: { dir: VS + 'Percussion/Timpani', kind: 'hit', pitchedBy: 'det', filt: /Hit/, pan: .08, send: .45, db: -16, ring: 3.5, drive: 1 },
  timproll: { dir: VS + 'Percussion/Timpani/Rolls', kind: 'roll', pitchedBy: 'det', pan: .08, send: .5, db: -19, rel: .5, drive: 1 },
  bassdrum: { dir: VC + 'Membranophones/Struck Membranophones/Bass Drum 2', kind: 'hit', unpitched: true, filt: /bassdrum_hit_/, pan: 0, send: .6, db: -15, ring: 6, drive: 1.4 },
  bells: { dir: VC + 'Idiophones/Struck Idiophones/Tubular Bells 1', kind: 'hit', pan: -.3, send: .85, db: -23, ring: 9, lp: 3000 },
  gong: { dir: VC + 'Idiophones/Struck Idiophones/Gong 1', kind: 'hit', unpitched: true, pan: .15, send: .7, db: -19, ring: 22 },
  cymbal: { dir: VC + 'Idiophones/Struck Idiophones/Suspended Cymbal 1', kind: 'hit', unpitched: true, pan: -.15, send: .7, db: -22, ring: 18 },
  mtree: { dir: VC + 'Idiophones/Struck Idiophones/Mark Trees/Legacy', kind: 'hit', unpitched: true, pan: .4, send: .8, db: -30, ring: 12 },
  organQ: { dir: VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet', pan: -.05, send: .7, db: -21, rel: .8 },
  organL: { dir: VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud', pan: 0, send: .7, db: -15, rel: 1.0 },
  pedQ: { dir: VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet Pedal', pan: 0, send: .6, db: -21, rel: .9, drive: 1.2 },
  pedL: { dir: VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud Pedal', pan: 0, send: .6, db: -17, rel: 1.0, drive: 1.2 },
  choir: { dir: VS + 'Strings/Viola Section/susvib', layer: VS + 'Woodwinds/Clarinet/susLong', layer2: VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet', formant: [720, 1180, 2700], pan: 0, send: .8, db: -18, rel: .9 },
  voice: { dir: VS + 'Strings/Violin Section/susVib', layer: VS + 'Woodwinds/Flute/susvib', formant: [620, 1120, 2750], pan: 0, send: .5, db: -19, rel: .7 },
  mbox: { dir: VS + 'Percussion/Glock', low: VC + 'Idiophones/Struck Idiophones/Hand Chimes', kind: 'hit', pan: 0, send: .25, db: -22, ring: 3.2, room: true, hp: 500 },
};

const cache = new Map();
const load = rel => { if (!cache.has(rel)) cache.set(rel, readWav(ROOT + rel)); return cache.get(rel); };
const rnd = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
function pick(dir, midi, v, filt) {
  let list = (S[dir] || []).filter(s => !filt || filt.test(s.file));
  if (!list.length) throw new Error('没有采样 ' + dir + ' ' + filt);
  const pit = s => s.midi ?? s.det;
  if (midi != null && list.some(s => pit(s) != null)) { list = list.filter(s => pit(s) != null); const best = Math.min(...list.map(s => Math.abs(pit(s) - midi))); list = list.filter(s => Math.abs(pit(s) - midi) <= best + .51); }
  const vels = [...new Set(list.map(s => s.vel))].sort((a, b) => a - b);
  const want = vels[Math.min(vels.length - 1, Math.floor(v * vels.length * .999))];
  const c = list.filter(s => s.vel === want); return c[Math.floor(rnd() * c.length)];
}

// 空间：0 = 雪原（大），1 = 房间（小）
const spaceFx = sfx.find(f => f.type === 'space');
const roomK = t => spaceFx ? ss(spaceFx.t, spaceFx.to, t) : 0;

function renderNote(buf, name, ev, dirOverride) {
  const I = INST[name];
  let dir = dirOverride || I.dir, kind = I.kind || 'sus';
  if (ev.art === 'trem' && I.trem) dir = I.trem;
  if (name === 'mbox' && ev.m < 79) dir = I.low;
  let filt = I.filt || null;
  if (ev.pick) filt = new RegExp(ev.pick.replace(/\./g, '\\.'));
  if (name === 'bassdrum' && ev.pick) filt = new RegExp('bassdrum_' + ev.pick);
  if (name === 'timp' || name === 'timproll') { const base = filt; filt = { test: f => (!base || base.test(f)) && S[dir].find(s => s.file === f)?.det } }
  const s = pick(dir, I.unpitched ? null : ev.m, ev.v, filt);
  const w = load(s.file);
  const src = I.unpitched ? null : (s.midi ?? s.det);
  const ratio = (src == null ? 1 : Math.pow(2, (ev.m - src) / 12)) * w.sr / SR;
  const L = w.ch[0], R = w.ch[1] || w.ch[0], n = L.length;
  let tStart = ev.t;
  const cres = (ev.pick || '').match(/cresc_([\d.]+)s/); if (ev.end && cres) tStart = ev.end - +cres[1];
  const t0 = Math.round(tStart * SR);
  const sustain = kind === 'sus' || kind === 'roll' || /nloop|roll_|cresc_/.test(ev.pick || '') && name !== 'cymbal';
  const rel = ev.rel ?? I.rel ?? .4;
  const natural = (n / w.sr) / (ratio * SR / w.sr);
  const durS = sustain ? ev.d + rel : Math.min(natural, Math.max(ev.d, cres ? +cres[1] + 3 : 0) + (I.ring ?? 1.5));
  const total = Math.floor(durS * SR), chokeAt = ev.choke ? Math.round((ev.choke - tStart) * SR) : Infinity;
  const loopS = Math.floor(n * .35), loopE = Math.floor(n - Math.min(n * .1, w.sr * .5)), W = Math.floor(Math.min(w.sr * .25, (loopE - loopS) * .3)), LL = loopE - loopS - W;
  const g = Math.pow(ev.v, 1.25);
  const pan = Math.max(-1, Math.min(1, (I.pan || 0) + (ev.pan || 0) + (name === 'mbox' ? (ev.m - 84) * .02 : 0))), th = (pan + 1) * Math.PI / 4, gl = Math.cos(th) * Math.SQRT2, gr = Math.sin(th) * Math.SQRT2;
  const lpF = ev.lp || I.lp; const a = lpF ? 1 - Math.exp(-2 * Math.PI * lpF / SR) : 1; let yl = 0, yr = 0;
  const fadeIn = Math.floor(SR * (ev.v < .35 && sustain ? .06 : .004)), relN = Math.floor(rel * SR), endFade = Math.floor(SR * .5);
  const [c0, c1] = ev.cresc || [1, 1], dN = Math.max(1, ev.d * SR);
  const rd = (q, out) => { const k = q | 0, f = q - k; out[0] = L[k] + (L[k + 1] - L[k]) * f; out[1] = R[k] + (R[k + 1] - R[k]) * f; };
  const A2 = [0, 0], B2 = [0, 0];
  for (let i = 0; i < total; i++) {
    const o = t0 + i; if (o >= LEN) break; if (o < 0) continue;
    const pp = i * ratio; let vl, vr;
    if (pp < loopE - W || !sustain || LL <= 0) { if (pp >= n - 1) break; rd(pp, A2); vl = A2[0]; vr = A2[1]; }
    else { const q = loopS + ((pp - (loopE - W) + (loopE - W - loopS)) % LL), u = q - loopS;
      if (u < W) { const f = u / W; rd(q + LL, A2); rd(q, B2); vl = A2[0] * (1 - f) + B2[0] * f; vr = A2[1] * (1 - f) + B2[1] * f; } else { rd(q, A2); vl = A2[0]; vr = A2[1]; } }
    let e = g * (c0 + (c1 - c0) * Math.min(1, i / dN));
    if (i < fadeIn) e *= i / fadeIn;
    if (sustain && i > ev.d * SR) e *= Math.max(0, 1 - (i - ev.d * SR) / relN) ** 1.5;
    if (!sustain && i > total - endFade) e *= (total - i) / endFade;
    if (i > chokeAt) e *= Math.max(0, 1 - (i - chokeAt) / (SR * .06));
    if (lpF) { yl += a * (vl - yl); yr += a * (vr - yr); vl = yl; vr = yr; }
    buf[0][o] += vl * e * gl; buf[1][o] += vr * e * gr;
    if (ev.space != null) { buf.space ||= new Float32Array(LEN); buf.space[o] = ev.space + 1; }
  }
  if (name === 'mbox') { // 机芯拨片的一声"嗒"：很短的高频噪声
    for (let i = 0; i < SR * .006; i++) { const o = t0 + i; if (o >= LEN) break; const v = (rnd() * 2 - 1) * .05 * ev.v * (1 - i / (SR * .006)); buf[0][o] += v; buf[1][o] += v; }
  }
}

function biquad(x, type, f, Q = .707) {
  const w0 = 2 * Math.PI * f / SR, al = Math.sin(w0) / (2 * Q), c = Math.cos(w0);
  let b0, b1, b2; if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al, y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function activeDb(buf) {
  const blk = 4410, rms = [];
  for (let i = 0; i + blk < LEN; i += blk) { let s = 0; for (let k = i; k < i + blk; k += 4) s += buf[0][k] ** 2 + buf[1][k] ** 2; rms.push(Math.sqrt(s / (blk / 2))); }
  const mx = Math.max(...rms); if (!mx) return -120;
  const act = rms.filter(r => r > mx * .1); return 20 * Math.log10(Math.sqrt(act.reduce((a, r) => a + r * r, 0) / act.length));
}

const mixL = new Float32Array(LEN), mixR = new Float32Array(LEN);
const fieldL = new Float32Array(LEN), fieldR = new Float32Array(LEN), roomL = new Float32Array(LEN), roomR = new Float32Array(LEN);
function toBus(l, r, i, send, sp, roomOnly) {     // sp：这一刻在雪原(0)还是房间(1)
  mixL[i] += l; mixR[i] += r;
  const k = roomOnly ? 1 : sp;
  fieldL[i] += l * send * (1 - k); fieldR[i] += r * send * (1 - k); roomL[i] += l * send * k * .8; roomR[i] += r * send * k * .8;
}
const report = [];
for (const [name, evs] of Object.entries(tracks)) {
  const I = INST[name]; if (!I) { console.log('跳过', name); continue; }
  let buf = [new Float32Array(LEN), new Float32Array(LEN)];
  for (const ev of evs) renderNote(buf, name, ev);
  for (const [lk, amt] of [['layer', .7], ['layer2', .35]]) if (I[lk]) { const b2 = [new Float32Array(LEN), new Float32Array(LEN)]; for (const ev of evs) renderNote(b2, name, { ...ev, v: ev.v * .8 }, I[lk]); for (let c = 0; c < 2; c++) for (let i = 0; i < LEN; i++) buf[c][i] += b2[c][i] * amt; }
  if (I.formant) { const [f1, f2, f3] = I.formant; const sp = buf.space; buf = buf.map(x => { const a = biquad(x, 'bp', f1, 3.5), b = biquad(x, 'bp', f2, 5), c = biquad(x, 'bp', f3, 7); const y = new Float32Array(LEN); for (let i = 0; i < LEN; i++) y[i] = a[i] * 1.6 + b[i] + c[i] * .35 + x[i] * .3; return y; }); buf.space = sp; }
  if (I.hp) { const sp = buf.space; buf = buf.map(x => biquad(x, 'hp', I.hp, .7)); buf.space = sp; }
  if (I.drive) { // 给低音加一点泛音：手机喇叭放不出最低的基频，但能听到它的二、三次谐波
    const sp = buf.space; buf = buf.map(x => { const h = new Float32Array(LEN); for (let i = 0; i < LEN; i++) h[i] = Math.tanh(x[i] * 6 * I.drive) / 6; const hh = biquad(h, 'hp', 140, .7); const y = new Float32Array(LEN); for (let i = 0; i < LEN; i++) y[i] = x[i] + hh[i] * .9; return y; }); buf.space = sp; }
  const meanV = evs.reduce((a, e) => a + e.v, 0) / evs.length;
  const db = activeDb(buf), target = I.db + 20 * Math.log10(Math.pow(meanV / .6, 1.25)), gain = Math.pow(10, (target - db) / 20);
  report.push(`${name.padEnd(10)} 音符 ${String(evs.length).padStart(4)}  增益 ${(20 * Math.log10(gain)).toFixed(1).padStart(6)} dB`);
  for (let i = 0; i < LEN; i++) {
    const sp = buf.space && buf.space[i] ? buf.space[i] - 1 : roomK(i / SR);
    toBus(buf[0][i] * gain, buf[1][i] * gain, i, I.send, sp, I.room);
  }
}
console.log(report.join('\n'));

// ---------- 音效（有机的噪声与采样） ----------
const noise = () => rnd() * 2 - 1;
function placeSample(rel, t, gain, { ratio = 1, pan = 0, send = .6, sweep = null, lp = null, dur = null } = {}) {
  const w = load(rel), L = w.ch[0], R = w.ch[1] || L, th = (pan + 1) * Math.PI / 4, gl = Math.cos(th) * Math.SQRT2, gr = Math.sin(th) * Math.SQRT2;
  let p = 0, yl = 0, yr = 0; const a = lp ? 1 - Math.exp(-2 * Math.PI * lp / SR) : 1, maxN = dur ? dur * SR : Infinity;
  for (let i = 0, o = Math.round(t * SR); o < LEN && i < maxN; i++, o++) {
    p += (sweep ? sweep(i / SR) : ratio) * w.sr / SR; const k = p | 0; if (k >= L.length - 1) break;
    let vl = L[k], vr = R[k]; if (lp) { yl += a * (vl - yl); yr += a * (vr - yr); vl = yl; vr = yr; }
    const fade = Math.min(1, (L.length - k) / (w.sr * .3), dur ? (maxN - i) / (SR * .8) : 1, i / (SR * .02));
    toBus(vl * gain * gl * fade, vr * gain * gr * fade, o, send, roomK(o / SR), false);
  }
}
function noiseBurst(t, dur, gain, f0, f1, Q, pan = 0, send = .6, shape = u => Math.sin(Math.PI * u)) {
  const n = Math.round(dur * SR), t0 = Math.round(t * SR), th = (pan + 1) * Math.PI / 4;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const o = t0 + i; if (o >= LEN) break; const u = i / n, f = f0 * Math.pow(f1 / f0, u), w0 = 2 * Math.PI * f / SR, al = Math.sin(w0) / (2 * Q), cs = Math.cos(w0);
    const x = noise(); const v = (al * x - al * x2 + 2 * cs * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x; y2 = y1; y1 = v;
    const s = v * gain * shape(u); toBus(s * Math.cos(th) * Math.SQRT2, s * Math.sin(th) * Math.SQRT2, o, send, roomK(o / SR), false);
  }
}
const sfile = (dir, re) => S[dir].find(s => re.test(s.file)).file;
for (const f of sfx) {
  if (f.type === 'wind') {
    for (let c = 0; c < 2; c++) {
      const x = new Float32Array(LEN); let b = 0; for (let i = 0; i < LEN; i++) { b = (b + .02 * noise()) / 1.02; x[i] = b * 3.5; }
      const y = biquad(biquad(x, 'lp', 900), 'hp', 150); let gust = 0, gt = 0;
      for (let i = 0; i < LEN; i++) {
        const t = i / SR; if (i % 2205 === 0) gt = .5 + .5 * Math.sin(t * .37 + c) * Math.sin(t * .13 + 1.3 * c);
        gust += (gt - gust) * .0004;
        let env = 0;
        if (t < f.until) env = Math.min(1, t / 4) * (t > cue.sections.醒 ? 1 + .6 * (t - cue.sections.醒) / (f.until - cue.sections.醒) : .8);
        if (t > f.back) env = .4 * Math.min(1, (t - f.back) / 5) * (1 - ss(cue.collapse, cue.flameLeaves + 2, t));
        const v = y[i] * env * (.35 + .65 * gust) * .05;
        (c ? mixR : mixL)[i] += v; (c ? fieldR : fieldL)[i] += v * .3;
      }
    }
  }
  if (f.type === 'ember') { // 火出发：几声细碎的噼啪（随机脉冲）＋一口暖的气
    noiseBurst(f.t, .9, .06, 500, 900, .8, f.pan, .6);
    for (let k = 0; k < 7; k++) noiseBurst(f.t + rnd() * .8, .012, .1, 3000 + rnd() * 3000, 2500, 1.5, f.pan + (rnd() - .5) * .2, .4, u => 1 - u);
  }
  if (f.type === 'swallow') noiseBurst(f.t - .7, .75, .09, 1800, 260, 1.2, 0, .5, u => Math.pow(u, 1.5) * (u > .95 ? (1 - u) / .05 : 1));
  if (f.type === 'ice') { const g = sfile(VC + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Fast', /./); [[0, -.5, 2.4], [.38, .55, 2.9], [.95, -.1, 1.9]].forEach(([dt, pan, r0]) => placeSample(g, f.t + dt, .2, { pan, send: .9, sweep: t => r0 * Math.exp(-t * 2.2) + .35, dur: 2.5 })); }
  if (f.type === 'dust') { const far = f.r === 'forest'; noiseBurst(f.t - .05, far ? 4.5 : 2.6, far ? .05 : .07, far ? 900 : 2600, far ? 250 : 700, .7, far ? .3 : -.2, far ? .9 : .6, u => Math.pow(1 - u, 2) * Math.min(1, u * 30)); }
  if (f.type === 'rumble') placeSample(sfile(VC + 'Membranophones/Struck Membranophones/Bass Drum 2', /rub10/), f.t + .15, .5, { ratio: .8, send: .6, lp: 400 });
  if (f.type === 'blower') placeSample(sfile(VC + 'Aerophones/Edge-blown Aerophones/Pipe Organ', /Blower/), f.t, .35, { send: .5, dur: f.dur });
  if (f.type === 'mboxwind') { const t0 = Math.round(f.t * SR), t1 = Math.round(f.until * SR); let ph = 0; for (let o = t0; o < Math.min(LEN, t1); o++) { ph += 1; const tick = (ph % Math.round(SR * .09)) < 40 ? noise() * .006 : 0; const fade = Math.min(1, (o - t0) / SR, (t1 - o) / (SR * 2)); toBus(tick * fade, tick * fade, o, .1, 1, true); } }
}

// ---------- 两个空间：雪原（5.2 秒，暗，长的预延迟）与房间（0.7 秒，暖，近） ----------
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const a = i + j, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function makeIR(seed, len, pre, dark, refl) {
  const n = Math.floor(SR * len), ir = new Float64Array(n); let lp = 0, s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const P = Math.floor(SR * pre);
  for (let i = P; i < n; i++) { const t = (i - P) / (n - P); lp += (r() - lp) * (dark[0] - dark[1] * t); ir[i] = lp * Math.pow(1 - t, 2.4) * Math.min(1, (i - P) / 600); }
  refl.forEach(([d, a]) => { const k = P + Math.floor(d * SR); if (k < n) ir[k] += a; });
  let e = 0; for (const v of ir) e += v * v; const k = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) ir[i] *= k; return ir;
}
let NF = 1; while (NF < LEN + SR * 6) NF <<= 1;
function convolve(x, ir) {
  const re = new Float64Array(NF), im = new Float64Array(NF), hr = new Float64Array(NF), hi = new Float64Array(NF);
  re.set(x); hr.set(ir); fft(re, im, false); fft(hr, hi, false);
  for (let i = 0; i < NF; i++) { const a = re[i] * hr[i] - im[i] * hi[i], b = re[i] * hi[i] + im[i] * hr[i]; re[i] = a; im[i] = b; }
  fft(re, im, true); return re.subarray(0, LEN);
}
console.log('混响卷积…');
const FIELD = [makeIR(7, 5.2, .045, [.5, .44], [[.03, .3], [.071, -.25], [.13, .2]]), makeIR(99991, 5.2, .05, [.5, .44], [[.037, .3], [.083, -.22], [.12, .2]])];
const ROOM = [makeIR(31, .75, .004, [.75, .5], [[.004, .5], [.009, -.4], [.013, .3], [.021, -.25]]), makeIR(77, .75, .005, [.75, .5], [[.005, .5], [.011, -.35], [.016, .3], [.023, -.2]])];
const fwL = convolve(fieldL, FIELD[0]), fwR = convolve(fieldR, FIELD[1]), rwL = convolve(roomL, ROOM[0]), rwR = convolve(roomR, ROOM[1]);
const outL = new Float32Array(LEN), outR = new Float32Array(LEN);
for (let i = 0; i < LEN; i++) { outL[i] = mixL[i] + fwL[i] * .62 + rwL[i] * .4; outR[i] = mixR[i] + fwR[i] * .62 + rwR[i] * .4; }

// 万物静止：连混响一起切断；吸气
const gate = sfx.find(f => f.type === 'gate');
{ const g0 = Math.round(gate.t * SR), g1 = Math.round(gate.to * SR), fd = Math.round(.015 * SR), fl = Math.round((gate.fade || 0) * SR);
  if (fl) { for (let i = g0; i < g1; i++) { const u = (i - g0) / fl, k = u < 1 ? Math.pow(1 - u, 2.2) : 0; outL[i] *= k; outR[i] *= k; } }   // C2：余音自然消下去，不是一刀切
  else for (let i = g0 - fd; i < g1; i++) { const k = i < g0 ? (g0 - i) / fd : 0; outL[i] *= k; outR[i] *= k; } }
{ const br = sfx.find(f => f.type === 'breath'), n = Math.round(.85 * SR), t0 = Math.round(br.t * SR);
  for (const out of [outL, outR]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const u = i / n, f = 500 + 1000 * u ** 1.4, w0 = 2 * Math.PI * f / SR, al = Math.sin(w0) / 2.4, cs = Math.cos(w0), x = noise();
      const v = (al * x - al * x2 + 2 * cs * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x; y2 = y1; y1 = v; out[t0 + i] += v * Math.pow(u, 1.6) * (u > .97 ? (1 - u) / .03 : 1) * .22; } } }

// C2：重击前 1.5 秒，一记真钹的渐强（采样本身就是渐强），顶点正落在重击上；重击最前面 70 毫秒的瞬态压低约 9 dB
const pre = sfx.find(f => f.type === 'preswell');
if (pre) {
  const rms = (a, b) => { let q = 0, k = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) { q += outL[i] ** 2 + outR[i] ** 2; k += 2; } return Math.sqrt(q / k); };
  const ref = rms(pre.t, pre.t + 1);
  const w = load(sfile(INST.cymbal.dir, /cresc_1.5s/)), L = w.ch[0], R = w.ch[1] || L, rate = w.sr / SR;
  const n = Math.round(1.5 * SR), t0 = Math.round(pre.t * SR) - n;
  let q = 0; for (let i = n - Math.round(.3 * SR); i < n; i++) { const k = Math.min(L.length - 1, i * rate | 0); q += L[k] ** 2; } const tail = Math.sqrt(q / Math.round(.3 * SR));
  const gain = ref * Math.pow(10, -11 / 20) / Math.max(1e-6, tail);
  for (let i = 0; i < n + Math.round(.25 * SR); i++) { const k = i * rate | 0; if (k >= L.length) break; const f = i < n ? 1 : 1 - (i - n) / (.25 * SR); outL[t0 + i] += L[k] * gain * f * .9; outR[t0 + i] += R[k] * gain * f * 1.1; }
  const s0 = Math.round(pre.t * SR) - 40, s1 = Math.round((pre.t + .07) * SR);
  for (let i = s0; i < s1; i++) { const k = .35 + .65 * ss(0, 1, (i - s0) / (s1 - s0)); outL[i] *= k; outR[i] *= k; }
}

// 神变小：声场也变小——立体声收窄、最低的低频慢慢退场
{ const k0 = cue.collapse, k1 = cue.flameLeaves + 4;
  const hpL = biquad(outL, 'hp', 160), hpR = biquad(outR, 'hp', 160);
  for (let i = 0; i < LEN; i++) { const k = ss(k0, k1, i / SR); if (!k) continue;
    let l = outL[i] * (1 - k * .8) + hpL[i] * k * .8, r = outR[i] * (1 - k * .8) + hpR[i] * k * .8;
    const m = (l + r) / 2, s = (l - r) / 2 * (1 - .5 * k); outL[i] = m + s; outR[i] = m - s; } }
// 总线：40 Hz 以下切掉（手机放不出来，只会吃掉音量）
{ const a = biquad(outL, 'hp', 40), b = biquad(outR, 'hp', 40); outL.set(a); outR.set(b); }

// 向上压缩：弱段托起来（手机外放听得见），强段不动，静止段不碰
{
  const hop = 1024, nb = Math.ceil(LEN / hop), lv = new Float32Array(nb);
  for (let b = 0; b < nb; b++) { let s = 0, k = 0; for (let i = b * hop; i < Math.min(LEN, b * hop + hop); i++) { s += outL[i] ** 2 + outR[i] ** 2; k += 2; } lv[b] = s / Math.max(1, k); }
  const W2 = Math.round(1.2 * SR / hop), sm = new Float32Array(nb);
  for (let b = 0; b < nb; b++) { let s = 0, k = 0; for (let j = Math.max(0, b - W2); j <= Math.min(nb - 1, b + W2); j++) { s += lv[j]; k++; } sm[b] = 10 * Math.log10(s / k + 1e-14); }
  let pk = -120; for (const v of sm) pk = Math.max(pk, v);
  const TH = pk - 15, RATIO = .6, MAXB = 16, gdb = new Float32Array(nb);
  for (let b = 0; b < nb; b++) { const t = b * hop / SR, inGate = t > gate.t - .5 && t < gate.to + .1; gdb[b] = inGate || sm[b] < pk - 70 ? 0 : Math.min(MAXB, Math.max(0, (TH - sm[b]) * RATIO)); }
  let g = gdb[0];
  for (let i = 0; i < LEN; i++) { const b = Math.min(nb - 1, i / hop | 0); g += (gdb[b] - g) * .00012; const k = Math.pow(10, g / 20); outL[i] *= k; outR[i] *= k; }
}
let pk = 0; for (let i = 0; i < LEN; i++) pk = Math.max(pk, Math.abs(outL[i]), Math.abs(outR[i]));
const norm = .89 / pk;
for (let i = 0; i < LEN; i++) { outL[i] = Math.tanh(outL[i] * norm * 1.05) / Math.tanh(1.05); outR[i] = Math.tanh(outR[i] * norm * 1.05) / Math.tanh(1.05); }

// ---------- C2：自然声（风、冰、小鹿踩雪）：直接按绝对电平叠在成品上，不经过静止的门和压缩 ----------
if (VAR === 'C2') {
  const dB = x => Math.pow(10, x / 20), Sx = cue.sections, STR = cue.strike, STILL = Sx.止;
  const kfl = (t, ks) => { if (t <= ks[0][0]) return ks[0][1]; for (let j = 1; j < ks.length; j++) if (t < ks[j][0]) { const [a, va] = ks[j - 1], [b, vb] = ks[j]; return va + (vb - va) * ss(a, b, t); } return ks[ks.length - 1][1]; };
  // 风：低沉的一层（褐噪声）＋偶尔的呼哨（随阵风移动的窄带），两个声道各自起伏
  const ENV = [[0, 0], [4, .9], [Sx.来, .9], [Sx.来 + 3, .7], [Sx.醒, .65], [STILL - 6, 1], [STILL, .9], [STILL + 1.2, .3], [STR - 1.3, .3], [STR - .05, .85], [STR + .4, .1], [Sx.慈, .1], [Sx.慈 + 5, .45], [Sx.归, .45], [Sx.归 + 4, .55], [Sx.终, .6], [TOTAL, .8]];
  const SYNTH_NATURE = false;   // 业主听过：合成的风、冰、踩雪都不要（不够自然）；雪橇铃也是合成的，一并关掉。只留真录音的鹿鸣
  const envA = new Float32Array(Math.ceil(LEN / 256) + 1); for (let b = 0; b < envA.length; b++) envA[b] = kfl(b * 256 / SR, ENV);
  if (SYNTH_NATURE) for (let c = 0; c < 2; c++) {
    const x = new Float32Array(LEN); let b = 0; for (let i = 0; i < LEN; i++) { b = (b + .02 * noise()) / 1.02; x[i] = b * 3.5; }
    const low = biquad(biquad(x, 'lp', 650), 'hp', 110);
    const w = new Float32Array(LEN); let gust = .5, gt = .5, x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, a1 = 0, a2 = 0, al = 0;
    for (let i = 0; i < LEN; i++) {
      const t = i / SR;
      if (i % 2205 === 0) gt = .5 + .5 * Math.sin(t * .31 + c * 1.7) * Math.sin(t * .113 + 1.3 * c + Math.sin(t * .05));
      gust += (gt - gust) * .00035;
      if (i % 64 === 0) { const f = 520 + 1100 * gust * gust, w0 = 2 * Math.PI * f / SR; al = Math.sin(w0) / (2 * 2.2); const cs = Math.cos(w0), a0 = 1 + al; b0 = al / a0; a1 = -2 * cs / a0; a2 = (1 - al) / a0; }
      const xn = noise(), yn = b0 * xn - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = xn; y2 = y1; y1 = yn;
      w[i] = low[i] * (.3 + .7 * gust) + yn * Math.pow(gust, 3) * .22;
    }
    let q = 0; for (let i = 0; i < LEN; i += 4) q += w[i] ** 2; const r = Math.sqrt(q / (LEN / 4)), g = dB(-35) / r;
    const out = c ? outR : outL; for (let i = 0; i < LEN; i++) out[i] += w[i] * g * envA[i >> 8];
  }
  // （原来这里有合成的冰湖"啾"声，正弦扫频＋几声回音，听起来像电子音、还一遍遍重复，删掉了）
  // —— 远处的声音：先放进一条"远处"的轨（干声很少，大部分送进雪原混响），最后一起卷积 ——
  const farL = new Float32Array(LEN), farR = new Float32Array(LEN), sndL = new Float32Array(LEN), sndR = new Float32Array(LEN);
  const putFar = (buf, t, gain, panAt, dry = .3) => { const t0 = Math.round(t * SR);
    for (let i = 0; i < buf.length; i++) { const o = t0 + i; if (o < 0 || o >= LEN) continue; const th = (panAt(i / buf.length) + 1) * Math.PI / 4, l = Math.cos(th) * Math.SQRT2, r = Math.sin(th) * Math.SQRT2, v = buf[i] * gain;
      farL[o] += v * l * dry; farR[o] += v * r * dry; sndL[o] += v * l; sndR[o] += v * r; } };
  const lp1 = (x, f) => { const a = 1 - Math.exp(-2 * Math.PI * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } return x; };
  const peakTo = (x, db) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); const k = dB(db) / (p || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
  // 鹿叫：真实录音（BigSoundBank，CC0，梅花鹿在林子里的一声哨叫），远远的一声
  { const w = readWav(ROOT + 'sika/sika-3617.wav'), a = Math.round(9.28 * w.sr), b = Math.round(10.95 * w.sr), n = Math.round((b - a) * SR / w.sr), call = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = a + i * w.sr / SR, j = k | 0, f = k - j; const m = c => w.ch[c][j] * (1 - f) + w.ch[c][j + 1] * f; call[i] = (m(0) + (w.ch[1] ? m(1) : m(0))) / 2 * Math.min(1, i / (.03 * SR), (n - i) / (.25 * SR)); }
    lp1(call, 5200); peakTo(call, 0);
    putFar(call, 10.4, dB(-24), () => -.55);                                   // 寂：静夜里，远处林子边一声
    putFar(call, cue.sections.终 - 3.6, dB(-28), () => .5, .2);                 // 结尾：更远，回应
  }
  // 雪橇铃：一串小铃（每颗铃几个不谐和的泛音、很短的衰减），跟着马的小跑一下一下地摇；远处经过
  const sleigh = (dur, seed, shape) => { const n = Math.round(dur * SR), x = new Float32Array(n); let sd = seed; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const P = [1, 1.47, 2.09, 2.76, 3.51], A = [1, .55, .42, .26, .16];
    for (let ts = .05; ts < dur - .5; ts += 1 / 2.25 + (rr() - .5) * .05) {
      const acc = (Math.round(ts * 2.25) % 2 ? .62 : 1) * shape(ts / dur);
      for (let b = 0; b < 9; b++) { const t0 = Math.round((ts + rr() * .045) * SR), f0 = 2300 + rr() * 1900, amp = acc * (.4 + rr() * .6);
        for (let p = 0; p < 5; p++) { const f = f0 * P[p] * (1 + (rr() - .5) * .01), tau = (.05 + rr() * .12) / Math.sqrt(p + 1), w0 = 2 * Math.PI * f / SR, L = Math.min(n - t0, Math.round(tau * 6 * SR)), ph = rr() * 6.28;
          for (let i = 0; i < L; i++) x[t0 + i] += Math.sin(w0 * i + ph) * Math.exp(-i / (tau * SR)) * A[p] * amp * Math.min(1, i / 24); }
        for (let i = 0; i < 300 && t0 + i < n; i++) x[t0 + i] += noise() * .25 * amp * Math.exp(-i / 60);   // 铃里的小铁丸撞一下
      } }
    return peakTo(lp1(x, 6500), 0); };
  if (SYNTH_NATURE) putFar(sleigh(7.5, 101, u => Math.pow(Math.sin(Math.PI * u), 1.6)), .8, dB(-26), u => -.75 + 1.2 * u, .35);              // 寂：远处一架雪橇从左往右经过
  if (SYNTH_NATURE) putFar(sleigh(8, 202, u => Math.min(1, u * 4) * Math.pow(1 - u, 1.4)), cue.windowArrive + 1.2, dB(-29), u => .3 + .5 * u, .3);   // 结尾：铃声往远处去
  { const wl = convolve(sndL, FIELD[0]), wr = convolve(sndR, FIELD[1]); for (let i = 0; i < LEN; i++) { outL[i] += farL[i] + wl[i] * .55; outR[i] += farR[i] + wr[i] * .55; } }
  // 小鹿踩雪：每一步是一小把细碎的"咯吱"（一串极短的噪声颗粒），远、轻
  const crunch = (t, gain, pan) => { const n = Math.round(.16 * SR), buf = new Float32Array(n);
    for (let k = 0; k < 18; k++) { const at = Math.round(Math.pow(rnd(), 1.8) * n * .75), len = Math.round((.0008 + rnd() * .003) * SR), a = (.4 + rnd() * .6) * (1 - at / n);
      for (let i = 0; i < len && at + i < n; i++) buf[at + i] += noise() * a * Math.exp(-i / (len * .4)); }
    const y = biquad(biquad(buf, 'hp', 1400), 'lp', 6500), t0 = Math.round(t * SR), th = (pan + 1) * Math.PI / 4;
    for (let i = 0; i < n; i++) { const o = t0 + i; if (o >= LEN) break; outL[o] += y[i] * gain * Math.cos(th) * Math.SQRT2; outR[o] += y[i] * gain * Math.sin(th) * Math.SQRT2; } };
  if (SYNTH_NATURE) { const a = T(38), b = T(40) - .5; let last = 0;   // 和动画里小鹿走路的同一条曲线：走 6 个步态周期，每周期两下着地
    for (let t = a; t < b; t += .002) { const u = ss(a, b, t) * 12, k = Math.floor(u); if (k > last && k < 12) { last = k; crunch(t, dB(-24) * (.7 + .3 * rnd()), -.25 + (k % 2) * .12); } } }
  for (let i = 0; i < LEN; i++) { outL[i] = Math.tanh(outL[i] * 1.02) / Math.tanh(1.02); outR[i] = Math.tanh(outR[i] * 1.02) / Math.tanh(1.02); }
}

// ---------- 测量 ----------
const phoneL = biquad(biquad(outL, 'hp', 300), 'lp', 5000), phoneR = biquad(biquad(outR, 'hp', 300), 'lp', 5000);
const segDb = (A, B, a, b) => { let s = 0, k = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i += 8) { s += A[i] ** 2 + B[i] ** 2; k += 2; } return (10 * Math.log10(s / k + 1e-12)).toFixed(1); };
const sec = Object.entries(cue.sections);
console.log('段      整体 dB   手机频段 dB');
for (let i = 0; i < sec.length - 1; i++) console.log(sec[i][0].padEnd(4), segDb(outL, outR, sec[i][1], sec[i + 1][1]).padStart(8), segDb(phoneL, phoneR, sec[i][1], sec[i + 1][1]).padStart(10));
for (const b of cue.big) console.log(`心跳${b.k} 后 1 秒`, segDb(outL, outR, b.sound, b.sound + 1), '手机', segDb(phoneL, phoneR, b.sound, b.sound + 1));
console.log('重击后 1 秒', segDb(outL, outR, cue.strike, cue.strike + 1), '手机', segDb(phoneL, phoneR, cue.strike, cue.strike + 1));
{ let clicks = []; const win = 2048;
  for (const x of [outL, outR]) for (let s = win; s < LEN - win; s += win) { let m = 0; for (let i = s - win; i < s; i++) m += Math.abs(x[i + 1] - x[i]); m /= win; for (let i = s; i < s + win; i++) { const d = Math.abs(x[i + 1] - x[i]); if (d > .08 && d > m * 12) { clicks.push((i / SR).toFixed(2)); i += SR / 10; } } }
  console.log('疑似爆音', clicks.length, clicks.slice(0, 12).join(' ')); }
fs.mkdirSync(OUT, { recursive: true });
writeWav(path.join(OUT, `godcue-${VAR}.wav`), [outL, outR], SR);
fs.writeFileSync(path.join(OUT, `cue-${VAR}.json`), JSON.stringify(cue, null, 1));
console.log('写出', `godcue-${VAR}.wav`, (LEN / SR).toFixed(1), 's');
