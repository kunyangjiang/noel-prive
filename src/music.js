// 《平安夜》（Gruber 1818，公有领域）的现场合成编曲：不用任何音频文件。
// D 大调（和窗前结尾的底音同调），6/8，24 小节。
//   1–4   钢片琴独奏                       （镜头从钟罩里升出去）
//   5–8   加入弦乐长音                     （五股光从远处飘来）
//   9–20  玩家往上推，推一点走一小节；停下来，弦乐就停在这个和弦上等（不会断，也不会失败）
//         9 起加低音，13 起闪光变密，17 起加人声与远处的鼓滚，越来越满
//   21–24 高潮：人声、弦乐旋律、渐慢，最后一个和弦延长
// 声音的原则：没有电子味的"叮"，起音都软，带一点不齐和颤动，混在一个深的厅堂混响里。
const EIGHTH = .43;                      // 一个八分音符（附点四分 ≈ 46 拍/分）
const BAR = 6;                           // 6/8
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// 旋律：[音高(MIDI), 八分音符数]
const A4 = 69, B4 = 71, Cs5 = 73, D5 = 74, E5 = 76, Fs5 = 78, G5 = 79, Fs4 = 66, G4 = 67, E4 = 64, D4 = 62;
const VERSE_A = [[A4, 3], [B4, 1], [A4, 2], [Fs4, 6]];
const ROUND = [[B4, 4], [B4, 2], [D5, 3], [Cs5, 1], [B4, 2], [A4, 3], [B4, 1], [A4, 2], [Fs4, 6]];
const MELODY = [
  ...VERSE_A, ...VERSE_A,
  [E5, 4], [E5, 2], [Cs5, 6], [D5, 4], [D5, 2], [A4, 6],
  ...ROUND, ...ROUND,
  [E5, 4], [E5, 2], [G5, 3], [E5, 1], [Cs5, 2], [D5, 6], [Fs5, 6],
  [D5, 3], [A4, 1], [Fs4, 2], [A4, 3], [G4, 1], [E4, 2], [D4, 12],
];
// 每小节的和弦（根音 + 和弦音的音级，D=2）
const CH = { D: [2, 6, 9], A7: [9, 1, 4, 7], G: [7, 11, 2] };
const CHORDS = ['D', 'D', 'D', 'D', 'A7', 'A7', 'D', 'D', 'G', 'G', 'D', 'D', 'G', 'G', 'D', 'D', 'A7', 'A7', 'D', 'D', 'D', 'A7', 'D', 'D'];
const BARS = 24;
// 最后一行渐慢
const STRETCH = b => b < 20 ? 1 : [1.06, 1.13, 1.22, 1.38][b - 20];

// 旋律按小节切好：每小节一串 [音高, 小节内起点(八分), 时值(八分)]
const BAR_NOTES = (() => {
  const out = Array.from({ length: BARS }, () => []); let pos = 0;
  for (const [m, d] of MELODY) {
    let left = d, p = pos;
    const b = Math.floor(p / BAR); out[b].push([m, p - b * BAR, d]);   // 跨小节的长音挂在起始小节
    pos += d; left = 0;
  }
  return out;
})();

export function createScore(ctx, { gate = () => true } = {}) {
  const out = ctx.createGain(); out.gain.value = .0001;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 2.5; comp.attack.value = .02; comp.release.value = .4;
  out.connect(comp); comp.connect(ctx.destination);
  // 深的厅堂：4.6 秒的立体声尾巴，先过一道低通，尾巴是暗的
  const verb = ctx.createConvolver();
  { const n = ctx.sampleRate * 4.6 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (.5 - .38 * t); d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1); } }
    verb.buffer = b; }
  const verbIn = ctx.createBiquadFilter(); verbIn.type = 'lowpass'; verbIn.frequency.value = 4200;
  const wet = ctx.createGain(); wet.gain.value = .62;
  verbIn.connect(verb); verb.connect(wet); wet.connect(out);
  const dry = ctx.createGain(); dry.gain.value = .8; dry.connect(out);
  const bus = (send = .5) => { const g = ctx.createGain(); const s = ctx.createGain(); s.gain.value = send; g.connect(dry); g.connect(s); s.connect(verbIn); return g; };

  const noiseBuf = (() => { const n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const brownBuf = (() => { const n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.2; } return b; })();
  const loopSrc = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 2); return s; };

  // ---------- 钢片琴：敲击的金属片，泛音不完全整数倍、高的先消失；小锤子一点点噪声 ----------
  const celBus = bus(.55); celBus.gain.value = .5;
  const PART = [[1, 1, 3.2], [2.003, .32, 1.4], [3.01, .1, .7], [4.16, .07, .4], [6.3, .035, .22]];
  function celesta(t, m, vel = 1, pan = 0) {
    const f = mtof(m) * Math.pow(2, (Math.random() - .5) * .004);
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(celBus);
    for (const [r, a, dec] of PART) {
      const o = ctx.createOscillator(); o.frequency.value = f * r;
      const g = ctx.createGain(); const pk = .16 * a * vel * (f * r > 4000 ? .4 : 1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + .006); g.gain.setTargetAtTime(0, t + .01, dec / 4.5);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + dec * 1.3 + .1);
    }
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 2;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(.025 * vel, t); ng.gain.exponentialRampToValueAtTime(.0001, t + .03);
    n.connect(bp); bp.connect(ng); ng.connect(p); n.start(t, Math.random()); n.stop(t + .05);
  }

  // ---------- 弦乐长音：四个声部，每个三根略微走音的锯齿波，慢起音、带揉弦；和弦换的时候就近滑过去 ----------
  const padBus = bus(.7); padBus.gain.value = 0;
  const padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 900; padLp.Q.value = .5; padLp.connect(padBus);
  const vib = ctx.createOscillator(); vib.frequency.value = 5.1; const vibG = ctx.createGain(); vibG.gain.value = 4; vib.connect(vibG); vib.start();
  function voiceBank(n, mk) { return Array.from({ length: n }, (_, i) => mk(i)); }
  const pad = voiceBank(4, i => {
    const g = ctx.createGain(); g.gain.value = .045; g.connect(padLp);
    const os = [-7, 0, 7.5].map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c + (Math.random() - .5) * 3; vibG.connect(o.detune); o.connect(g); o.start(); return o; });
    return { os, m: [50, 57, 62, 66][i] };
  });
  // 琴弓的气声
  { const s = loopSrc(noiseBuf), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = .7; const g = ctx.createGain(); g.gain.value = .012; s.connect(bp); bp.connect(g); g.connect(padLp); }
  // 低音
  const bassBus = bus(.35); bassBus.gain.value = 0;
  const bass = (() => { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(bassBus);
    const a = ctx.createOscillator(); a.type = 'triangle'; const b = ctx.createOscillator(); b.type = 'sine';
    const ga = ctx.createGain(); ga.gain.value = .16; const gb = ctx.createGain(); gb.gain.value = .22;
    a.connect(ga); b.connect(gb); ga.connect(lp); gb.connect(lp); a.start(); b.start(); return { a, b, m: 38 }; })();
  // 人声"啊"：锯齿波过两道共振峰
  const choirBus = bus(.85); choirBus.gain.value = 0;
  const choirF = [[800, 6, 1], [1150, 8, .7], [2900, 10, .18]].map(([f, q, a]) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ctx.createGain(); g.gain.value = a; bp.connect(g); g.connect(choirBus); return bp; });
  const choir = voiceBank(3, i => {
    const g = ctx.createGain(); g.gain.value = .11; choirF.forEach(f => g.connect(f));
    const os = [-9, 6].map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c; vibG.connect(o.detune); o.connect(g); o.start(); return o; });
    return { os, m: [62, 66, 69][i] };
  });
  // 弦乐旋律（高潮时和钢片琴一起唱）：单声部、连奏、轻轻滑音
  const leadBus = bus(.7); leadBus.gain.value = 0;
  const lead = (() => { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.connect(leadBus);
    const env = ctx.createGain(); env.gain.value = 0; env.connect(lp);
    const os = [-6, 5].map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c; vibG.connect(o.detune); o.connect(env); o.start(); return o; });
    return { os, env }; })();
  // 远处的鼓滚 / 风一样的上扬：棕噪声过低通
  const swell = (() => { const s = loopSrc(brownBuf), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120; const g = ctx.createGain(); g.gain.value = 0; s.connect(lp); lp.connect(g); g.connect(bus(.6)); return { lp, g }; })();
  // 推的时候的气流：带通噪声，跟着手指的速度
  const rush = (() => { const s = loopSrc(noiseBuf), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .8; const g = ctx.createGain(); g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(bus(.8)); return { bp, g }; })();

  const ramp = (p, v, t, tc) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); };
  // 就近排和弦：每个声部挑离自己最近的和弦音（不重复）
  function voiceLead(voices, chord, lo, hi) {
    const pcs = CH[chord]; const used = new Set();
    for (const v of voices) {
      let best = v.m, bd = 99;
      for (let m = lo; m <= hi; m++) { const pc = ((m % 12) + 12) % 12; if (!pcs.includes(pc) || used.has(m)) continue; const d = Math.abs(m - v.m); if (d < bd) { bd = d; best = m; } }
      used.add(best); v.m = best;
    }
  }
  function setChord(t, chord, glide = .18) {
    voiceLead(pad, chord, 50, 74); pad.forEach(v => v.os.forEach(o => o.frequency.setTargetAtTime(mtof(v.m), t, glide)));
    voiceLead(choir, chord, 60, 79); choir.forEach(v => v.os.forEach(o => o.frequency.setTargetAtTime(mtof(v.m), t, glide * 1.4)));
    const pc = CH[chord][0], root = 36 + pc - (pc > 7 ? 12 : 0);   // C2 + 音级：D2 / G2 / A1
    bass.a.frequency.setTargetAtTime(mtof(root), t, .08); bass.b.frequency.setTargetAtTime(mtof(root - 12), t, .08);
  }
  // 每段加进来的乐器（目标音量），按小节
  function mixFor(b, energy) {
    return {
      pad: b < 4 ? 0 : b < 8 ? .55 : b < 16 ? .75 : b < 20 ? .9 : 1,
      bass: b < 8 ? 0 : b < 20 ? .7 : 1,
      choir: b < 16 ? 0 : b < 20 ? .35 + .3 * (b - 16) / 4 : 1,
      lead: b < 20 ? 0 : .55,
      cut: b < 8 ? 800 : b < 16 ? 1100 + 300 * energy : 1500 + 1100 * (b >= 20 ? 1 : energy),
    };
  }

  // ---------- 调度：一小节一小节排；第 9–20 小节要等玩家推（gate） ----------
  const S = { started: false, bar: 0, nextT: 0, starts: [], durs: [], waiting: false, done: false, energy: 0, endT: 0 };
  const barDur = b => EIGHTH * BAR * STRETCH(b);
  function scheduleBar(b, t) {
    S.starts[b] = t; S.durs[b] = barDur(b);
    const e = EIGHTH * STRETCH(b), mix = mixFor(b, S.energy);
    setChord(t, CHORDS[b]);
    ramp(padBus.gain, mix.pad * .5, t, b === 4 ? 1.6 : .8);
    ramp(bassBus.gain, mix.bass * .5, t, 1.2);
    ramp(choirBus.gain, mix.choir * .32, t, b === 20 ? .25 : 1.5);
    ramp(padLp.frequency, mix.cut, t, 1);
    for (const [m, at, d] of BAR_NOTES[b]) {
      const tt = t + at * e + (Math.random() - .5) * .018;
      const vel = (b < 4 ? .75 : b >= 20 ? 1 : .85) * (at === 0 ? 1 : .86) * (.92 + Math.random() * .1);
      celesta(tt, m, vel, (Math.random() - .5) * .3);
      if (b >= 20) celesta(tt + .004, m - 12, vel * .45, -.2);   // 高潮：低八度一起
      if (mix.lead > 0) {        // 弦乐旋律，连奏
        lead.os.forEach(o => o.frequency.setTargetAtTime(mtof(m - 12), tt, .035));
        lead.env.gain.setTargetAtTime(.075 * mix.lead, tt, .09);
        lead.env.gain.setTargetAtTime(.05 * mix.lead, tt + d * e * .7, .3);
      }
    }
    if (b >= 16 && b < 20) { ramp(swell.g.gain, .05 + .05 * (b - 16), t, 1.2); ramp(swell.lp.frequency, 140 + 90 * (b - 16), t, 1.5); }
    if (b === 20) {            // 树长成：鼓滚收住，一记低沉的"咚"，人声一下子满起来
      ramp(swell.g.gain, 0, t, .15); thump(t);
      ramp(leadBus.gain, .55, t, .3);
    }
    if (b === BARS - 1) {      // 最后一个和弦延长，然后慢慢散进混响
      const hold = t + S.durs[b] + 3.2; S.endT = hold + 4;
      [padBus, choirBus, bassBus, leadBus].forEach(g => g.gain.setTargetAtTime(0, hold, 1.4));
    }
  }
  function thump(t) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(36, t + 1.4);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4);
    o.connect(g); g.connect(bus(.6)); o.start(t); o.stop(t + 2.5);
    const n = ctx.createBufferSource(); n.buffer = brownBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(.4, t); ng.gain.exponentialRampToValueAtTime(.0001, t + 1.8);
    n.connect(lp); lp.connect(ng); ng.connect(bus(.9)); n.start(t, Math.random()); n.stop(t + 2);
  }
  // 闪光：五声音阶上很高、很轻的几粒
  const SPARK = [86, 88, 90, 93, 95, 98, 100, 102];
  let sparkT = 0;

  return {
    get ctx() { return ctx; },
    start(at = ctx.currentTime + .05) {
      S.started = true; S.bar = 0; S.nextT = at;
      out.gain.setValueAtTime(.0001, ctx.currentTime); out.gain.exponentialRampToValueAtTime(.85, at + .3);
      setChord(ctx.currentTime, 'D', .01);
    },
    // 每帧调用：往前排小节；还没到的门挡住就等
    update(dt) {
      if (!S.started || S.done) return;
      const now = ctx.currentTime;
      while (S.bar < BARS && now + .3 > S.nextT) {
        if (!gate(S.bar)) { S.waiting = true; break; }
        if (S.waiting) { S.nextT = Math.max(S.nextT, now + .06); S.waiting = false; }
        scheduleBar(S.bar, S.nextT); S.nextT += S.durs[S.bar]; S.bar++;
      }
      if (S.bar >= BARS && S.endT && now > S.endT) S.done = true;
      // 闪光的密度跟着进度
      const pos = this.pos;
      const dens = pos < 4 ? 0 : pos < 8 ? .25 : pos < 20 ? .35 + .9 * S.energy + .04 * (pos - 8) : pos < 24 ? 1.2 : 0;
      sparkT -= dt * dens;
      if (sparkT < 0) { sparkT = .35 + Math.random() * .9; celesta(now + .02, SPARK[Math.random() * SPARK.length | 0], .18 + Math.random() * .12, (Math.random() - .5) * 1.4); }
    },
    // 玩家推的力度（0–1）：气流声、滤波都跟着
    set energy(v) {
      S.energy = v; const now = ctx.currentTime;
      rush.g.gain.setTargetAtTime(.05 * v, now, .12); rush.bp.frequency.setTargetAtTime(500 + 1400 * v, now, .2);
    },
    // 现在唱到第几小节（带小数）；被门挡住时停在小节线上
    get pos() {
      const now = ctx.currentTime; let b = S.bar - 1;
      while (b >= 0 && S.starts[b] > now) b--;
      if (b < 0) return 0;
      return b + Math.min(1, (now - S.starts[b]) / S.durs[b]);
    },
    get waiting() { return S.waiting; },
    get done() { return S.done; },
    get bar() { return S.bar; },
    // 尾声：一粒光往上飞走时的最后一声
    spark() {
      const t = ctx.currentTime + .02;
      celesta(t, 86, .5, 0); celesta(t + .003, 98, .22, .3);
      choirBus.gain.cancelScheduledValues(t); choirBus.gain.setTargetAtTime(.12, t, .3); choirBus.gain.setTargetAtTime(0, t + 1.2, 1.2);
    },
    fadeOut(sec = 2) { out.gain.setTargetAtTime(.0001, ctx.currentTime, sec / 4); },
    BARS,
  };
}
