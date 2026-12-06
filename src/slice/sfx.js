// 切片的声音：全部由噪声合成，不用纯音的“叮”。
// 持续的几层：风（冷、夜里起）、雪流动的沙沙声、摇起来的雪花声、灯笼的火声（靠近玻璃时）。
// 一次性的：水滴、冰的细碎噼啪、积雪落下的“噗”、雪球、枯树倒下、溅水。
import { createAudio } from '../audio.js';

export function createSfx() {
  const base = createAudio();
  let ctx = null, out = null, noiseBuf = null, brownBuf = null;
  const beds = {};
  function noise() { if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s; }
  function brown() { if (!brownBuf) { const n = ctx.sampleRate * 2; brownBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = brownBuf.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } } const s = ctx.createBufferSource(); s.buffer = brownBuf; return s; }
  function bed(name, make) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
    const parts = make(g); beds[name] = { g, ...parts };
  }
  function ensure() {
    if (ctx || !base.ctx) return !!ctx;
    ctx = base.ctx;
    out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
    // 风：低通噪声，截止频率被一个很慢的随机量推来推去
    bed('wind', g => {
      const s = noise(); s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = .6;
      const m = noise(); m.loop = true; const ml = ctx.createBiquadFilter(); ml.type = 'lowpass'; ml.frequency.value = .4; const mg = ctx.createGain(); mg.gain.value = 9000;
      m.connect(ml); ml.connect(mg); mg.connect(bp.frequency);
      s.connect(bp); bp.connect(g); s.start(0, Math.random()); m.start(0, Math.random());
      return { bp };
    });
    // 雪流动：高一点的带通噪声，带细碎的颗粒
    bed('flow', g => { const s = noise(); s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .8; s.connect(bp); bp.connect(g); s.start(0, Math.random()); return { bp }; });
    // 摇起来的雪花：很柔的高频沙声
    bed('flurry', g => { const s = noise(); s.loop = true; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; s.connect(hp); hp.connect(lp); lp.connect(g); s.start(0, Math.random()); return {}; });
    // 灯笼的火：很轻的嘶声 + 低低的暖
    bed('flame', g => { const s = noise(); s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = .5; const b = brown(); b.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; const bg = ctx.createGain(); bg.gain.value = 3; s.connect(bp); bp.connect(g); b.connect(lp); lp.connect(bg); bg.connect(g); s.start(0, Math.random()); b.start(0, Math.random()); return {}; });
    return true;
  }
  const set = (name, v, tc = .3) => { if (!ensure()) return; const b = beds[name]; if (b) b.g.gain.setTargetAtTime(v, ctx.currentTime, tc); };
  function burst({ f = 1500, q = 1, peak = .05, dur = .2, type = 'bandpass', at = 0, sweep = null }) {
    if (!ensure()) return;
    const t = ctx.currentTime + at, s = noise();
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(.01, dur * .2)); g.gain.exponentialRampToValueAtTime(.00003, t + dur);
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + .05);
  }
  function thud(peak = .2, dur = .4, at = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + at, s = brown(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 200;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .015); g.gain.setTargetAtTime(0, t + .015, dur / 4);
    s.connect(lp); lp.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + .2);
  }
  return {
    base,
    unlock() { base.unlock(); ensure(); },
    /** 每帧：wind 0..1，flow 0..1，flurry 0..1，flame 0..1 */
    beds({ wind = 0, flow = 0, flurry = 0, flame = 0 }) {
      if (!ensure()) return;
      set('wind', wind * .05, .8); set('flow', flow * .05, .12); set('flurry', Math.min(1, flurry) * .03, .2); set('flame', flame * .02, .4);
    },
    /** 水滴：一下很短的、往上滑的带通噪声（像水珠落进水里），不是正弦 */
    drip() { burst({ f: 900 + Math.random() * 700, q: 9, peak: .05, dur: .09, sweep: 2600 + Math.random() * 800 }); },
    /** 冰：几粒很细的噼啪 */
    crackle(n = 4) { for (let i = 0; i < n; i++) burst({ f: 2500 + Math.random() * 3000, q: 3, peak: .025 + Math.random() * .02, dur: .015 + Math.random() * .02, at: i * (.03 + Math.random() * .09) }); },
    /** 积雪从枝上落下：一团闷的“噗” + 沙 */
    flump() { thud(.12, .35); burst({ f: 1200, q: .6, peak: .05, dur: .5, sweep: 400 }); },
    step(v = 1) { base.step(v); },
    hop() { burst({ f: 700, q: .7, peak: .05 * 1, dur: .2 }); },
    splash() { burst({ f: 600, q: .8, peak: .08, dur: .6, sweep: 2400 }); thud(.08, .3); },
    treeFall() { burst({ f: 300, q: .5, peak: .06, dur: .5, sweep: 1500 }); thud(.25, .8, .45); burst({ f: 1500, q: .6, peak: .05, dur: .5, at: .45, sweep: 500 }); },
    bump() { thud(.1, .2); },
    smoke() { burst({ f: 500, q: .5, peak: .03, dur: .8, sweep: 250 }); },
    refill() { burst({ f: 5000, q: .5, peak: .03, dur: 2.2, sweep: 2000 }); },
    wetHiss() { burst({ f: 3500, q: .7, peak: .015, dur: .6 }); },
    freezeDone() { this.crackle(7); },
    swell() { base.swell(); },
    wick(v) { base.wick(v); },
    ignite() { base.ignite(); },
    pluck(s, v, d) { base.pluck(s, v, d); },
    silk() { base.silk(); },
    wings(v = 1) { base.wings(v); },
    ruffle() { base.ruffle(); },
    purr(on) { base.purr(on); },
    setLevel(x) { base.setLevel(x); },
  };
}
