// 写 Merry Christmas 的声音：粉笔在黑板上写（业主选的录音，Pixabay「freesound_community」，Pixabay 许可；
// chalk-on-blackboard-68086，截 1.0–9.0 秒，单声道 32 kHz）。两支笔各放一路（从录音里不同的地方开始），笔落下就响、抬起就收。
// 写完不摇铃（业主删了）。
const load = (ctx, name) => fetch(new URL(`./${name}.wav`, import.meta.url)).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).catch(e => { console.warn(name, e); return null; });
const cache = new WeakMap();
function buffers(ctx) {
  if (!cache.has(ctx)) cache.set(ctx, { chalk: load(ctx, 'chalk') });
  return cache.get(ctx);
}

export function preloadGreetSound(ctx) { buffers(ctx); }

export function createGreetSound(ctx, { chalk = .5 } = {}) {
  const B = buffers(ctx), out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
  const pens = [[-.2, 0], [.2, 3.7]].map(([p, at]) => ({ p, at, s: null, g: null, on: false }));
  let chalkBuf = null; B.chalk.then(b => { chalkBuf = b; });
  function start(P) {
    if (P.s || !chalkBuf) return;
    P.s = ctx.createBufferSource(); P.s.buffer = chalkBuf; P.s.loop = true;
    P.g = ctx.createGain(); P.g.gain.value = 0;
    P.s.connect(P.g);
    if (ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); sp.pan.value = P.p; P.g.connect(sp); sp.connect(out); } else P.g.connect(out);
    P.s.start(ctx.currentTime, P.at);
  }
  // 每一帧由写字动画告诉：笔 k 此刻是不是贴着板在写
  function ink(k, on) {
    const P = pens[k]; if (!P) return;
    start(P); if (!P.g) return;
    if (on !== P.on) P.g.gain.setTargetAtTime(on ? chalk : 0, ctx.currentTime, on ? .01 : .03);
    P.on = on;
  }
  // 最后一笔写完：粉笔声收掉
  function done() {
    const now = ctx.currentTime;
    pens.forEach(P => { if (P.g) { P.g.gain.setTargetAtTime(0, now, .03); P.s.stop(now + .4); } });
    setTimeout(() => out.disconnect(), 1500);
  }
  return { ink, done };
}
