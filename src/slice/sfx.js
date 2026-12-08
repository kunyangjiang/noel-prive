// 切片的声音：全部由噪声合成，不用纯音的“叮”。
// 持续的几层：风（冷、夜里起）、雪流动的沙沙声、摇起来的雪花声、灯笼的火声（靠近玻璃时）。
// 一次性的：水滴、冰的细碎噼啪、积雪落下的“噗”、雪球、枯树倒下、溅水。
import { createAudio } from '../audio.js';
import { createBgm } from './bgm.js';

export function createSfx(opts = {}) {
  // 全程响度统一（K 加权，3 秒短时响度）：只抬持续的环境层（风、雪流、雪花、火苗）+9.5 dB——原来只有约 -40～-44，
  // 比窗前开场和大树音乐低 15～25 dB。一次性的音效（开幕的幕布声、点火、拨音、倒树、溅水……）保持原来的音量
  // （业主：本来就不小的声音被一起抬得太大了）。
  const LOUD = opts.loud ?? 3;
  const base = createAudio(opts);
  let ctx = null, out = null, bedOut = null, noiseBuf = null, brownBuf = null;
  const beds = {};
  let meowBuf = null;
  let bgm = null, want = false, waiting = false, wantTier = 1;   // 关卡的背景音乐（slice/bgm.js）：各关共用这一个 sfx，所以换关时音乐接着放、不从头来
  function noise() { if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s; }
  function brown() { if (!brownBuf) { const n = ctx.sampleRate * 2; brownBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = brownBuf.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } } const s = ctx.createBufferSource(); s.buffer = brownBuf; return s; }
  function bed(name, make) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(bedOut);
    const parts = make(g); beds[name] = { g, ...parts };
  }
  function ensure() {
    if (ctx || !base.ctx) return !!ctx;
    ctx = base.ctx;
    out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
    bedOut = ctx.createGain(); bedOut.gain.value = LOUD; bedOut.connect(out);   // 持续层多抬的那一截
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
  // iOS 只认手指抬起为有效手势：每次抬起都解锁一次（各关只在按下时调 unlock，单靠它在手机上会一直挂着）
  const lift = () => base.unlock();
  addEventListener('touchend', lift, { passive: true }); addEventListener('pointerup', lift);
  return {
    base,
    unlock() { base.unlock(); ensure(); },
    /** 关卡背景音乐：on 开（已经在放就不动）、off 淡出；tier：这一关用到第几层乐器（1–4） */
    //   iOS 上 AudioContext 可能还挂着（要等手指抬起才解锁）：挂着时排的音符时钟不走，所以等它真的跑起来再开始
    music(on, fade, tier) {
      if (!ensure()) return; want = on; if (tier) wantTier = tier;
      if (!on) { if (bgm) bgm.stop(fade ?? 1.5); return; }
      const go = () => { if (!want) return; const first = !bgm; bgm = bgm || createBgm(ctx); bgm.setTier(wantTier, first ? .01 : 4); bgm.start(fade ?? 2.5); };
      if (ctx.state === 'running') { go(); return; }
      if (waiting) return; waiting = true;
      const h = () => { if (ctx.state !== 'running') return; ctx.removeEventListener('statechange', h); waiting = false; go(); };
      ctx.addEventListener('statechange', h); base.unlock();
    },
    /** 完整放一遍（第 4 层乐器，从头到尾 32 小节，落在主和弦上停）：谢幕看完节目单以后（业主 2026-12-07） */
    musicOnce(tier = 4, fade = 1.5) {
      if (!ensure()) return;
      const go = () => { const b = createBgm(ctx); b.setTier(tier, .01); b.setAhead(2.5); b.start(fade, 0, { once: true }); };
      if (ctx.state === 'running') go(); else { const h = () => { if (ctx.state !== 'running') return; ctx.removeEventListener('statechange', h); go(); }; ctx.addEventListener('statechange', h); base.unlock(); }
    },
    /** 背景音乐提前排多少秒（交给大树前调长：搭大树时主线程会停很久，音乐不能断） */
    musicAhead(sec) { bgm?.setAhead(sec); },
    /** 猫叫一声（和谢幕里的是同一段录音）：第 1 关灯把猫叫醒时（业主）；两声之间至少隔 5 秒 */
    meow() {
      if (!ensure()) return; const now = ctx.currentTime; if (now - (this._meowAt ?? -9) < 5) return; this._meowAt = now;
      (meowBuf ||= fetch(new URL('../curtain/meow.wav', import.meta.url)).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a))).then(b => {
        const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = .14; s.connect(g); g.connect(out); s.start(ctx.currentTime + .02);
      }).catch(e => console.warn('猫叫', e));
    },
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
