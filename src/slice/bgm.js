// 游戏关卡（纸剧场、皮影、玻璃球、彩色玻璃）的背景音乐：Jingle Bells（James Lord Pierpont，1857，公版旋律；自己的编配），现场合成。
// 钢片琴拿旋律（敲击的起音 + 不完全整齐的泛音，高的先消失），拨弦低音走 1、3 拍的根音和五度，2、4 拍很轻的钢片琴和弦；
// 第 2 关起加远处的圆号（和弦长音）和木吉他（每小节 1 拍下扫、3 拍上扫），第 3、4 关再加（见下）。
// G 大调 4/4，每分钟 120 拍，32 小节一遍（64 秒），无缝循环；约 -32 LUFS（3 秒），在关卡音效之下。
// 业主从三个版本里选了这一版（另两版：钢琴；Deck the Halls 钢琴 + 弦乐）。由 slice/sfx.js 的 music() 开关，跨关不断。
// 业主：节奏慢了没有欢乐气氛 → 96 拍改成 120 拍（试听了 112 / 120 / 128 选的）
// 业主：加乐器、丰富一点但不吵、要温暖 → 圆号长音 + 木吉他轻扫（试过：雪橇铃——重复太密听久了难受；弦乐长音；木琴——都没选）
const BPM = 120, BEAT = 60 / BPM, LEVEL = .414;   // 业主：再小一点点（.46 → .414，约 -10%）
// 业主：一关一关加乐器——第 1 关钢片琴 + 低音（像八音盒）；第 2 关加木吉他 + 圆号；第 3 关再加一种；第 4 关再加一种，最温暖、最恢宏。
// 业主试听后选定：第 3 关加大提琴（中声部）+ 单簧管（空档里接话）；第 4 关再加合唱 + 定音鼓 + 簧风琴（最温暖、最恢宏）。
// 试过没选：第 3 关长笛；第 4 关弦乐群。
const N = n => { const m = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }; const r = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (+r[3] + 1) + m[r[1]] + (r[2] ? 1 : 0); };
const CHORDS = { G: ['G2', ['G3', 'B3', 'D4']], C: ['C3', ['G3', 'C4', 'E4']], D7: ['D3', ['F#3', 'C4', 'D4']], D: ['D3', ['F#3', 'A3', 'D4']], A7: ['A2', ['G3', 'C#4', 'E4']] };
// 旋律：[音, 拍数]（主歌 + 副歌）
const MEL = [
  ['D4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['D4', 3], ['D4', .5], ['D4', .5],
  ['D4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['E4', 4],
  ['E4', 1], ['C5', 1], ['B4', 1], ['A4', 1], ['F#4', 4],
  ['D5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['B4', 4],
  ['D4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['D4', 4],
  ['D4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['E4', 3], ['E4', 1],
  ['E4', 1], ['C5', 1], ['B4', 1], ['A4', 1], ['D5', 1], ['D5', 1], ['D5', 1], ['D5', 1],
  ['E5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['G4', 2], ['D5', 2],
  ['B4', 1], ['B4', 1], ['B4', 2], ['B4', 1], ['B4', 1], ['B4', 2],
  ['B4', 1], ['D5', 1], ['G4', 1.5], ['A4', .5], ['B4', 4],
  ['C5', 1], ['C5', 1], ['C5', 1.5], ['C5', .5], ['C5', 1], ['B4', 1], ['B4', 1], ['B4', .5], ['B4', .5],
  ['B4', 1], ['A4', 1], ['A4', 1], ['B4', 1], ['A4', 2], ['D5', 2],
  ['B4', 1], ['B4', 1], ['B4', 2], ['B4', 1], ['B4', 1], ['B4', 2],
  ['B4', 1], ['D5', 1], ['G4', 1.5], ['A4', .5], ['B4', 4],
  ['C5', 1], ['C5', 1], ['C5', 1.5], ['C5', .5], ['C5', 1], ['B4', 1], ['B4', 1], ['B4', .5], ['B4', .5],
  ['D5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['G4', 4],
];
const BARS = ['G', 'G', 'G', 'C', 'C', 'D', 'D7', 'G', 'G', 'G', 'G', 'C', 'C', 'D7', 'D7', 'G',
  'G', 'G', 'G', 'G', 'C', 'G', 'A7', 'D7', 'G', 'G', 'G', 'G', 'C', 'G', 'D7', 'G'];
const LOOP = BARS.length * 4;   // 拍

export function createBgm(ctx, dest = ctx.destination) {
  const SR = ctx.sampleRate, hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const mel = ctx.createGain(); mel.gain.value = 1; mel.connect(out);
  const acc = ctx.createGain(); acc.gain.value = .55; acc.connect(out);
  const click = (() => { const n = SR * .02 | 0, b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (SR * .003)); return b; })();

  // 钢片琴：几根泛音（第 4 根稍偏），高的先消失；起音带一下小锤
  const CEL = [[1, 1, .9], [2, .28, .35], [3, .07, .18], [4.07, .035, .1]];
  function celesta(t, m, v, dest, len = 1) {
    const f = hz(m) * Math.pow(2, (Math.random() - .5) * .004);
    for (const [r, a, dec] of CEL) {
      const o = ctx.createOscillator(); o.frequency.value = f * r;
      const g = ctx.createGain(), d = dec * (.7 + .3 * len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * v, t + .004); g.gain.setTargetAtTime(0, t + .006, d / 3);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + d * 2.2 + .05);
    }
    const s = ctx.createBufferSource(); s.buffer = click; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 5); bp.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = .25 * v; s.connect(bp); bp.connect(g); g.connect(dest); s.start(t);
  }
  // 拨弦低音：三角波 + 低通扫下来，短
  function bass(t, m, v) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .7; lp.frequency.setValueAtTime(hz(m) * 6, t); lp.frequency.exponentialRampToValueAtTime(hz(m) * 1.5, t + .25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9 * v, t + .008); g.gain.setTargetAtTime(0, t + .01, .16);
    o.connect(lp); lp.connect(g); g.connect(acc); o.start(t); o.stop(t + .9);
  }

  // 每一层乐器各走一条总线：升到那一层时慢慢推上来（几秒），不是突然冒出来
  const bus = k => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; };
  const tierBus = { 2: bus(), 3: bus(), 4: bus() };
  const pads = [];   // 正在响的和弦长音（圆号、合唱、风琴）：音乐接进副歌时一起收掉、重新起
  const pad = (g, end) => { pads.push({ g, end }); if (pads.length > 80) pads.splice(0, pads.length - 80); };
  // 圆号：远处很轻地吹和弦长音——锯齿波过一道低通，低通跟着气息慢慢打开一点（铜管的"呼"），轻颤音；和弦换了才换
  const horn = ctx.createGain(); horn.gain.value = 1; horn.connect(tierBus[2]);   // 业主：拉开第 1、2 关的反差——圆号从第 1 关挪到第 2 关，和木吉他一起进来
  function horns(t, chord, beats, v) {
    const len = beats * BEAT;
    chord.forEach((n, i) => {
      const f = hz(N(n)), o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (Math.random() - .5) * 6;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.8 + Math.random() * .6; lg.gain.value = 4; lfo.connect(lg); lg.connect(o.detune);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .6; lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 2.6, t + .35); lp.frequency.setTargetAtTime(f * 2, t + .4, .6);
      const g = ctx.createGain(), s0 = t + i * .02; g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(v, s0 + .18); g.gain.setTargetAtTime(v * .75, s0 + .2, .5); g.gain.setValueAtTime(v * .75, t + len - .1); g.gain.setTargetAtTime(0, t + len - .1, .2);
      pad(g, t + len); o.connect(lp); lp.connect(g); g.connect(horn); o.start(s0); lfo.start(s0); o.stop(t + len + 1); lfo.stop(t + len + 1);
    });
  }
  // 木吉他：拨弦（Karplus-Strong：一小段噪声在延迟里来回、越来越软），每小节第 1 拍往下轻扫一次、第 3 拍往上更轻扫一次
  const gtr = ctx.createGain(); gtr.gain.value = 1; { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; gtr.connect(lp); lp.connect(tierBus[2]); }
  const ks = new Map();
  function pluckBuf(m) {
    if (ks.has(m)) return ks.get(m);
    const f = hz(m), P = Math.round(SR / f), n = SR * 1.6 | 0, b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0);
    for (let i = 0; i < P; i++) d[i] = (Math.random() * 2 - 1) * .5;
    for (let i = P; i < n; i++) d[i] = .497 * (d[i - P] + d[i - P + 1]);
    ks.set(m, b); return b;
  }
  function strum(t, root, chord, v, up) {
    const ms = [N(root) + 12, ...chord.map(N)]; if (up) ms.reverse();
    ms.forEach((m, i) => { const s = ctx.createBufferSource(); s.buffer = pluckBuf(m); const g = ctx.createGain(); g.gain.value = v * (.8 + Math.random() * .3);
      s.connect(g); g.connect(gtr); s.start(t + i * (.016 + Math.random() * .008)); });
  }

  // 第 3 关：大提琴——在低音之上拉一条慢的中声部，每两拍一个音，挑离上一个音最近的和弦音（声部走得顺），揉弦
  let celloLast = 0;
  function bowed(t, m, len, v, dest, bright = 3.2) {
    const f = hz(m), o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5 + Math.random() * .5; lg.gain.value = 7; lfo.connect(lg); lg.connect(o.detune);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .7; lp.frequency.value = Math.min(2400, f * bright);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .14); g.gain.setTargetAtTime(v * .8, t + .15, .4); g.gain.setValueAtTime(v * .8, t + len - .08); g.gain.setTargetAtTime(0, t + len - .08, .12);
    o.connect(lp); lp.connect(g); g.connect(dest); o.start(t); lfo.start(t); o.stop(t + len + .8); lfo.stop(t + len + .8);
  }
  function cello(t, tri) {
    const opts = tri.map(n => N(n) - 12); let m = opts[0];
    if (!celloLast) m = opts[1]; else { let best = 99; for (const c of opts) { const d = Math.abs(c - celloLast) + (c === celloLast ? 1.5 : 0); if (d < best) { best = d; m = c; } } }
    celloLast = m; bowed(t, m, 2 * BEAT, .12, tierBus[3], 3.6);   // 业主：不太明显 → 响一些、亮一点
  }
  // 第 3 关：单簧管——旋律拉长音的时候，在空档里吹两三个和弦音接话（柔的方波、轻颤）
  function clarinet(t, m, len, v) {
    const f = hz(m), o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.6; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.detune);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .5; lp.frequency.value = Math.min(2000, f * 2.4);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .07); g.gain.setValueAtTime(v, t + len - .06); g.gain.setTargetAtTime(0, t + len - .06, .08);
    o.connect(lp); lp.connect(g); g.connect(tierBus[3]); o.start(t); lfo.start(t); o.stop(t + len + .6); lfo.stop(t + len + .6);
  }
  const notes0 = () => { const o = []; let b = 0; for (const [n, d] of MEL) { if (n) o.push([b, N(n), d]); b += d; } return o; };
  // 第 4 关：簧风琴（小教堂里的那种脚踏风琴）——锯齿 + 方波混在一起，过一道暖的低通，和弦换了才换
  function organ(t, root, chord, beats, v) {
    const len = beats * BEAT, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = .4; lp.connect(tierBus[4]);
    [N(root) + 12, ...chord.map(N)].forEach(m => { for (const [type, det, a] of [['sawtooth', -3, .6], ['square', 4, .4]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = det;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .1); g.gain.setValueAtTime(v * a, t + len - .05); g.gain.setTargetAtTime(0, t + len - .05, .18);
      pad(g, t + len); o.connect(g); g.connect(lp); o.start(t); o.stop(t + len + 1);
    } });
  }
  const fills = []; for (const [b, , d] of notes0()) if (d >= 3) for (let k = 0; k < 3; k++) fills.push([b + d - 1.5 + k * .5, k]);
  // 第 4 关：合唱"啊"——几个人声长音（两根略走调的锯齿波，过"啊"的三个共振峰），和弦换了才换；加定音鼓
  const choirIn = ctx.createGain(); choirIn.gain.value = 1;
  [[800, 5, 1], [1150, 6, .5], [2900, 8, .12]].forEach(([f, q, a]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ctx.createGain(); g.gain.value = a * 2.2; choirIn.connect(bp); bp.connect(g); g.connect(tierBus[4]); });
  function choir(t, root, chord, beats, v) {
    const len = beats * BEAT;
    [N(root) + 12, ...chord.map(N)].forEach((m, i) => { for (const det of [-9, 8]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det + (Math.random() - .5) * 6;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.2 + Math.random() * 1.2; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.8, len * .3)); g.gain.setValueAtTime(v, t + len - .05); g.gain.setTargetAtTime(0, t + len - .05, .3);
      pad(g, t + len); o.connect(g); g.connect(choirIn); o.start(t); lfo.start(t); o.stop(t + len + 1.5); lfo.stop(t + len + 1.5);
    } });
  }
  // 合唱唱旋律（第 4 关副歌）：一个"啊"的人声跟着旋律走，滑进每个音
  function voice(t, m, len, v) {
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 9; lfo.connect(lg); lg.connect(o.detune);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .08); g.gain.setValueAtTime(v, t + len - .05); g.gain.setTargetAtTime(0, t + len - .05, .1);
      o.connect(g); g.connect(choirIn); o.start(t); lfo.start(t); o.stop(t + len + .6); lfo.stop(t + len + .6);
    }
  }
  // G 大调里往下数三度（单簧管和旋律的和声）
  const SCALE = [0, 2, 4, 5, 7, 9, 11];   // G A B C D E F#（相对 G）
  const third = m => { const r = ((m - 7) % 12 + 12) % 12; let i = SCALE.indexOf(r); if (i < 0) return m - 3; const j = i - 2, oct = j < 0 ? -12 : 0; return m - r + SCALE[(j + 7) % 7] + oct; };
  // 定音鼓：软槌，一个往下滑一点的低音 + 一点闷的鼓皮噪声；每 4 小节第一拍一下，副歌最后再滚一下
  function timp(t, m, v) {
    const f = hz(m), o = ctx.createOscillator(); o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + .08);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setTargetAtTime(0, t + .01, .45);
    o.connect(g); g.connect(tierBus[4]); o.start(t); o.stop(t + 2.2);
    const s = ctx.createBufferSource(); s.buffer = click; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const gn = ctx.createGain(); gn.gain.value = v * .8;
    s.connect(lp); lp.connect(gn); gn.connect(tierBus[4]); s.start(t);
  }
  // ---- 第 4 关再加的（业主 2026-12-07：第 4 关还不够豪华大气）----
  // 大厅：第 4 层整层（和第 4 关时的钢片琴旋律）送进一个长混响，像在大教堂里
  const hall = (() => { const n = SR * 3.4 | 0, b = ctx.createBuffer(2, n, SR);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const tt = i / SR; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .35 * tt / 3.4); d[i] = lp * Math.pow(1 - tt / 3.4, 2.2) * (tt < .02 ? tt / .02 : 1); } }
    const cv = ctx.createConvolver(); cv.buffer = b; const g = ctx.createGain(); g.gain.value = .55; cv.connect(g); g.connect(out); return cv; })();
  const send4 = ctx.createGain(); send4.gain.value = .5; tierBus[4].connect(send4); send4.connect(hall);
  const melSend = ctx.createGain(); melSend.gain.value = 0; mel.connect(melSend); melSend.connect(hall);   // 跟着第 4 层一起推上来（见 applyTier）
  // 铜管：两根锯齿 + 低八度，低通随起音一下打开（"嘡"的一声），副歌里吹旋律，主歌换和弦时来一下重音
  const brass = ctx.createGain(); brass.gain.value = 1; brass.connect(tierBus[4]);
  function trumpet(t, m, len, v, accent = 1) {
    const f = hz(m);
    for (const [r, det, a] of [[1, -5, .55], [1, 6, .55], [.5, 0, .35]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * r; o.detune.value = det;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(6, t + Math.min(.6, len)); lfo.connect(lg); lg.connect(o.detune);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * (4 + 2 * accent), t + .05); lp.frequency.setTargetAtTime(f * 3.2, t + .08, .25);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a * (1 + .3 * accent), t + .035); g.gain.setTargetAtTime(v * a, t + .05, .15); g.gain.setValueAtTime(v * a, t + len - .05); g.gain.setTargetAtTime(0, t + len - .05, .09);
      o.connect(lp); lp.connect(g); g.connect(brass); o.start(t); lfo.start(t); o.stop(t + len + .7); lfo.stop(t + len + .7);
    }
  }
  // 管钟：每一句开头敲一下（不谐和的几根泛音，长长地散开）
  function tubular(t, m, v) {
    const f = hz(m);
    for (const [r, a, dec] of [[1, 1, 3.2], [2.76, .5, 1.8], [5.4, .28, .9], [8.93, .12, .5], [.5, .25, 2.4]]) {
      const o = ctx.createOscillator(); o.frequency.value = f * r * (1 + (Math.random() - .5) * .002);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .003); g.gain.setTargetAtTime(0, t + .004, dec / 3);
      o.connect(g); g.connect(tierBus[4]); o.start(t); o.stop(t + dec * 2.4);
    }
  }
  // 低八度：正弦的低音垫在拨弦低音下面，整个乐队有了分量
  function subBass(t, m, len, v) {
    const o = ctx.createOscillator(); o.frequency.value = hz(m - 12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.setTargetAtTime(v * .6, t + .05, .3); g.gain.setTargetAtTime(0, t + len - .05, .1);
    o.connect(g); g.connect(tierBus[4]); o.start(t); o.stop(t + len + .6);
  }
  let tierAll = 1, tierNow = 1, tierBeat = -1;   // tierAll：这一关要的层数；tierNow：还没到落点时正在放的层数   // tierBeat：升到这一层时放到第几拍（绝对拍数）
  function applyTier(sec, at = ctx.currentTime) { for (const k of [2, 3, 4]) { const on = tierAll >= k ? 1 : 0; tierBus[k].gain.cancelScheduledValues(at); tierBus[k].gain.setTargetAtTime(on, at, sec / 3); }
    melSend.gain.cancelScheduledValues(at); melSend.gain.setTargetAtTime(tierAll >= 4 ? .35 : 0, at, sec / 3); }
  // 业主：进新的一关时，新乐器自己找落点——等这一句唱完（每 4 小节一句），新乐器先来一个小引子，然后音乐接进副歌开头，
  //   新乐器和副歌一起进来。已经在副歌中间就不跳，只在下一句开头加入（免得副歌唱一半又从头来）。
  let shift = 0, pend = null;   // shift：乐谱位置 = 绝对拍数 + shift；pend：等着进来的那一层 { n, at（绝对拍）, shift, fill }
  // 引子（落点前两拍）：第 2 关木吉他扫一串弦；第 3 关大提琴往上走四个音；第 4 关定音鼓滚一下、越滚越响
  function leadIn(n, t, root, tri) {
    if (n === 2) [0, .5, 1, 1.25, 1.5, 1.75].forEach((b, i) => strum(t + b * BEAT, root, tri, .07 + i * .012, i % 2 === 1));
    if (n === 3) ['D3', 'E3', 'F#3', 'A3'].forEach((m, i) => bowed(t + i * .5 * BEAT, N(m), .5 * BEAT - .02, .06 + i * .01, tierBus[3], 3.4));
    if (n === 4) for (let i = 0; i < 12; i++) timp(t + i * BEAT / 6, N('D3'), .05 + i * .012);
  }
  applyTier(.01);

  const notes = []; { let b = 0; for (const [n, d] of MEL) { if (n) notes.push([b, N(n), d]); b += d; } }
  let playing = false, t0 = 0, done = 0, timer = null, level = LEVEL, endBeat = 0;   // endBeat：只放一遍时，放到这一拍收尾   // done：已经排到第几拍（绝对拍数）
  // 业主：换关的时候音乐会卡一下——搭下一关时主线程会停一阵（手机上 0.3–1.4 秒），原来只提前排 0.35 秒，
  // 一停就断，回来时漏掉的音一下全冒出来。现在提前排 2.5 秒（声音线程照着排好的放，主线程停多久都不断）；
  // 万一停得比这还久，已经过了点的音就跳过，不挤在一起补放。
  let AHEAD = 2.5;   // 过最后一关、交给大树时调长（大树搭场景会让主线程停得更久）
  function schedule() {
    const until = (ctx.currentTime + AHEAD - t0) / BEAT, late = ctx.currentTime - .03;
    while (done < until) {   // 每次排半拍
      if (endBeat && done >= endBeat) { finale(t0 + done * BEAT); break; }
      if (pend && done >= pend.at) { shift = pend.shift; tierBeat = pend.at; pend = null; const ta = t0 + done * BEAT; for (const q of pads) if (q.end > ta) { q.g.gain.cancelScheduledValues(ta); q.g.gain.setTargetAtTime(0, ta, .15); } pads.length = 0; }
      const lb = (done + shift) % LOOP, at = t0 + done * BEAT, bar = Math.floor(lb / 4), inBar = lb % 4, step = .5;
      if (at < late) { done += step; continue; }
      if (pend && !pend.filled && done >= pend.at - 2) {   // 落点前两拍：这一层的总线推上来，引子开始
        pend.filled = true; const [r0, t3] = CHORDS[BARS[bar]];
        for (let k = 2; k <= pend.n; k++) { tierBus[k].gain.cancelScheduledValues(at); tierBus[k].gain.setTargetAtTime(1, at, .12); }
        if (pend.n >= 4) { melSend.gain.cancelScheduledValues(at); melSend.gain.setTargetAtTime(.35, at, .12); }
        leadIn(pend.n, at, r0, t3);
      }
      const tier = pend ? tierNow : tierAll;
      for (const [b, m, d] of notes) if (b >= lb && b < lb + step) celesta(at + (b - lb) * BEAT + (Math.random() - .5) * .008, m, .16 * (inBar === 0 ? 1.1 : 1) * (.9 + Math.random() * .15), mel, Math.min(2, d));
      const [root, tri] = CHORDS[BARS[bar]];
      if (inBar === 0) bass(at, N(root), .22);
      if (inBar === 2) bass(at, N(root) + 7, .18);
      if (inBar === 1 || inBar === 3) tri.forEach((n, i) => celesta(at + i * .006, N(n), .05, acc, .5));
      if (tier >= 2 && (inBar === 0 || inBar === 2)) strum(at, root, tri, inBar === 0 ? .1 : .06, inBar === 2);
      // 业主：第 3、4 关加的乐器不明显（木吉他就清楚、抓耳）——给它们自己的戏：
      //   主歌：大提琴拉中声部、单簧管在空档里接话（都更响）；副歌：大提琴低八度跟着唱旋律，单簧管在下面三度和着
      //   第 4 关：合唱和风琴更响，副歌里合唱也唱旋律；定音鼓每两小节一下
      // 业主：过关太快的人可能等不到副歌，听不到新乐器唱旋律——进新的一关后的 16 小节（约 32 秒）里，不管放到哪儿，
      //   新乐器都按副歌那样唱（大提琴唱旋律、单簧管和三度；第 4 关合唱唱旋律），之后再回到主歌淡、副歌浓
      const chorus = bar >= 16 || (tierBeat >= 0 && done >= tierBeat && done < tierBeat + 64);
      if (tier >= 3) {
        if (!chorus) { if (inBar === 0 || inBar === 2) cello(at, tri); }
        else for (const [b, m, d] of notes) if (b >= lb && b < lb + step) { const nt = at + (b - lb) * BEAT, nl = Math.max(.25, d * BEAT - .03);
          bowed(nt, m - 12, nl, .075, tierBus[3], 3.4); if (d >= 1) clarinet(nt, third(m), nl, .04); }
        if (!chorus) for (const [fb, k] of fills) if (fb >= lb && fb < lb + step) { const c = CHORDS[BARS[Math.floor(fb / 4)]][1]; clarinet(at + (fb - lb) * BEAT, N(c[k]) + 12, .45 * BEAT, .055); }
      }
      if (tier >= 4) {
        // 业主：还不够豪华大气 → 定音鼓每小节都敲（每句开头最重）；铜管副歌吹旋律、主歌换和弦时一下重音；每句开头管钟；低八度垫底（镲试过，业主：像喷气，删了）
        if (inBar === 0) timp(at, N(root) + (N(root) < 43 ? 12 : 0), bar % 4 === 0 ? .3 : bar % 2 === 0 ? .2 : .13);
        if (inBar === 2 && bar % 4 === 3) timp(at + BEAT, N(root) + (N(root) < 43 ? 12 : 0), .1);
        if (inBar === 0) subBass(at, N(root), 2 * BEAT, .16);
        if (inBar === 2) subBass(at, N(root), 2 * BEAT, .1);
        if (inBar === 0 && bar % 4 === 0) tubular(at, N(root) + 24 + (N(root) < 43 ? 12 : 0), .045);
        if (chorus) { for (const [b, m, d] of notes) if (b >= lb && b < lb + step) trumpet(at + (b - lb) * BEAT, m, Math.max(.22, d * BEAT - .04), .022, b % 4 === 0 ? 1 : 0); }
        else if (inBar === 0 && (bar === 0 || BARS[bar - 1] !== BARS[bar])) tri.forEach((n, i) => trumpet(at + i * .012, N(n), 1.5 * BEAT, .014, 1));
        if (bar === 31 && inBar >= 2) timp(at, N('D3'), .12);
        if (chorus) for (const [b, m, d] of notes) if (b >= lb && b < lb + step) voice(at + (b - lb) * BEAT, m, Math.max(.25, d * BEAT - .03), .012);
      }
      if (inBar === 0 && (bar === 0 || BARS[bar - 1] !== BARS[bar] || done === tierBeat)) { let k = 1; while (bar + k < BARS.length && BARS[bar + k] === BARS[bar]) k++; if (tier >= 2) horns(at, tri, k * 4, .03); if (tier >= 4) { choir(at, root, tri, k * 4, .036); choir(at, tri[2], [tri[1], tri[2]].map(n => n.replace(/\d$/, d => +d + 1)), k * 4, .018); organ(at, root, tri, k * 4, .03); } }   // 第二个 choir：高一个八度的女声
      done += step;
    }
  }
  // 只放一遍时的结尾：最后一拍落在 G 大和弦上——定音鼓、管钟、钢片琴、合唱和风琴一起，余音在大厅里散完，然后整条停掉
  function finale(at) {
    endBeat = 0; clearInterval(timer); timer = null;
    const [root, tri] = CHORDS.G, R = N(root);
    timp(at, R + 12, .32); tubular(at, R + 36, .05); bass(at, R, .24); subBass(at, R, 3 * BEAT, .16);
    tri.forEach((n, i) => celesta(at + i * .01, N(n) + 12, .1, mel, 2));
    choir(at, root, tri, 6, .036); organ(at, root, tri, 6, .03); tri.forEach((n, i) => trumpet(at + i * .012, N(n), 2.6, .014, 1));
    out.gain.setTargetAtTime(0, at + 4, 1.2);
    setTimeout(() => { playing = false; }, Math.max(0, (at + 9 - ctx.currentTime) * 1000));
  }
  return {
    start(fadeIn = 2, fromBeat = 0, { once = false } = {}) {
      if (playing) return;
      playing = true; t0 = ctx.currentTime + .1 - fromBeat * BEAT; done = fromBeat;
      if (once) { endBeat = fromBeat + LOOP; tierBeat = -1e9; }   // 只放一遍：主歌淡、副歌浓（不按"刚进新的一关"那样全程唱旋律）
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(level, ctx.currentTime, fadeIn / 3);
      schedule(); timer = setInterval(schedule, 100);
    },
    stop(fadeOut = 1.5) {
      if (!playing) return;
      playing = false; out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, fadeOut / 3);
      const tm = timer; setTimeout(() => clearInterval(tm), fadeOut * 1000 + 600);
    },
    /** 这一关用到第几层乐器（1 纸剧场 … 4 彩色玻璃）；升层时新乐器几秒里慢慢推上来 */
    setTier(n, sec = 4) {
      n = Math.max(1, Math.min(4, n | 0)); if (n === tierAll) return;
      const up = n > tierAll; tierNow = pend ? tierNow : tierAll; tierAll = n;
      if (!playing || !up) { pend = null; tierNow = n; applyTier(.01 + (up ? 0 : sec)); tierBeat = done; return; }   // 还没开始放（单独打开一关）或往回退：直接换
      let nb = Math.ceil((done + 2) / 16) * 16;                 // 下一句的开头（至少留出两拍给引子；已经排好的不动）
      const pos = (nb + shift) % LOOP, inChorus = pos > 64 && pos < LOOP;
      pend = { n, at: nb, shift: inChorus || pos === 64 ? shift : shift + ((64 - pos) % LOOP + LOOP) % LOOP, filled: false };
    },
    get tier() { return tierAll; },
    get state() { return { done, shift, tierAll, tierNow, tierBeat, pend: pend && { ...pend } }; },   // 查问题用：乐谱位置 = (done + shift) % 128
    setAhead(sec) { AHEAD = Math.max(.5, sec); if (playing) schedule(); },
    setLevel(v, sec = 1) { level = v; if (playing) out.gain.setTargetAtTime(v, ctx.currentTime, sec / 3); },
    get playing() { return playing; },
    get beat() { return playing ? (ctx.currentTime - t0) / BEAT : done; },
    pump: schedule,   // 手动排一次（离线测响度用）
  };
}
