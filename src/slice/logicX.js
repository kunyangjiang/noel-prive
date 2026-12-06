// 第 5 关新玩法验证（交叉成形）的规则，不含画面。入口：?cross
// 钟罩里的雪悬在半空。灯笼在玻璃外移动；靠近一扇画着图形的窗会吸过去。
// 松手：光穿过那扇窗，在雪里照出一条这个形状的光道，雪记住它。
// 下一次松手在另一扇窗：两条光道都照到的雪结成玻璃，形状是两个剪影的交集。
// 两扇冷杉窗 → 树；两扇星窗 → 顶星；其它组合 → 各种怪装饰。
// 三维坐标：钟罩球心在冰面正中，半径 1，y 向上；az 从正面 (+z) 往 +x 转。
import { inPoly } from './geom.js';

export const LAMP_D = 1.25;          // 光源在窗后多远（决定放大倍数），画面上的灯笼画在玻璃外面一点
export const LAMP_R = 1.16;          // 画面上灯笼离球心的距离
export const SNAP = .4;              // 吸附角度（弧度）
const P_LOW = [0, .36, 0], P_HIGH = [0, .8, 0];

// 剪影（u, v ∈ [-1, 1]，v 向上）：每个是多边形的并集
const mirror = half => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
const circle = (cx, cy, r, n = 14) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 6.2832), cy + r * Math.sin(i / n * 6.2832)]);
export const SHAPES = {
  fir: [mirror([[0, 1], [.42, .42], [.2, .42], [.66, -.12], [.32, -.12], [.9, -.66], [.14, -.66], [.14, -1]])],
  bell: [mirror([[0, 1], [.1, .98], [.1, .86], [.3, .8], [.44, .62], [.5, .3], [.55, 0], [.64, -.32], [.86, -.56], [.86, -.68], [0, -.68]]), circle(0, -.8, .17)],
  candle: [[[-.3, -1], [.3, -1], [.3, .22], [-.3, .22]], mirror([[0, .98], [.17, .62], [.15, .46], [0, .34]])],
  star: [Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1; return [r * Math.cos(a), r * Math.sin(a)]; })],
};
const D2R = Math.PI / 180;
export const WINDOWS = [
  { id: 'bell', shape: 'bell', az: 45 * D2R, h: P_LOW, s: .17, col: [1, .72, .22], name: '铃铛' },
  { id: 'firA', shape: 'fir', az: 135 * D2R, h: P_LOW, s: .17, col: [.25, .85, .42], name: '冷杉' },
  { id: 'firB', shape: 'fir', az: 225 * D2R, h: P_LOW, s: .17, col: [.3, .8, .62], name: '冷杉' },
  { id: 'candle', shape: 'candle', az: 315 * D2R, h: P_LOW, s: .17, col: [1, .32, .3], name: '蜡烛' },
  { id: 'starA', shape: 'star', az: 135 * D2R, h: P_HIGH, s: .1, col: [1, .9, .5], name: '星' },
  { id: 'starB', shape: 'star', az: 225 * D2R, h: P_HIGH, s: .1, col: [1, .8, .38], name: '星' },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// 每扇窗：窗心 c 在球面上、高度等于它对准的点；光轴从窗外穿过窗心指向那个点
WINDOWS.forEach(w => {
  const y = w.h[1], rr = Math.sqrt(1 - y * y);
  w.c = [Math.sin(w.az) * rr, y, Math.cos(w.az) * rr];
  w.a = norm(sub(w.h, w.c));                                   // 光往里走的方向
  w.L = [w.c[0] - w.a[0] * LAMP_D, w.c[1] - w.a[1] * LAMP_D, w.c[2] - w.a[2] * LAMP_D];   // 虚拟点光源
  w.right = norm(cross(w.a, [0, 1, 0])); w.up = cross(w.right, w.a);
  const k = LAMP_R; w.lamp = [w.c[0] - w.a[0] * (k - 1), w.c[1] - w.a[1] * (k - 1), w.c[2] - w.a[2] * (k - 1)];
  w.lampDir = norm(w.lamp);
});
export const byId = id => WINDOWS.find(w => w.id === id);

// 点 p 在不在窗 w 的光道里
export function inBeam(w, p) {
  const d = sub(p, w.L), along = dot(d, w.a);
  if (along <= LAMP_D + .001) return false;
  const t = LAMP_D / along, q = [w.L[0] + d[0] * t - w.c[0], w.L[1] + d[1] * t - w.c[1], w.L[2] + d[2] * t - w.c[2]];
  const u = dot(q, w.right) / w.s, v = dot(q, w.up) / w.s;
  if (u < -1 || u > 1 || v < -1 || v > 1) return false;
  return SHAPES[w.shape].some(poly => inPoly(u, v, poly));
}
const inDome = p => p[1] > .005 && dot(p, p) < .97 * .97;

// 两扇窗交叉结出的玻璃：体素中心列表（只留离交叉中心不远的部分，对着的两扇窗不会结出一根横穿钟罩的长条）
export const VOX = .024;
export function crystalOf(w1, w2) {
  const pts = [];
  for (let x = -.96; x <= .96; x += VOX) for (let y = VOX / 2; y <= .96; y += VOX) for (let z = -.96; z <= .96; z += VOX) {
    const p = [x, y, z]; if (inDome(p) && inBeam(w1, p) && inBeam(w2, p)) pts.push(p);
  }
  if (!pts.length) return pts;
  const m = [0, 0, 0]; pts.forEach(p => { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; }); m.forEach((_, i) => m[i] /= pts.length);
  return pts.filter(p => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) < .45);
}

export const kindOf = (a, b) => { const k = [a, b].sort().join('+'); return k === 'firA+firB' ? 'tree' : k === 'starA+starB' ? 'star' : 'odd'; };

export function createLogicX({ log, fx = {} }) {
  const F = name => (...a) => fx[name] && fx[name](...a);
  // lampDir：灯笼的方向（单位向量）；snap：吸附着的窗；mem：雪记住的上一条光道
  const S = { lampDir: norm([.5, .25, -.8]), snap: null, mem: null, live: null, made: new Set(), crystals: [], done: false, dragging: false };
  const once = new Set();

  function nearest(dir) {
    let best = null, bd = SNAP;
    for (const w of WINDOWS) { const a = Math.acos(Math.min(1, dot(dir, w.lampDir))); if (a < bd) { bd = a; best = w; } }
    return best;
  }
  // 手指把灯笼拖到 dir（单位向量，画面层算好）
  function drag(dir) {
    S.dragging = true;
    S.lampDir = dir;
    const w = nearest(dir);
    if (w !== S.snap) { S.snap = w; if (w) F('snap')(w); }
    S.live = S.snap;
  }
  function release() {
    S.dragging = false;
    const w = S.snap; if (!w) { S.live = null; return; }
    S.lampDir = w.lampDir.slice();
    S.live = w;
    if (S.mem === w) return;
    const prev = S.mem; S.mem = w;
    log.state('光道：' + w.name);
    if (!prev) { F('beam')(w); return; }
    const key = [prev.id, w.id].sort().join('+');
    if (S.made.has(key)) { log.attempt('这一对已经结过了：' + prev.name + '+' + w.name); F('beam')(w); return; }
    const vox = crystalOf(prev, w);
    if (vox.length < 30) { log.attempt('两道光没有交叉：' + prev.name + '+' + w.name); F('miss')(prev, w); return; }
    S.made.add(key);
    const kind = kindOf(prev.id, w.id);
    const c = { kind, a: prev, b: w, vox, key };
    S.crystals.push(c);
    if (!once.has(kind)) { once.add(kind); log.state(kind === 'tree' ? '结出了树' : kind === 'star' ? '结出了星' : '第一次结出玻璃：' + prev.name + '∩' + w.name); }
    else log.state('又结出一个：' + prev.name + '∩' + w.name);
    F('crystal')(c);
    if (!S.done && S.crystals.some(k => k.kind === 'tree') && S.crystals.some(k => k.kind === 'star')) { S.done = true; F('done')(); }
  }
  return { S, drag, release, nearest };
}
