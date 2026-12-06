// 第一乐章（点灯、带光显影）
// 第二乐章（传光：蜡烛 → 金带上的火星 → 草编星连锁；星坠 → 花环）
// 第三乐章（顶星 → 光沿树干倾泻 → 解开蝴蝶结 → 画框两扇门打开 → 光点重组成八芒星 → 自由模式）
import { W, H } from './art/palette.js';
import { PLAQUE_STROKES, build, CANDLES, LANTERN_HOME, STRAWS, DROPS, GARLAND, STAR, bandOf } from './art/scene.js';
import { createCompositor } from './gl/compositor.js';
import { createLantern, createCandleFlames, createSparkPool, createTwinkles, createGlint, createBow, createStarGlow } from './art/overlay.js';
import { createFinale } from './finale.js';
import { creatureLayer, createBird, createCat, CAT } from './art/creatures.js';
import { createCarousel, CAROUSEL_WICK } from './art/carousel.js';
import { createKindle } from './kindle.js';
import { makeFrost, FROST_RECT } from './frost.js';
import { createAudio } from './audio.js';
import { createHaptics } from './haptics.js';
import { createVeil } from './frostveil.js';

const q = new URLSearchParams(location.search);
// 整条旅程（默认入口）：这扇窗是开场和结尾。开场只有一个动作：把灯笼带到窗外远处那点暖光，穿过去进第 1 关；
// 第 5 关结束后回到这里，带回来的光自己点亮整棵树，玩家只把灯笼举到顶星。?classic 仍是原来完整的一套。
const FLOW = window.__noelFlow === 'journey';
let phase = FLOW ? 'pro' : 'classic';          // pro 开场 · away 穿过窗 · gone 在关卡里 · epi 结尾 · classic
const FAR = { x: 318, y: 566 };                 // 窗外远处的暖光：一座小小的纸剧场
const DEBUG = q.has('debug');
const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const over = document.getElementById('over');
const dbg = document.getElementById('dbg');
if (DEBUG) dbg.hidden = false;
let lastError = '';
addEventListener('error', e => { lastError = `${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`; });
addEventListener('unhandledrejection', e => { lastError = String(e.reason && (e.reason.message || e.reason)); });

const comp = createCompositor(canvas);
if (!comp) { document.body.textContent = 'WebGL 不可用'; throw new Error('no webgl'); }
const kindle = createKindle(comp);
comp.setLayer(4, makeFrost());
comp.setFrostRect(FROST_RECT.x, FROST_RECT.y, FROST_RECT.w, FROST_RECT.h);
const audio = createAudio();
const haptics = createHaptics();
const finale = createFinale(stage, audio);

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
  if (!finale.active) finale.layout(view, pw, ph);
  const key = `${pw}x${ph}`;
  if (key === rasterKey) return;
  rasterKey = key;
  const my = ++layoutToken;
  const t0 = performance.now();
  const [b, r, m, gl] = await Promise.all(['base', 'reveal', 'mask', 'glass'].map(kd => rasterize(kd, pw, ph)));
  if (my !== layoutToken) return;
  comp.setLayer(0, b); comp.setLayer(1, r); comp.setLayer(2, m); comp.setLayer(5, gl);
  rasterMs = performance.now() - t0;
  ready = true;
}
let ready = false, rasterMs = 0;
let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 150); });

/* ---------- 路径：火星沿着走 ---------- */
function makePath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  return {
    len,
    at(d) {
      d = Math.max(0, Math.min(len, d));
      let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
      const u = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
    },
  };
}
const arcPts = (a0, a1, R = GARLAND.R) => {
  const out = [], n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 3));
  for (let i = 0; i <= n; i++) {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    out.push([GARLAND.cx + Math.cos(a) * R, GARLAND.cy + Math.sin(a) * R]);
  }
  return out;
};

/* ---------- 状态 ---------- */
const lantern = { x: LANTERN_HOME.x, y: LANTERN_HOME.y, tx: LANTERN_HOME.x, ty: LANTERN_HOME.y, swing: 0, swingV: 0, lit: 0, on: false };
const candles = CANDLES.map(c => ({ ...c, level: 0, on: false, phase: Math.random() * 100 }));
const straws = STRAWS.map(([x, y, A]) => ({ x, y, A, on: false, level: 0, phase: Math.random() * 10 }));
const drops = DROPS.map(d => ({ ...d, on: false, level: 0, phase: Math.random() * 10 }));
const sparks = [];
const timers = [];
let amb = 0.30, frameAmb = 0.20, meltAll = 0;
let idle = 0, noteStep = 0, now = 0;
let garlandMeet = 0;       // 两边的光在蝴蝶结下汇合的次数
let movementII = false;    // 第二乐章是否完成
const later = (sec, fn) => timers.push({ at: now + sec, fn });

const critters = creatureLayer(over);
const carousel = createCarousel(critters, audio);
const bird = createBird(critters, audio);
const cat = createCat(critters, audio);
const lanternView = createLantern(over);
if (DEBUG) window.__dbg = { carousel, lantern, bird, cat };
const flameViews = createCandleFlames(over, candles);
const strawViews = createTwinkles(over, straws.map(s => [s.x, s.y, s.A * 1.15]));
const dropViews = createTwinkles(over, drops.map(d => [d.x, d.sy, d.A * 1.2]));
const sparkView = createSparkPool(over);
const starView = createStarGlow(over, STAR);
const bowView = createBow(over);
const createBowHit = (x, y) => bowView.hit(x, y);
const glint = createGlint(over);
const farView = (() => {
  const NS = 'http://www.w3.org/2000/svg', mk = (par, tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); par.appendChild(e); return e; };
  const g = mk(over, 'g', { opacity: 0, transform: `translate(${FAR.x},${FAR.y})` });
  mk(g, 'ellipse', { cx: 0, cy: -3, rx: 22, ry: 18, fill: '#ffb75e', opacity: .22 });
  mk(g, 'path', { d: 'M-6.5,3 L-6.5,-6 Q0,-11 6.5,-6 L6.5,3 Z', fill: '#ffd79a' });                 // 台口里的暖光
  mk(g, 'path', { d: 'M-8.5,4 L-8.5,-6.5 Q0,-13.5 8.5,-6.5 L8.5,4 M-10,4 L10,4 M-3.5,-11.6 L0,-14.5 L3.5,-11.6', fill: 'none', stroke: '#e3c77c', 'stroke-width': .9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  mk(g, 'path', { d: 'M-6.5,-6 Q-3,-3 -2.6,3 M6.5,-6 Q3,-3 2.6,3', fill: 'none', stroke: '#c4492f', 'stroke-width': 1.3 });   // 拉开的幕
  return { update(a) { g.setAttribute('opacity', a.toFixed(3)); } };
})();
let farA = 0, away = null, paused = false, greeted = false;

// 小东西被点着：一点火声，加一个很轻的拨音，音高沿和弦慢慢往上走
function ring(vel = 1) { audio.wick(.45 * vel); audio.pluck(noteStep % 7, .7 * vel, .04); noteStep++; }
function progress() {
  const n = candles.filter(c => c.on).length + straws.filter(s => s.on).length + drops.filter(d => d.on).length + (carousel.on ? 1 : 0);
  return n / (candles.length + straws.length + drops.length + 1);
}
function touched() {
  idle = 0;
  audio.setLevel(1 + 2 * progress());
}

function launch(points, { speed = 140, onEnd } = {}) {
  sparks.push({ path: makePath(points), d: 0, speed, tail: [], onEnd, end: 0 });
}

function lightCandle(c) {
  c.on = true; touched();
  audio.wick(1);
  // 震动留到下一个触摸事件里发（iOS 只认在用户操作事件里触发的触感）；拖动中通常十几毫秒内就会到
  pendingHaptic = true;
  setTimeout(() => { if (pendingHaptic) { pendingHaptic = false; haptics.kindle(); } }, 80);
  kindle.paint(c.x, c.y - c.h, 30, .5);
  // 火从烛座出发，沿金带分两路：一路去枝梢，一路回主干
  const band = bandOf(c.tier, c.s);
  later(.35, () => {
    launch(band.slice(c.k));
    launch(band.slice(0, c.k + 1).reverse());
  });
}

function lightStraw(s) {
  if (s.on) return;
  s.on = true; touched(); ring(.8);
  s.grow = 0;
  // 连锁：稍后把火递给近旁还没亮的草编星
  later(.55, () => {
    straws.forEach(o => {
      if (o.on || o.pending || Math.hypot(o.x - s.x, o.y - s.y) > 96) return;
      o.pending = true;
      const mx = (s.x + o.x) / 2, my = (s.y + o.y) / 2 - 14;
      launch([[s.x, s.y], [mx, my], [o.x, o.y]], { speed: 110, onEnd: () => lightStraw(o) });
    });
  });
}

function lightDrop(d, i) {
  d.on = true; touched(); ring(1.2);
  kindle.paint(d.x, d.sy, 26, .55);
  // 火沿着垂线爬上花环，再沿拱分两路：一路去蝴蝶结下（270°），一路去拱脚
  const up = [[d.x, d.sy], [d.x, d.y]];
  const toTop = arcPts(d.ang, 270), toFoot = arcPts(d.ang, i === 0 ? GARLAND.from : GARLAND.to);
  launch(up, { speed: 90, onEnd: () => {
    launch(toTop, { speed: 120, onEnd: () => {
      garlandMeet++;
      if (garlandMeet === 2) { audio.swell(); kindle.paint(195, 80, 40, .6); }
    } });
    launch(toFoot, { speed: 120 });
  } });
}

/* ---------- 第三乐章 ---------- */
const star = { on: false, level: 0 };
const bow = { ready: false, untying: false, u: 0, pull: 0, drag: null };
let opening = false, icePromise = null;

// 结尾：NOËL 一笔一笔写出来
function showEnd() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '136 760 118 56'); svg.id = 'endmark';
  PLAQUE_STROKES.forEach(([d, w], i) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#e3c77c'); p.setAttribute('stroke-width', w * .7);
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    p.style.strokeDasharray = 200; p.style.strokeDashoffset = 200;
    p.style.transition = `stroke-dashoffset 1.6s ease ${(.4 + i * .35).toFixed(2)}s`;
    svg.appendChild(p);
  });
  document.body.appendChild(svg);
  requestAnimationFrame(() => requestAnimationFrame(() => svg.querySelectorAll('path').forEach(p => p.style.strokeDashoffset = 0)));
}

function lightStar() {
  star.on = true; idle = 0;
  if (!FLOW) icePromise = import('./scenes/ice.js');     // 提前加载冰原（three.js 较大）
  audio.wick(1.3); audio.swell();
  kindle.paint(STAR.x, STAR.y, 60, .6);
  // 光从星沿树干往下倾泻，每经过一层，那一层的中心亮一下
  const ys = [168, 190, 214, 242, 270, 307, 338, 378, 420, 460, 504, 550, 592];
  launch([[STAR.x, STAR.y + 6], [STAR.x, 600]], { speed: 170 });
  ys.forEach((y, i) => later((y - 150) / 170, () => {
    kindle.paint(195, y + 4, 38, .55);
    if (i % 2 === 0) audio.pluck(6 - (i >> 1), .5);
  }));
  // 倾泻到底后，还没亮的草编星一颗颗被接上
  later(3, () => straws.filter(s => !s.on).forEach((s, i) => later(i * .35, () => lightStraw(s))));
  later(4.2, () => { bow.ready = true; idle = 0; });
}

function untie() {
  if (bow.untying) return;
  bow.untying = true; bow.drag = null; idle = 0;
  audio.silk(); audio.pluck(4, .6, .15); audio.pluck(6, .45, .35);
  later(1.15, () => { opening = true; });   // 下一帧画完后截图、开门
}

// 截下当前画面（WebGL + 动态层），作为两扇门上的画
async function openDoors() {
  const snap = document.createElement('canvas');
  snap.width = canvas.width; snap.height = canvas.height;
  const sctx = snap.getContext('2d');
  sctx.drawImage(canvas, 0, 0);                         // 必须紧跟在 draw 之后、同一帧里
  const clone = over.cloneNode(true);
  clone.setAttribute('width', snap.width); clone.setAttribute('height', snap.height);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try { const img = new Image(); img.src = url; await img.decode(); sctx.drawImage(img, 0, 0); } catch (e) {}
  URL.revokeObjectURL(url);
  if (FLOW) {                                            // 整条旅程：门后光点聚成八芒星，再写 Merry Christmas
    stage.style.zIndex = '2';
    finale.open(snap, { figure: true });
    canvas.style.display = 'none'; over.style.display = 'none';
    return;
  }
  // 门后是冰湖上的树：镜头从远处推近
  const { createIce } = await (icePromise || import('./scenes/ice.js'));
  const ice = createIce(document.body, audio, { intro: true, onDone: from => import('./art/greeting.js').then(m => m.showGreeting(document.body, { from })) });
  ice.canvas.style.zIndex = '0';
  if (q.has('autoiii')) {
    const id = setInterval(() => { ice.advance(.008); if (ice.progress >= 1) clearInterval(id); }, 50);
  }
  stage.style.zIndex = '2'; stage.style.pointerEvents = 'none';
  finale.open(snap, { figure: false });
  canvas.style.display = 'none'; over.style.display = 'none';
  setTimeout(() => { stage.style.display = 'none'; }, 4600);
}

/* ---------- 整条旅程：穿过窗去第 1 关；从第 5 关回来 ---------- */
// 转场：窗上的霜化开一个洞，透过洞看见下一个世界（不用光铺满屏幕，那是第 4→5 关用过的）
// 洞的边是化霜的软边；镜头一边推近，一边把洞移到屏幕中间。回来时反过来：洞从满屏收回到那点暖光。
function irisAt(z, hole) {                 // z：0 = 原位，1 = 推到最近；hole：洞的半径（屏幕像素）
  const [fx, fy, r] = farScreen0();
  const sc = 1 + 2.2 * z * z, w = parseFloat(stage.style.width), h = parseFloat(stage.style.height);
  const lx = (fx - r.left), ly = (fy - r.top);                     // 那点暖光在画框里的位置（未缩放）
  const dx = (innerWidth / 2 - fx) * z, dy = (innerHeight / 2 - fy) * z;
  stage.style.transformOrigin = `${lx}px ${ly}px`;
  stage.style.transform = `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sc.toFixed(4)})`;
  const R = hole / sc;
  let m = 'none';
  if (hole > 0) {
    // 霜不是按圆化开的：中间一块，四周十几块小斑各自长大、彼此融到一起；边缘软，还会微微蠕动
    const T = performance.now() / 1000, layers = [];
    const spot = (x, y, r) => { const f = 6 / sc + r * .35; layers.push(`radial-gradient(circle at ${x.toFixed(1)}px ${y.toFixed(1)}px, transparent ${Math.max(0, r - f * .3).toFixed(1)}px, #000 ${(r + f).toFixed(1)}px)`); };
    spot(lx, ly, R * .78);
    BLOBS.forEach(b => {
      const g = Math.min(1, Math.max(0, (hole / diag() - b.lag) / (1 - b.lag) * 1.6 + .25));
      const a = b.a + .12 * Math.sin(T * .7 + b.ph), d = R * b.d * (1 + .05 * Math.sin(T * 1.1 + b.ph));
      spot(lx + Math.cos(a) * d, ly + Math.sin(a) * d, R * b.r * g);
    });
    m = layers.join(',');
  }
  stage.style.webkitMaskImage = m; stage.style.maskImage = m;
  stage.style.webkitMaskComposite = 'source-in'; stage.style.maskComposite = 'intersect';
  stage.style.zIndex = hole > 0 ? '20' : '';
}
const BLOBS = (() => { let k = 7; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 14 }, (_, i) => ({ a: i / 14 * Math.PI * 2 + (rnd() - .5) * .5, d: .5 + rnd() * .38, r: .3 + rnd() * .32, lag: rnd() * .25, ph: rnd() * 6.28 })); })();
function irisClear() { stage.style.transform = ''; stage.style.transformOrigin = ''; stage.style.webkitMaskImage = 'none'; stage.style.maskImage = 'none'; stage.style.zIndex = ''; }
// 未变形时那点暖光在屏幕上的位置（stage 已经被缩放时 getBoundingClientRect 不准，所以按布局算）
function farScreen0() {
  const w = parseFloat(stage.style.width), h = parseFloat(stage.style.height);
  const r = { left: (innerWidth - w) / 2, top: (innerHeight - h) / 2 };
  return [r.left + (FAR.x - view.x) / view.w * w, r.top + (FAR.y - 4 - view.y) / view.h * h, r];
}
function farScreen() { return farScreen0(); }
const diag = () => Math.hypot(innerWidth, innerHeight);
let theatreP = null;
function beginAway() {
  away = { t: 0, started: false }; phase = 'away'; drag = null; idle = 0;
  lantern.tx = FAR.x - 36; lantern.ty = FAR.y + 34;      // 灯笼让到一旁，镜头推向那座小剧场
  audio.swell(); audio.wick(.8);
  theatreP = import('./slice/theatre.js');               // 提前加载第 1 关
}
function updateAway(dt) {
  const a = away; a.t += dt; const t = a.t;
  kindle.melt(FAR.x, FAR.y - 4, 30 + 50 * ease(Math.min(1, t / 1.4)), dt * 1.2);
  // 第 1 关先在窗后面开演
  if (t > .5 && !a.started) { a.started = true; theatreP.then(m => m.startTheatre({ arrive: true, keepStage: true })); }
  // 镜头推向那点暖光；同时霜从玻璃四周长满全屏；再从屏幕中间化开，露出大幕
  irisAt(ease(Math.min(1, Math.max(0, (t - .6) / 2.2))), 0);
  if (!a.veil) a.veil = createVeil();
  if (t < 2.5) a.veil.cover(ease(Math.min(1, Math.max(0, (t - .9) / 1.5))));
  else {
    if (stage.style.display !== 'none') { stage.style.display = 'none'; irisClear(); audio.setLevel(0); }
    a.veil.melt(Math.min(1, (t - 2.6) / 2.0), innerWidth / 2, innerHeight * .5);
  }
  if (t > 4.7) { a.veil.remove(); away = null; phase = 'gone'; paused = true; }
}
// 第 5 关结束时调用：第 5 关还在窗后面，霜从屏幕四周长回来，洞收成窗外那点暖光；带回来的光自己点亮整棵树
window.__noelWindow = {
  epilogue({ onCovered } = {}) {
    phase = 'epi'; paused = false; idle = 0;
    stage.style.display = '';
    lantern.on = true; lantern.lit = 1; amb = .36; frameAmb = .5;
    lantern.x = lantern.tx = FAR.x - 36; lantern.y = lantern.ty = FAR.y + 34;
    audio.unlock(); audio.setLevel(1);
    kindle.melt(FAR.x, FAR.y - 4, 60, 1);
    // 霜从四周长满全屏，盖住第 5 关；然后从窗外那点暖光化开，露出窗前
    stage.style.display = 'none';
    const veil = createVeil(), t0 = performance.now();
    let covered = false;
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      if (t < 1.6) veil.cover(ease(Math.min(1, t / 1.5)));
      else {
        if (!covered) { covered = true; stage.style.display = ''; onCovered && onCovered(); }
        const [fx, fy] = farScreen0();
        veil.melt(Math.min(1, (t - 1.7) / 2.2), fx, fy);
      }
      if (t < 4.0) requestAnimationFrame(step); else veil.remove();
    };
    step();
    // 灯笼慢慢飘回树前；光一缕一缕从灯笼里出去，落到蜡烛、星坠、木马塔上
    later(3.6, () => { lantern.tx = 195; lantern.ty = 560; });
    const from = () => [lantern.x, lantern.y - 6];
    const toward = (x, y, fn, delay) => later(delay, () => {
      const [x0, y0] = from(), mx = (x0 + x) / 2, my = Math.min(y0, y) - 40;
      launch([[x0, y0], [mx, my], [x, y]], { speed: 150, onEnd: fn });
    });
    candles.forEach((c, i) => toward(c.x, c.y - c.h - 3, () => lightCandle(c), 3.8 + i * .7));
    drops.forEach((d, i) => toward(d.x, d.sy, () => lightDrop(d, i), 7.0 + i * .8));
    toward(CAROUSEL_WICK.x, CAROUSEL_WICK.y - 6, () => { if (!carousel.on) carousel.light(); touched(); }, 6.6);
  },
};

/* ---------- 调试捷径 ---------- */
if (q.has('lit')) { lantern.on = true; lantern.lit = 1; amb = .36; frameAmb = .5; }
if (q.has('lx')) { lantern.x = lantern.tx = +q.get('lx'); lantern.y = lantern.ty = +q.get('ly'); }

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
  audio.unlock();
  const [x, y] = toDesign(e);
  if (finale.active) { finale.pointer(x, y); stage.setPointerCapture(e.pointerId); return; }
  if (opening || bow.untying || away || paused) return;
  // 解蝴蝶结：点一下，或按住往下拉飘带
  if (bow.ready && createBowHit(x, y)) { bow.drag = { id: e.pointerId, y0: y }; stage.setPointerCapture(e.pointerId); return; }
  const near = Math.hypot(x - lantern.x, y - lantern.y) < 44;
  if (!lantern.on) {
    if (near) { lantern.on = true; audio.ignite(); haptics.light(); audio.setLevel(1); idle = 0; }
    return;
  }
  // 手指会挡住灯笼：触屏时让灯笼挂在手指上方
  const off = e.pointerType === 'touch' ? -54 : 0;
  drag = { id: e.pointerId, off, dx: near ? lantern.x - x : 0, dy: near ? lantern.y - y - off : 0 };
  stage.setPointerCapture(e.pointerId);
  [lantern.tx, lantern.ty] = clampToWindow(x + drag.dx, y + drag.dy + off);
});
let pendingHaptic = false;
const flushHaptic = () => { if (pendingHaptic) { pendingHaptic = false; haptics.kindle(); } };
stage.addEventListener('touchmove', flushHaptic, { passive: true });
stage.addEventListener('pointermove', e => {
  flushHaptic();
  if (finale.active) { const [fx, fy] = toDesign(e); if (e.buttons || e.pointerType === 'touch') finale.pointer(fx, fy); return; }
  if (bow.drag && e.pointerId === bow.drag.id) {
    const [, by] = toDesign(e);
    bow.pull = Math.max(0, Math.min(1, (by - bow.drag.y0) / 46));
    if (bow.pull >= 1) untie();
    return;
  }
  if (!drag || e.pointerId !== drag.id) return;
  const [x, y] = toDesign(e);
  [lantern.tx, lantern.ty] = clampToWindow(x + drag.dx, y + drag.dy + drag.off);
});
const end = e => {
  audio.unlock(); flushHaptic();
  if (finale.active) { finale.release(); return; }
  if (bow.drag && e.pointerId === bow.drag.id) { untie(); return; }   // 点一下也算
  if (drag && e.pointerId === drag.id) drag = null;
};
// iOS 只在手指抬起时允许启动声音；按下时排进去的声音会在这里一并响起
addEventListener('touchend', () => audio.unlock(), { passive: true });
stage.addEventListener('pointerup', end);
stage.addEventListener('pointercancel', end);

/* ---------- 循环 ---------- */
const flick = (t, ph) => (Math.sin(t * 9.1 + ph) * .5 + Math.sin(t * 13.7 + ph * 1.7) * .3 + Math.sin(t * 23.3 + ph * 2.3) * .2) * .5 + .5;
const ease = x => x * x * (3 - 2 * x);
let last = performance.now(), fpsAcc = 0, fpsN = 0, worst = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - last) / 1000); last = ms;
  now = ms / 1000;
  const t = now;

  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) { const f = timers[i].fn; timers.splice(i, 1); f(); }

  if (paused) return;
  // 门已打开：交给终章
  if (finale.active) {
    finale.frame(t);
    if (FLOW && finale.formed && !greeted) {           // 整条旅程只在这里写一次 Merry Christmas
      greeted = true;
      const r = stage.getBoundingClientRect();
      import('./art/greeting.js').then(m => m.showGreeting(document.body, { from: [r.left + (195 - view.x) / view.w * r.width, r.top + (240 - view.y) / view.h * r.height] }));
    }
    if (DEBUG) { fpsAcc += dt; fpsN++; if (fpsAcc > .5) { dbg.textContent = `${(fpsN / fpsAcc).toFixed(0)} fps · 终章${finale.formed ? ' · 已成形' : ''} · 声音 ${audio.state}${lastError ? ' · 报错 ' + lastError : ''}`; fpsAcc = 0; fpsN = 0; } }
    return;
  }

  // 灯笼：跟随目标，有重量；摆动是一根弹簧
  const px = lantern.x;
  const k = 1 - Math.exp(-dt * 12);
  lantern.x += (lantern.tx - lantern.x) * k;
  lantern.y += (lantern.ty - lantern.y) * k;
  const vx = (lantern.x - px) / Math.max(dt, 1e-3);
  const target = Math.max(-20, Math.min(20, -vx * .05));
  lantern.swingV += ((target - lantern.swing) * 70 - lantern.swingV * 5) * dt;
  lantern.swing = Math.max(-24, Math.min(24, lantern.swing + lantern.swingV * dt));

  if (lantern.on) {
    lantern.lit = Math.min(1, lantern.lit + dt / 1.2);
    amb += (.36 - amb) * dt * .8;
    frameAmb += (.5 - frameAmb) * dt * .6;
  }
  const lf = flick(t, 0);
  const hot = lantern.lit > .9;

  // 灯笼碰到的东西被点燃
  if (hot && phase === 'pro' && !away && Math.hypot(FAR.x - lantern.x, FAR.y - (lantern.y - 4)) < 34) beginAway();
  if (hot && phase !== 'pro' && phase !== 'away') {
    for (const c of candles) if (!c.on && Math.hypot(c.x - lantern.x, c.y - c.h - (lantern.y - 4)) < 30) lightCandle(c);
    straws.forEach(s => { if (!s.on && Math.hypot(s.x - lantern.x, s.y - lantern.y) < 22) lightStraw(s); });
    drops.forEach((d, i) => { if (!d.on && Math.hypot(d.x - lantern.x, d.sy - lantern.y) < 26) lightDrop(d, i); });
    if (!carousel.on && Math.hypot(CAROUSEL_WICK.x - lantern.x, CAROUSEL_WICK.y - (lantern.y - 4)) < 26) { carousel.light(); touched(); kindle.paint(CAROUSEL_WICK.x, CAROUSEL_WICK.y - 20, 34, .5); }
    if (movementII && !star.on && Math.hypot(STAR.x - lantern.x, STAR.y + 4 - lantern.y) < 30) lightStar();
  }
  // 霜：灯笼的热把近处的霜慢慢化开（停得越久化得越大）；蜡烛也会化一小圈
  if (lantern.lit > .5) kindle.melt(lantern.x, lantern.y - 4, 62, dt * .55);
  for (const c of candles) if (c.level > .5 && c.melt < 1) { c.melt = (c.melt || 0) + dt / 3; kindle.melt(c.x, c.y - c.h - 6, 34, dt * .5); }
  if (star.on) meltAll = Math.min(1, meltAll + dt / 7);
  if (star.on) star.level = Math.min(1, star.level + dt / 1.4);
  if (bow.untying) bow.u = Math.min(1, bow.u + dt / 1.3);
  if (!bow.drag) bow.pull *= Math.exp(-dt * 8);
  for (const c of candles) if (c.on) c.level = Math.min(1, c.level + dt / .7);
  for (const s of straws) if (s.on) {
    s.level = Math.min(1, s.level + dt / .6);
    if (s.grow < 1) { s.grow = Math.min(1, s.grow + dt / .8); kindle.paint(s.x, s.y, 14 + 18 * s.grow, .5 * s.grow); }
  }
  for (const d of drops) if (d.on) d.level = Math.min(1, d.level + dt / .6);

  // 火星：前进、留下余光、点燃路过的草编星
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    if (s.d < s.path.len) {
      s.d += s.speed * dt;
      const [x, y] = s.path.at(s.d);
      s.x = x; s.y = y;
      s.tail.push([x, y]); if (s.tail.length > 9) s.tail.shift();
      kindle.paint(x, y, 15, .4);
      straws.forEach(o => { if (!o.on && Math.hypot(o.x - x, o.y - y) < 20) lightStraw(o); });
      if (s.d >= s.path.len && s.onEnd) s.onEnd();
    } else {
      s.end += dt / .35; s.tail.shift();
      if (s.end >= 1) sparks.splice(i, 1);
    }
  }

  // 第二乐章完成：蜡烛全亮、两枚星坠都亮、花环在蝴蝶结下汇合
  if (!movementII && candles.every(c => c.on) && carousel.on && drops.every(d => d.on) && garlandMeet >= 2) {
    movementII = true;
    audio.setLevel(3);
  }

  // 提示：闲置一会儿，离灯笼最近的、还没点亮的东西轻轻闪
  if (lantern.on) idle += dt;
  let hint = null, wait = 6;
  if (phase === 'pro') { if (hot && !away) { hint = [FAR.x, FAR.y - 3]; wait = 2.5; } }
  else if (bow.ready) { if (!bow.untying) { hint = [195, 58]; wait = 2.5; } }     // 星亮之后：蝴蝶结的结
  else if (hot && idle > (phase === 'epi' ? 2 : 6) && !star.on) {
    const cand = [
      ...candles.filter(c => !c.on).map(c => [c.x, c.y - c.h - 3]),
      ...drops.filter(d => !d.on).map(d => [d.x, d.sy]),
      ...(carousel.on ? [] : [[CAROUSEL_WICK.x, CAROUSEL_WICK.y - 6]]),
    ];
    if (!cand.length && movementII) { cand.push([STAR.x, STAR.y]); if (phase === 'epi') wait = 2.5; }   // 第二乐章完成：顶星
    let best = Infinity;
    cand.forEach(p => { const dd = Math.hypot(p[0] - lantern.x, p[1] - lantern.y); if (dd < best) { best = dd; hint = p; } });
  }
  const pulse = Math.max(0, Math.sin(t * 2.4));
  glint.update(hint ? hint[0] : 0, hint ? hint[1] : 0, hint && idle > wait ? pulse * Math.min(1, (idle - wait) / 1.5) : 0, t);

  // 光源（上限 8）：灯笼、顶星、蜡烛、火星
  const lights = [[lantern.x, lantern.y - 2, 235, 1.2 * ease(lantern.lit) * (.9 + .1 * lf)]];
  if (star.level > 0) lights.push([STAR.x, STAR.y, 270, .95 * ease(star.level) * (.95 + .05 * flick(t, 7))]);
  candles.forEach(c => { if (c.level > 0) lights.push([c.x, c.y - c.h - 4, 92, .7 * ease(c.level) * (.86 + .14 * flick(t, c.phase))]); });
  const cl = carousel.lightSource(flick(t, 3)); if (cl) lights.push(cl);
  sparks.filter(s => s.d < s.path.len).slice(0, 8 - lights.length).forEach(s => lights.push([s.x, s.y, 48, .55]));

  // 动态层里的小动物：明暗跟画面里同一处的光量一致（与着色器同一个公式）
  const lightAt = (x, y) => {
    let L = 0;
    for (const l of lights) { const s = Math.max(0, 1 - Math.hypot(x - l[0], y - l[1]) / l[2]); L += l[3] * Math.pow(s, 1.7); }
    L += kindle.at(x, y) * .75;
    return 1 - Math.exp(-L * 2.2);
  };
  bird.update(dt, t, lantern, lightAt(bird.x(), bird.y() - 6));
  carousel.update(dt, t, lightAt(CAROUSEL_WICK.x, 668), lightAt(300, 664));
  cat.update(dt, t, lantern, lightAt(CAT.x, 695));

  // 窗外那点暖光：灯笼点着后隐约可见，灯笼越近越清楚
  if (phase === 'pro' || phase === 'away') {
    const d = Math.hypot(FAR.x - lantern.x, FAR.y - lantern.y);
    const want = away ? 1 : lantern.on ? .28 + .5 * Math.max(0, 1 - d / 160) + .08 * Math.sin(t * 1.7) : 0;
    farA += (want - farA) * Math.min(1, dt * 3);
    farView.update(farA);
    if (lantern.lit > .5) kindle.melt(FAR.x, FAR.y - 4, 30, dt * .25 * farA);
  } else if (farA > 0) { farA = Math.max(0, farA - dt); farView.update(farA); }
  if (away) updateAway(dt);
  kindle.flush();
  if (ready) comp.draw({ view, lights, amb, frameAmb, time: t, meltAll: ease(meltAll) });
  lanternView.update({ x: lantern.x, y: lantern.y, swing: lantern.swing, lit: ease(lantern.lit), flick: lf, hint: .5 + .5 * Math.sin(t * 2.2) });
  candles.forEach((c, i) => flameViews[i].update(ease(c.level), flick(t, c.phase)));
  straws.forEach((s, i) => strawViews[i].update(ease(s.level), t, s.phase));
  drops.forEach((d, i) => dropViews[i].update(ease(d.level), t, d.phase));
  sparkView.update(sparks.map(s => ({ x: s.x ?? 0, y: s.y ?? 0, tail: s.tail, a: 1 - s.end })));
  starView.update(ease(star.level), t);
  bowView.update(Math.min(1, frameAmb * .95 + star.level * .4), bow.u, bow.pull);
  if (opening && !opening.started) { opening = { started: true }; openDoors(); }   // 紧跟 draw，同一帧截图

  if (DEBUG) {
    fpsAcc += dt; fpsN++; worst = Math.max(worst, dt);
    if (fpsAcc > .5) {
      dbg.textContent = `${(fpsN / fpsAcc).toFixed(0)} fps · 最慢 ${(worst * 1000).toFixed(0)}ms · 栅格 ${rasterMs.toFixed(0)}ms · ${canvas.width}×${canvas.height} · 光 ${lights.length} · 火星 ${sparks.length} · 进度 ${(progress() * 100).toFixed(0)}%${movementII ? ' · II 完成' : ''} · 声音 ${audio.state} · 震动 ${haptics.mode}${lastError ? ' · 报错 ' + lastError : ''}`;
      fpsAcc = 0; fpsN = 0; worst = 0;
    }
  }
}

// 调试：把整个第二乐章自动走一遍（?autoii）；?autoiii 接着走完第三乐章
if (q.has('autoii') || q.has('autoiii')) {
  lantern.on = true; lantern.lit = 1; amb = .36; frameAmb = .5;
  setTimeout(() => {
    candles.forEach((c, i) => later(i * 1.2, () => lightCandle(c)));
    drops.forEach((d, i) => later(5 + i * 1.5, () => lightDrop(d, i)));
    later(4.6, () => carousel.light());
    if (q.has('autoiii')) {
      const f = q.has('fast') ? .3 : 1;
      later(9 * f, () => { movementII = true; lightStar(); });
      later(15 * f, untie);
    }
  }, 300);
}

layout().then(() => requestAnimationFrame(frame));
