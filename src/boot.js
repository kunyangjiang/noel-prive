// 入口：默认是整条旅程（窗前开场 → 第 1–5 关 → 窗前结尾）；?classic 是原来完整的窗前版；?scene=ice 直接进冰原（调试用）
const q = new URLSearchParams(location.search);
// 仅开发：?stall=1 停顿探针。记下每一帧里编了几个着色器、等了多久、传了多少贴图和模型数据；超过 40 毫秒的帧存进 window.__stalls。
//   再加 &cold=1：给每个着色器加一行随机注释，浏览器的着色器缓存就认不出来，等于第一次打开（模拟没玩过的朋友的手机）
if (import.meta.env.DEV && q.get('stall') === '1') {
  const NL = String.fromCharCode(10), salt = q.get('cold') === '1' ? NL + '// cold ' + Math.random() + NL : '', P = WebGL2RenderingContext.prototype;
  let f = { cmp: 0, link: 0, wait: 0, tex: 0, texMs: 0, texPx: 0, buf: 0, bufMs: 0 };
  const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, a); }; };
  wrap('shaderSource', function (o, a) { let s = a[1]; if (salt) { const i = s.indexOf(NL); s = s.startsWith('#version') ? s.slice(0, i) + salt + s.slice(i + 1) : salt + s; } return o.call(this, a[0], s); });
  wrap('compileShader', function (o, a) { f.cmp++; return o.apply(this, a); });
  wrap('linkProgram', function (o, a) { f.link++; return o.apply(this, a); });
  for (const n of ['getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog']) wrap(n, function (o, a) { const t = performance.now(), r = o.apply(this, a); f.wait += performance.now() - t; return r; });
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texStorage2D', 'compressedTexImage2D']) wrap(n, function (o, a) { const t = performance.now(), r = o.apply(this, a); f.texMs += performance.now() - t; f.tex++; const im = a.find(x => x && typeof x === 'object' && 'width' in x); f.texPx += im ? im.width * im.height : (typeof a[3] === 'number' && typeof a[4] === 'number' ? a[3] * a[4] : 0); return r; });
  for (const n of ['bufferData', 'bufferSubData']) wrap(n, function (o, a) { const t = performance.now(), r = o.apply(this, a); f.bufMs += performance.now() - t; f.buf += a[1]?.byteLength || 0; return r; });
  const at = () => { try { const j = JSON.parse(localStorage.getItem('noel-journey')); return j ? j.at + (j.sub ? '/' + j.sub : '') : '窗前'; } catch { return '?'; } };
  window.__stalls = []; let last = performance.now();
  const tick = now => { const gap = now - last; last = now;
    if (gap > 40) window.__stalls.push({ t: Math.round(now), gap: Math.round(gap), at: at(), cover: (() => { let m = 0; for (const e of document.body.children) { const st = e.style; if (e.tagName === 'DIV' && st.position === 'fixed' && st.pointerEvents === 'none' && +st.zIndex >= 5) m = Math.max(m, +(getComputedStyle(e).opacity)); } return Math.round(m * 100); })(), ld: (() => { const l = document.getElementById('loader'); return l ? Math.round(+getComputedStyle(l).opacity * 100) : -1; })(), cmp: f.cmp, link: f.link, wait: Math.round(f.wait), tex: f.tex, texMs: Math.round(f.texMs), texMpx: +(f.texPx / 1e6).toFixed(1), bufMB: +(f.buf / 1e6).toFixed(1), bufMs: Math.round(f.bufMs) });
    f = { cmp: 0, link: 0, wait: 0, tex: 0, texMs: 0, texPx: 0, buf: 0, bufMs: 0 }; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
// ?perf=1：整条旅程每秒的刷新次数和最慢一帧，按"到了哪一关"分组，每 10 秒发回开发电脑（局域网 5199 端口；发不出去就算了）。
// 大树自己按 30 帧画时这里仍数到 60 次刷新：大树那段以它自己的记录为准
if (import.meta.env.DEV && q.get('perf') === '1') {
  const at = () => { try { const j = JSON.parse(localStorage.getItem('noel-journey')); return j ? j.at + (j.sub ? '/' + j.sub : '') : '窗前'; } catch { return '?'; } };   // 到了哪一关、哪一段
  let n = 0, worst = 0, slow = 0, last = performance.now(), s0 = last, rows = [];   // slow：这一秒里超过 34 毫秒的帧（看得出来的顿）
  const send = () => { if (rows.length) fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'journey', ua: navigator.userAgent.slice(0, 40), rows }), keepalive: true }).catch(() => {}); rows = []; };
  const tick = now => {
    const dt = now - last; last = now; n++; worst = Math.max(worst, dt); if (dt > 34) slow++;
    if (now - s0 >= 1000) { rows.push([at(), Math.round(n * 1000 / (now - s0)), Math.round(worst), (window.__auds || []).map(a => a.state).join(' | '), slow]); n = 0; worst = 0; slow = 0; s0 = now; if (rows.length >= 10) send(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick); addEventListener('pagehide', send);
  // 诊断（业主用夸克测：撕票以后开场的灯点不动）：报错和前 12 次触碰时手指下面是什么，发回开发电脑。上线前删
  const post = o => fetch(`http://${location.hostname}:5199/`, { method: 'POST', body: JSON.stringify({ kind: 'diag', ua: navigator.userAgent.slice(0, 120), t: Math.round(performance.now()), ...o }), keepalive: true }).catch(() => {});
  window.__noelErr = (where, e) => post({ err: where, msg: String(e && (e.stack || e.message) || e).slice(0, 400) });
  addEventListener('error', e => post({ err: 'error', msg: String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno }));
  addEventListener('unhandledrejection', e => post({ err: 'rejection', msg: String(e.reason && (e.reason.stack || e.reason.message) || e.reason).slice(0, 400) }));
  let taps = 0;
  const desc = el => el ? (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').join('.') : '')) : '-';
  for (const type of ['pointerdown', 'touchstart', 'click']) addEventListener(type, e => {
    if (taps >= 36) return; taps++;
    const pt = e.touches ? e.touches[0] : e, x = pt?.clientX ?? 0, y = pt?.clientY ?? 0;
    const ld = document.getElementById('loader'), cs = ld && getComputedStyle(ld);
    post({ tap: type, x: Math.round(x), y: Math.round(y), target: desc(e.target), stack: document.elementsFromPoint(x, y).slice(0, 4).map(desc),
      loader: ld && `${ld.className}|${cs.display}|${(+cs.opacity).toFixed(2)}|${cs.pointerEvents}`, auds: (window.__auds || []).map(a => a.state).join(' | '),
      win: window.__win ? { on: window.__win.lantern.on, x: Math.round(window.__win.lantern.x), y: Math.round(window.__win.lantern.y), phase: window.__win.phase } : null,
      vv: `${innerWidth}x${innerHeight}` });
  }, { capture: true, passive: true });
}
import { hideLoader, showLoader, hideOnCanvas, dropLoader } from './loader.js';
import { keepAwake } from './wakelock.js';
keepAwake();   // 玩的时候不息屏（看动画时很久不碰屏幕也不会黑）
// 加载中的小鹿只在整条旅程里用；单独打开某一关/某个画面（调试入口）时直接收起
const ENTRY = ['cross', 'glass', 'theatre', 'puppet', 'slice', 'gb', 'scene', 'epilogue', 'classic', 'letter'];
if (ENTRY.some(k => q.has(k))) dropLoader();
if (import.meta.env.DEV && q.has('letter')) {   // 只在本机开发时：直接停在结尾合上的窗前，跳过谢幕，看最后的附加内容（上线的版本里没有这个入口）
  window.__noelJourney = true;   // 告诉窗前场景这是在旅程里：否则它加载时还会自己再跑一份原型，两份一起画
  import('./proto/tree/godanim.js').then(m => m.runGrandTree({ journey: true, curtain: true, finalOnly: true }));
} else if (q.has('cross')) {
  import('./slice/cross.js').then(m => m.startCross());
} else if (q.has('glass')) {
  import('./slice/glass.js').then(m => m.startGlass());
} else if (q.has('theatre')) {
  import('./slice/theatre.js').then(m => m.startTheatre());
} else if (q.has('puppet')) {
  import('./slice/puppet.js').then(m => m.startPuppet());
} else if (q.has('slice')) {
  import('./slice/main.js').then(m => m.startSlice());
} else if (q.has('gb')) {
  import('./greybox/main.js').then(m => m.startGreybox());
} else if (q.get('scene') === 'greet') {
  document.getElementById('stage').style.display = 'none';
  document.body.style.background = '#05080b';
  import('./art/greeting.js').then(m => m.showGreeting());
} else if (q.get('scene') === 'ice') {
  Promise.all([import('./scenes/ice.js'), import('./audio.js')]).then(([{ createIce }, { createAudio }]) => {
    document.getElementById('stage').style.display = 'none';
    const audio = createAudio();
    const ice = createIce(document.body, audio, { intro: q.has('intro'), onDone: from => import('./art/greeting.js').then(m => m.showGreeting(document.body, { from })) });
    if (q.has('debug')) {
      const dbg = document.getElementById('dbg'); dbg.hidden = false;
      setInterval(() => { dbg.textContent = `${ice.fps.toFixed(0)} fps · 光带 ${(ice.progress * 100).toFixed(0)}%`; }, 500);
      window.__ice = ice;
    }
    if (q.has('auto')) { const id = setInterval(() => { ice.advance(.006); if (ice.progress >= 1) clearInterval(id); }, 50); }
  });
} else if (q.has('epilogue')) {             // 直接从结尾开始（光从第 5 关回到窗前）
  window.__noelFlow = 'journey';
  import('./main.js').then(() => setTimeout(() => window.__noelWindow.epilogue(), 400));
} else if (q.has('classic')) {
  import('./main.js');                     // 原来上线的版本：窗前 → 冰原 → 祝福
} else {
  // 整条旅程：窗前开场 → 第 1–5 关 → 回到窗前结尾。刷新时接着上次到的那一关（那一段）的开头
  window.__noelJourney = true;
  import('./progress.js').then(({ load }) => {
    // ?jump=epi（只在本机测试地址）：直接从某一关的开头开始（手机上改不了本地存档，测速用）
    if (import.meta.env.DEV && q.get('jump')) try { localStorage.setItem('noel-journey', JSON.stringify({ at: q.get('jump'), sub: +q.get('sub') || 0 })); } catch { /* 无妨 */ }
    const p = load();
    import('./nav.js').then(m => m.mountNav());
    if (!p) {   // 从头开始：附加层可以在开场前先放一道门（没有就直接进）；窗前搭好以后由 main.js 收起小鹿
      // 业主：顺序是 耳机提示 → 撕票 → 小鹿 → 开场。可能有入场票时先把小鹿藏起来（手机上解开附加层比耳机提示慢，小鹿会在票之前冒出来一下）；确认没有票再放它出来
      const unpre = () => document.getElementById('loader')?.classList.remove('pre');
      import('./extras.js').then(m => { if (m.mayHaveExtras()) document.getElementById('loader')?.classList.add('pre'); return m.loadExtras('gate', {}); }).then(x => { if (!x?.run) { unpre(); return; } /* 先让开头的耳机提示放完（3.6 秒），再开门；门盖在最上面，早开就把提示挡住了。门前不再闪一下小鹿 */ return new Promise(r => setTimeout(r, Math.max(0, 3600 - performance.now()))).then(() => { dropLoader(); unpre(); return x.run(); }).then(() => showLoader()); }).catch(() => { unpre(); }).finally(() => { window.__noelFlow = 'journey'; import('./main.js'); });
      return;
    }
    hideOnCanvas();
    if (p.at === 'L1') import('./slice/theatre.js').then(m => m.startTheatre());
    else if (p.at === 'L2') import('./slice/puppet.js').then(m => m.startPuppet({ stage: p.sub }));
    else if (p.at === 'L3' || p.at === 'L4') import('./slice/main.js').then(m => m.startSlice({ seg: p.at === 'L3' ? 0 : Math.max(1, p.sub) }));
    else if (p.at === 'L5') import('./slice/cross.js').then(m => m.startCross());
    else import('./proto/tree/godanim.js').then(m => m.runGrandTree({ journey: true, curtain: p.sub === 9 }));   // 结尾：大树的 3D 窗前序幕
  });
}
