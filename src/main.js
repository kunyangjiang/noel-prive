// 光照原型：第一乐章（点灯、带光显影）+ 蜡烛传光的最小验证。
import { W, H } from './art/palette.js';
import { build, CANDLES, LANTERN_HOME } from './art/scene.js';
import { createCompositor } from './gl/compositor.js';
import { createLantern, createCandleFlames } from './art/overlay.js';

const q = new URLSearchParams(location.search);
const DEBUG = q.has('debug');
const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const over = document.getElementById('over');
const dbg = document.getElementById('dbg');
if (DEBUG) dbg.hidden = false;

const comp = createCompositor(canvas);
if (!comp) { document.body.textContent = 'WebGL 不可用'; throw new Error('no webgl'); }

/* ---------- 尺寸与栅格化 ---------- */
// 构图固定在 390×844 的设计坐标里；屏幕更宽或更高时，画框向外延展填满屏幕。
// 延展有上限（宽 1.5 倍、高 1.3 倍），超出才留黑边（如电脑横屏）。
const view = { x: 0, y: 0, w: W, h: H };
function computeView(vw, vh) {
  const a = vw / vh;
  let w = W, h = H;
  if (a > W / H) w = Math.min(W * 1.5, H * a);
  else h = Math.min(H * 1.3, W / a);
  return { x: -(w - W) / 2, y: -(h - H) / 2, w, h };
}
let rasterKey = '';
async function rasterize(kind, pw, ph) {
  const blob = new Blob([build(kind, pw, ph, view)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}
let layoutToken = 0;
async function layout() {
  const vw = innerWidth, vh = innerHeight;
  Object.assign(view, computeView(vw, vh));
  over.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  const s = Math.min(vw / view.w, vh / view.h);
  const cw = Math.round(view.w * s), ch = Math.round(view.h * s);
  stage.style.width = cw + 'px';
  stage.style.height = ch + 'px';
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
  canvas.width = pw; canvas.height = ph;
  const key = `${pw}x${ph}`;
  if (key === rasterKey) return;
  rasterKey = key;
  const my = ++layoutToken;
  const t0 = performance.now();
  const [b, r, m] = await Promise.all([rasterize('base', pw, ph), rasterize('reveal', pw, ph), rasterize('mask', pw, ph)]);
  if (my !== layoutToken) return;
  comp.setLayer(0, b); comp.setLayer(1, r); comp.setLayer(2, m);
  rasterMs = performance.now() - t0;
  ready = true;
}
let ready = false, rasterMs = 0;
let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 150); });

/* ---------- 状态 ---------- */
const lantern = { x: LANTERN_HOME.x, y: LANTERN_HOME.y, tx: LANTERN_HOME.x, ty: LANTERN_HOME.y, vx: 0, swing: 0, swingV: 0, lit: 0, on: false };
const candles = CANDLES.map(c => ({ ...c, level: 0, on: false, phase: Math.random() * 100 }));
let amb = 0.30, frameAmb = 0.20;

if (q.has('lit')) { lantern.on = true; lantern.lit = 1; amb = .36; frameAmb = .5; }
if (q.has('lx')) { lantern.x = lantern.tx = +q.get('lx'); lantern.y = lantern.ty = +q.get('ly'); }
if (q.has('all')) candles.forEach(c => { c.on = true; c.level = 1; });

const lanternView = createLantern(over);
const flameViews = createCandleFlames(over, candles);

// 灯笼只能在窗内移动（拱形）
function clampToWindow(x, y) {
  y = Math.max(96, Math.min(700, y));
  let half = 155 - 20;
  if (y < 215) half = Math.sqrt(Math.max(0, 155 * 155 - (215 - y) ** 2)) - 20;
  x = Math.max(195 - half, Math.min(195 + half, x));
  return [x, y];
}

/* ---------- 输入 ---------- */
let drag = null;
function toDesign(e) {
  const r = stage.getBoundingClientRect();
  return [view.x + (e.clientX - r.left) / r.width * view.w, view.y + (e.clientY - r.top) / r.height * view.h];
}
stage.addEventListener('pointerdown', e => {
  const [x, y] = toDesign(e);
  const near = Math.hypot(x - lantern.x, y - lantern.y) < 44;
  if (!lantern.on) { if (near) lantern.on = true; return; }
  // 手指会挡住灯笼：触屏时让灯笼挂在手指上方
  const off = e.pointerType === 'touch' ? -54 : 0;
  drag = { id: e.pointerId, off, dx: near ? lantern.x - x : 0, dy: near ? lantern.y - y - off : 0 };
  stage.setPointerCapture(e.pointerId);
  [lantern.tx, lantern.ty] = clampToWindow(x + drag.dx, y + drag.dy + off);
});
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const [x, y] = toDesign(e);
  [lantern.tx, lantern.ty] = clampToWindow(x + drag.dx, y + drag.dy + drag.off);
});
const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
stage.addEventListener('pointerup', end);
stage.addEventListener('pointercancel', end);

/* ---------- 循环 ---------- */
const flick = (t, ph) => (Math.sin(t * 9.1 + ph) * .5 + Math.sin(t * 13.7 + ph * 1.7) * .3 + Math.sin(t * 23.3 + ph * 2.3) * .2) * .5 + .5;
let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 0, worst = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const t = now / 1000;

  // 灯笼：跟随目标，有重量；摆动是一根弹簧
  const px = lantern.x;
  const k = 1 - Math.exp(-dt * 12);
  lantern.x += (lantern.tx - lantern.x) * k;
  lantern.y += (lantern.ty - lantern.y) * k;
  const vx = (lantern.x - px) / Math.max(dt, 1e-3);
  const target = Math.max(-20, Math.min(20, -vx * .05));
  lantern.swingV += ((target - lantern.swing) * 70 - lantern.swingV * 5) * dt;
  lantern.swing += lantern.swingV * dt;
  lantern.swing = Math.max(-24, Math.min(24, lantern.swing));

  if (lantern.on) {
    lantern.lit = Math.min(1, lantern.lit + dt / 1.2);
    amb += (.36 - amb) * dt * .8;
    frameAmb += (.5 - frameAmb) * dt * .6;
  }
  const lf = flick(t, 0);

  // 传光：灯笼靠近烛芯即点燃
  for (const c of candles) {
    if (!c.on && lantern.lit > .9 && Math.hypot(c.x - lantern.x, c.y - c.h - (lantern.y - 4)) < 24) c.on = true;
    if (c.on) c.level = Math.min(1, c.level + dt / .7);
  }

  const ease = x => x * x * (3 - 2 * x);
  const lights = [[lantern.x, lantern.y - 2, 235, 1.2 * ease(lantern.lit) * (.9 + .1 * lf)]];
  candles.forEach((c, i) => {
    if (c.level > 0) lights.push([c.x, c.y - c.h - 4, 92, .7 * ease(c.level) * (.86 + .14 * flick(t, c.phase))]);
  });

  if (ready) comp.draw({ view, lights, amb, frameAmb, time: t });
  lanternView.update({ x: lantern.x, y: lantern.y, swing: lantern.swing, lit: ease(lantern.lit), flick: lf, hint: .5 + .5 * Math.sin(t * 2.2) });
  candles.forEach((c, i) => flameViews[i].update(ease(c.level), flick(t, c.phase)));

  if (DEBUG) {
    fpsAcc += dt; fpsN++; worst = Math.max(worst, dt);
    if (fpsAcc > .5) { fps = fpsN / fpsAcc; dbg.textContent = `${fps.toFixed(0)} fps · 最慢 ${(worst * 1000).toFixed(0)}ms · 栅格 ${rasterMs.toFixed(0)}ms · ${canvas.width}×${canvas.height} · 光 ${lights.length}`; fpsAcc = 0; fpsN = 0; worst = 0; }
  }
}
layout().then(() => requestAnimationFrame(frame));
