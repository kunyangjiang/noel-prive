// 谢幕的声音：一个人的掌声（两下噪声叠在一起，有手心的闷和指尖的脆）、玻璃掉落的一下、
// 乐池里的八音盒（We Wish You a Merry Christmas，传统曲），都是现场合成。
export function createEncoreSound(ctx) {
  const out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
  // 小剧场的混响：1.6 秒，暗一点
  const verb = ctx.createConvolver();
  { const n = ctx.sampleRate * 1.6 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (.45 - .3 * t); d[i] = lp * Math.pow(1 - t, 2.2); } }
    verb.buffer = b; }
  const wet = ctx.createGain(); wet.gain.value = .5; verb.connect(wet); wet.connect(out);
  const send = g => { g.connect(out); const s = ctx.createGain(); s.gain.value = .6; g.connect(s); s.connect(verb); };
  const noise = (() => { const n = ctx.sampleRate, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; })();

  function burst(t, f, q, peak, dur, type = 'bandpass') {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); send(g); s.start(t, Math.random() * .8); s.stop(t + dur + .02);
  }
  // 乐池：八音盒的梳齿（泛音不是整数倍，高的先消失），很轻
  const boxBus = ctx.createGain(); boxBus.gain.value = 0; send(boxBus);
  const PART = [[1, 1, 1.6], [2.98, .22, .5], [5.6, .08, .2], [8.9, .03, .1]];
  function tine(t, m, v = 1) {
    const f = 440 * Math.pow(2, (m - 69) / 12) * Math.pow(2, (Math.random() - .5) * .003);
    for (const [r, a, dec] of PART) {
      const o = ctx.createOscillator(); o.frequency.value = f * r;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12 * a * v, t + .004); g.gain.setTargetAtTime(0, t + .006, dec / 4);
      o.connect(g); g.connect(boxBus); o.start(t); o.stop(t + dec * 1.4 + .05);
    }
    const s = ctx.createBufferSource(); s.buffer = noise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 4; bp.Q.value = 3;
    const g = ctx.createGain(); g.gain.setValueAtTime(.012 * v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .02); s.connect(bp); bp.connect(g); g.connect(boxBus); s.start(t, Math.random()); s.stop(t + .03);
  }
  // We Wish You a Merry Christmas（G 大调 3/4，高八度，八音盒的音区）
  const D = 74, E = 76, Fs = 78, G = 79, A = 81, B = 83, C = 84;
  const TUNE = [[D, 1], [G, 1], [G, .5], [A, .5], [G, .5], [Fs, .5], [E, 1], [E, 1], [E, 1], [A, 1], [A, .5], [B, .5], [A, .5], [G, .5], [Fs, 1], [D, 1], [D, 1],
    [B, 1], [B, .5], [C, .5], [B, .5], [A, .5], [G, 1], [E, 1], [D, .5], [D, .5], [E, 1], [A, 1], [Fs, 1], [G, 3]];
  const BASS = { 0: 55, 1: 55, 4: 52, 7: 57, 10: 50, 13: 59, 16: 55, 19: 57, 22: 50, 23: 55 };   // 每拍的低音（按累计拍）
  let playing = false, next = 0, idx = 0, beat = .42, beatN = 0, rit = 1;
  function schedule() {
    if (!playing) return;
    while (next < ctx.currentTime + .25) {
      const [m, d] = TUNE[idx];
      tine(next, m, .9 + Math.random() * .15);
      const bn = Math.round(beatN); if (BASS[bn] && Math.abs(beatN - bn) < .01) tine(next, BASS[bn] - 12, .55);
      next += d * beat * rit; beatN += d; idx++;
      if (idx >= TUNE.length) { idx = 0; beatN = 0; next += beat; }
    }
  }
  return {
    clap(v = 1) {
      const t = ctx.currentTime + .005;
      burst(t, 900 + Math.random() * 400, 1.1, .35 * v, .07);
      burst(t + .002, 2400 + Math.random() * 900, .9, .22 * v, .045);
      burst(t, 180, .7, .25 * v, .05, 'lowpass');
    },
    ting() { const t = ctx.currentTime; burst(t, 4300, 38, .5, .5); burst(t, 6100, 30, .25, .35); burst(t + .16, 4300, 38, .18, .3); },
    puff() { const t = ctx.currentTime; burst(t, 700, .6, .12, .25); },
    startBox(at = 0) { playing = true; next = ctx.currentTime + at; idx = 0; beatN = 0; rit = 1; boxBus.gain.setTargetAtTime(.9, ctx.currentTime + at, .4); },
    stopBox(sec = 2.5) { rit = 1.35; boxBus.gain.setTargetAtTime(0, ctx.currentTime, sec / 3); setTimeout(() => { playing = false; }, sec * 1000 + 400); },
    update() { schedule(); },
  };
}
