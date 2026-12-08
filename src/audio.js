// 声音：全部用 Web Audio 现场合成，不需要任何音频文件或授权。
// 铃：每点亮一样东西响一声（D 大调五声音阶，随进度往上走）。
// 底音：三层持续的和声，随点亮的进度一层层加进来。
// 拨音只用 D 大三和弦内的音（D F# A），中音区，不刺耳
const FELT = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];

// 0.5 秒无声 WAV（8kHz 单声道），用作 iOS 旧系统的会话保持
// 放一个媒体元素、出错不管。夸克等浏览器接管了网页里的媒体播放，它们的 play() 不返回 Promise——
// 直接 .play().catch(...) 会抛错，声音整个起不来（业主用夸克测：开场的灯点不动、点了也没声音）
export function playQuiet(el) { try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch { /* 无妨 */ } }

function silentWav() {
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/** opts.session / opts.keepAlive：设为 false 可关掉对应的静音键处理（诊断用） */
export function createAudio(opts = {}) {
  let ctx = null, master, verb, layers = [], keepAlive = null, noise = null;
  const history = [];
  // 一段 2 秒的白噪声，所有"气声"共用，从随机位置开始播
  function noiseSrc() {
    if (!noise) {
      const n = ctx.sampleRate * 2;
      noise = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(); s.buffer = noise;
    return s;
  }
  // 褐噪声（白噪声积分）：低沉、厚，用来做"闷的一下"，比正弦自然得多
  let brown = null;
  function brownSrc() {
    if (!brown) {
      const n = ctx.sampleRate * 2;
      brown = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }
    const s = ctx.createBufferSource(); s.buffer = brown;
    return s;
  }
  // 一口气：带通噪声，中心频率先往上冲（火苗立起），再落回来
  function puff(t, { f0, f1, f2, peak, attack, dur, wet }) {
    const src = noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = .7;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + attack + .08);
    bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, dur / 4);
    const w = ctx.createGain(); w.gain.value = wet;
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(master); g.connect(w); w.connect(verb);
    src.start(t, Math.random()); src.stop(t + dur + .3);
  }
  // 闷的一下：褐噪声低通，与手机马达那一下对齐
  function thump(t, peak, dur) {
    const src = brownSrc();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = .5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + .012);
    g.gain.setTargetAtTime(0, t + .012, dur / 4);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(t, Math.random()); src.stop(t + dur + .2);
  }
  // 噼啪：几粒极短的噪声。间隔随机、越往后越稀、越轻，像火苗刚立起时的几下，然后就安静
  function crackles(t, n, span, vel) {
    let tc = t;
    for (let i = 0; i < n; i++) {
      const fade = 1 - i / n;                                   // 后面的更轻
      tc += (.012 + Math.random() * .05) * (1 + i * .9);        // 间隔越来越大，不等距
      if (tc > t + span) break;
      const c = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 3800; bp.Q.value = 1.2 + Math.random() * 2;
      const cg = ctx.createGain();
      const peak = (.012 + Math.random() * .028) * vel * (.35 + .65 * fade);
      const len = .004 + Math.random() * .01;
      cg.gain.setValueAtTime(0, tc);
      cg.gain.linearRampToValueAtTime(peak, tc + .0008);
      cg.gain.exponentialRampToValueAtTime(.00005, tc + len);
      c.connect(bp); bp.connect(cg); cg.connect(master);
      c.start(tc, Math.random() * 1.5); c.stop(tc + len + .01);
    }
  }
  // 燃烧声：很轻的嘶声。起伏是随机的（低通后的噪声），不是规则的抖动；
  // 起伏深度跟着音量一起退，先淡到听不见再停，不会突然断掉
  function hiss(t, level, dur) {
    const src = noiseSrc(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = .5;
    const flutter = ctx.createGain(); flutter.gain.value = 1;          // 随机起伏
    const mod = noiseSrc(); mod.loop = true;
    const mlp = ctx.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 9;
    const mg = ctx.createGain(); mg.gain.value = 25;                    // 低通后噪声很小（约 ±0.012），放大到约 ±0.3
    mod.connect(mlp); mlp.connect(mg); mg.connect(flutter.gain);
    const env = ctx.createGain();                                       // 包络：起伏也被它一起压下去
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + .12);
    env.gain.exponentialRampToValueAtTime(level * .3, t + dur * .45);
    env.gain.exponentialRampToValueAtTime(.00002, t + dur);
    src.connect(bp); bp.connect(flutter); flutter.connect(env); env.connect(master);
    src.start(t, Math.random()); mod.start(t, Math.random());
    src.stop(t + dur + .05); mod.stop(t + dur + .05);
  }

  function impulse(sec) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    return b;
  }

  function drone(freqs, type, cutoff) {
    const g = ctx.createGain(); g.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = .4;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = .07 + Math.random() * .05; lg.gain.value = cutoff * .35;
    lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    freqs.forEach((fr, i) => {
      [-1, 1].forEach(dt => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = dt * (4 + i);
        o.connect(f); o.start();
      });
    });
    f.connect(g); g.connect(master); g.connect(verb);
    return g;
  }

  // 翅膀：几下很短的带通噪声，扑得越来越轻
  function flutter(t, n, vel) {
    let tc = t;
    for (let i = 0; i < n; i++) {
      tc += .03 + Math.random() * .025;
      const c = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 900 + Math.random() * 900; bp.Q.value = .9;
      const g = ctx.createGain();
      const peak = .05 * vel * (1 - i / (n + 1));
      g.gain.setValueAtTime(0, tc);
      g.gain.linearRampToValueAtTime(peak, tc + .006);
      g.gain.exponentialRampToValueAtTime(.00005, tc + .05);
      c.connect(bp); bp.connect(g); g.connect(master);
      c.start(tc, Math.random() * 1.5); c.stop(tc + .07);
    }
  }
  // 呼噜：褐噪声低通，被一个约 24Hz 的颤动调制，再随呼吸一进一出；起止都慢慢淡
  let purrNode = null;
  function purrStart() {
    if (purrNode) { purrNode.env.gain.cancelScheduledValues(ctx.currentTime); purrNode.env.gain.setTargetAtTime(1, ctx.currentTime, .4); return; }
    const t = ctx.currentTime;
    const src = brownSrc(); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = .7;
    const rattle = ctx.createGain(); rattle.gain.value = .5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23 + Math.random() * 3;
    const lg = ctx.createGain(); lg.gain.value = .5;
    lfo.connect(lg); lg.connect(rattle.gain);
    const breath = ctx.createGain(); breath.gain.value = .55;          // 吸气轻、呼气重
    const bl = ctx.createOscillator(); bl.frequency.value = .42;
    const bg = ctx.createGain(); bg.gain.value = .45;
    bl.connect(bg); bg.connect(breath.gain);
    const env = ctx.createGain(); env.gain.value = 0;
    env.gain.setTargetAtTime(1, t, .5);
    const out = ctx.createGain(); out.gain.value = .22;
    src.connect(lp); lp.connect(rattle); rattle.connect(breath); breath.connect(env); env.connect(out); out.connect(master);
    src.start(t, Math.random()); lfo.start(t); bl.start(t);
    purrNode = { env, stop: tt => { src.stop(tt); lfo.stop(tt); bl.stop(tt); } };
  }
  function purrStop() {
    if (!purrNode) return;
    const t = ctx.currentTime, p = purrNode;
    p.env.gain.cancelScheduledValues(t);
    p.env.gain.setTargetAtTime(0, t, .35);
    p.stop(t + 2.2);
    purrNode = null;
  }

  const api = {
    /** 小鸟起飞 */
    wings(vel = 1) { if (!ctx) return; flutter(ctx.currentTime, 4 + (Math.random() * 3 | 0), vel); },
    /** 小鸟醒来：一下很轻的抖羽 */
    ruffle() { if (!ctx) return; flutter(ctx.currentTime, 2, .45); },
    purr(on) { if (!ctx) return; on ? purrStart() : purrStop(); },
    /** 踩雪：一小团低通噪声，压下去的那一下再带几粒细碎 */
    step(vel = 1) {
      if (!ctx) return;
      const t = ctx.currentTime + Math.random() * .02;
      const src = noiseSrc();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + Math.random() * 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(.05 * vel, t + .03);
      g.gain.exponentialRampToValueAtTime(.0001, t + .16 + Math.random() * .05);
      src.connect(lp); lp.connect(g); g.connect(master);
      src.start(t, Math.random()); src.stop(t + .25);
      crackles(t + .02, 3, .1, .35 * vel);
    },
    get state() {
      if (!ctx) return '未启动';
      const s = navigator.audioSession ? `/session=${navigator.audioSession.type}` : '/无session';
      const k = keepAlive ? (keepAlive.paused ? '/保活停' : '/保活') : '';
      return ctx.state + s + k + (history.length ? ` [${history.join('>')}]` : '');
    },
    get ctx() { return ctx; },
    /**
     * 必须在用户手势里调用。注意 iOS 只认手指"抬起"（pointerup / touchend）为有效手势，
     * 按下（pointerdown）时创建的 AudioContext 会一直挂起，所以按下和抬起都要调用。
     */
    unlock() {
      if (ctx) {
        if (ctx.state !== 'running') ctx.resume();
        if (keepAlive && keepAlive.paused) playQuiet(keepAlive);
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      // iOS 静音键：Web Audio 默认归为"环境音"，静音键一开就没声音。
      // 新系统可直接声明为"播放"类；旧系统用一段循环的无声音频把会话切到播放类。
      // 两种办法在 iOS 上同时用：微信等内置浏览器里 audioSession 可能存在却不生效。
      if (opts.session !== false && navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) {} }
      const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (iOS && opts.keepAlive !== false && !opts.ctx) {
        keepAlive = new Audio(silentWav());
        keepAlive.loop = true;
        keepAlive.setAttribute('playsinline', '');
        playQuiet(keepAlive);
      }
      ctx = opts.ctx || new AC();   // opts.ctx：沿用一个已经能出声的 AudioContext（谢幕接在圣诞树后面时，不用等下一次触碰）
      history.push(ctx.state);
      ctx.onstatechange = () => { history.push(ctx.state); if (history.length > 6) history.shift(); };
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3;
      master = ctx.createGain(); master.gain.value = .9 * (opts.level ?? 1);   // opts.level：整体响度（全程响度统一用，见 slice/sfx.js）
      master.connect(comp); comp.connect(ctx.destination);
      verb = ctx.createConvolver(); verb.buffer = impulse(3.2);
      const wet = ctx.createGain(); wet.gain.value = .42;
      verb.connect(wet); wet.connect(comp);
      layers = [
        drone([73.42, 110.0], 'triangle', 420),        // D2 + A2
        drone([146.83, 220.0, 293.66], 'sine', 900),   // D3 A3 D4
        drone([369.99, 440.0, 587.33], 'sine', 1600),  // F#4 A4 D5
      ];
      // 回到页面时恢复
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { ctx.suspend(); keepAlive && keepAlive.pause(); }
        else { ctx.resume(); keepAlive && playQuiet(keepAlive); }
      });
    },

    /** 底音层级：0–3 */
    setLevel(x) {
      if (!ctx) return;
      const vols = [.10, .045, .03].map(v => v * (opts.drone ?? 1));   // opts.drone：底音的响度（旅程里压低，见 main.js）
      layers.forEach((g, i) => g.gain.setTargetAtTime(Math.max(0, Math.min(1, x - i)) * vols[i], ctx.currentTime, 2.5));
    },

    /**
     * 烛芯被点着：不是"叮"，是火的声音。
     * 一口短促的气（火苗咬住烛芯）+ 几粒极细的噼啪 + 一下几乎只能感觉到的低频（和震动同步）。
     */
    wick(vel = 1, delay = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      puff(t, { f0: 600, f1: 2000, f2: 1100, peak: .07 * vel, attack: .02, dur: .45, wet: .5 });
      thump(t, .16 * vel, .3);
      crackles(t + .02, 2 + Math.floor(Math.random() * 3), .2, vel);
      hiss(t + .04, .0035 * vel, .6);
    },

    /**
     * 柔和的拨音：像隔着毛毡敲的钢琴弦。只用和弦内的音，滤掉高泛音，音量放低，
     * 用在草编星这类小东西上，跟底音融在一起而不是跳出来。
     */
    pluck(step, vel = 1, delay = 0) {
      if (!ctx) return;
      const f = FELT[Math.max(0, Math.min(FELT.length - 1, step))];
      const t = ctx.currentTime + delay;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .3;
      lp.frequency.setValueAtTime(f * 3.2, t); lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + .6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(.05 * vel, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + 1.8);
      [['triangle', 1, 0], ['sine', 2, 3], ['sine', 1, -4]].forEach(([type, m, det]) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * m; o.detune.value = det;
        o.connect(lp); o.start(t); o.stop(t + 1.9);
      });
      lp.connect(g); g.connect(master); g.connect(verb);
    },

    /** 丝带滑开：一道柔软的、往下走的气声 */
    silk() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const src = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(5200, t); bp.frequency.exponentialRampToValueAtTime(1300, t + .7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(.05, t + .12);
      g.gain.exponentialRampToValueAtTime(.00002, t + .9);
      const w = ctx.createGain(); w.gain.value = .5;
      src.connect(bp); bp.connect(g); g.connect(master); g.connect(w); w.connect(verb);
      src.start(t, Math.random()); src.stop(t + .95);
    },

    /** 门打开：很低的一下，像木头翼板离开框 */
    open() {
      if (!ctx) return;
      const t = ctx.currentTime;
      thump(t, .22, 1.2);
      puff(t + .05, { f0: 200, f1: 600, f2: 180, peak: .03, attack: .4, dur: 2.2, wet: .9 });
    },

    /** 和声慢慢涌起再退下（花环在蝴蝶结下汇合时） */
    swell() {
      if (!ctx) return;
      const t = ctx.currentTime;
      [293.66, 369.99, 440.0, 587.33, 739.99].forEach((f, i) => {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(.022, t + .9 + i * .12);
        g.gain.exponentialRampToValueAtTime(.0001, t + 5.5);
        [-5, 5].forEach(det => {
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det;
          o.connect(lp); o.start(t); o.stop(t + 5.6);
        });
        lp.connect(g); g.connect(master); g.connect(verb);
      });
    },

    /**
     * 灯笼点火：只用噪声，不用任何纯音。
     * 灯芯"噗"地吸进一口气 → 闷闷的一下 → 火苗立起时的噼啪 → 稳定后很轻的燃烧声慢慢退去。
     */
    ignite() {
      if (!ctx) return;
      const t = ctx.currentTime;
      puff(t, { f0: 320, f1: 2600, f2: 800, peak: .13, attack: .05, dur: 1.1, wet: .6 });
      thump(t + .02, .3, .55);
      crackles(t + .05, 4 + Math.floor(Math.random() * 3), .38, 1);
      hiss(t + .1, .006, 1.3);
    },
  };
  (window.__auds ||= []).push(api);   // ?perf=1 测速时一起报各个 AudioContext 的状态
  return api;
}
