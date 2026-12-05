// 声音：全部用 Web Audio 现场合成，不需要任何音频文件或授权。
// 铃：每点亮一样东西响一声（D 大调五声音阶，随进度往上走）。
// 底音：三层持续的和声，随点亮的进度一层层加进来。
const SCALE = [587.33, 659.26, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0];

// 0.5 秒无声 WAV（8kHz 单声道），用作 iOS 旧系统的会话保持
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

export function createAudio() {
  let ctx = null, master, verb, layers = [], keepAlive = null;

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

  return {
    get state() { return ctx ? ctx.state + (navigator.audioSession ? '/session' : '') + (keepAlive ? (keepAlive.paused ? '/keepalive停' : '/keepalive') : '') : '未启动'; },
    /**
     * 必须在用户手势里调用。注意 iOS 只认手指"抬起"（pointerup / touchend）为有效手势，
     * 按下（pointerdown）时创建的 AudioContext 会一直挂起，所以按下和抬起都要调用。
     */
    unlock() {
      if (ctx) {
        if (ctx.state !== 'running') ctx.resume();
        if (keepAlive && keepAlive.paused) keepAlive.play().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      // iOS 静音键：Web Audio 默认归为"环境音"，静音键一开就没声音。
      // 新系统可直接声明为"播放"类；旧系统用一段循环的无声音频把会话切到播放类。
      // 两种办法在 iOS 上同时用：微信等内置浏览器里 audioSession 可能存在却不生效。
      if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) {} }
      const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (iOS) {
        keepAlive = new Audio(silentWav());
        keepAlive.loop = true;
        keepAlive.setAttribute('playsinline', '');
        keepAlive.play().catch(() => {});
      }
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3;
      master = ctx.createGain(); master.gain.value = .9;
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
        else { ctx.resume(); keepAlive && keepAlive.play().catch(() => {}); }
      });
    },

    /** 底音层级：0–3 */
    setLevel(x) {
      if (!ctx) return;
      const vols = [.10, .045, .03];
      layers.forEach((g, i) => g.gain.setTargetAtTime(Math.max(0, Math.min(1, x - i)) * vols[i], ctx.currentTime, 2.5));
    },

    /** 一声铃；step 为音阶序号 */
    bell(step, vel = 1, delay = 0) {
      if (!ctx) return;
      const f = SCALE[Math.max(0, Math.min(SCALE.length - 1, step))];
      const t = ctx.currentTime + delay;
      [[1, 1, 2.6], [2.0, .32, 1.4], [3.01, .14, .8], [4.16, .07, .45]].forEach(([m, a, d]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a * .11 * vel, t + .006);
        g.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(g); g.connect(master); g.connect(verb);
        o.start(t); o.stop(t + d + .05);
      });
    },

    /** 点火：一口气 + 一声低音 */
    ignite() {
      if (!ctx) return;
      const t = ctx.currentTime, n = ctx.sampleRate * .9;
      const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = b;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(1400, t + .5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + .85);
      src.connect(bp); bp.connect(g); g.connect(master); g.connect(verb); src.start(t);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 146.83;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(.12, t + .05); og.gain.exponentialRampToValueAtTime(.0001, t + 3);
      o.connect(og); og.connect(master); og.connect(verb); o.start(t); o.stop(t + 3.1);
    },
  };
}
