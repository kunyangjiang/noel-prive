// 静态画面：由 S1h 移植。
// build(kind) 生成三种栅格化用的 SVG：
//   'base'   —— 暗处看到的画面（不含只在光里显影的纹样）
//   'reveal' —— 光里看到的画面（base + 显影纹样）
//   'mask'   —— 通道图：R = 窗内，G = 自发光（星）
// 动态物件（灯笼、火苗）不在这里，见 overlay.js。
import { G, GL, GD, INK, FIR, FIR2, VERM, WINE, TEAL, W, H, WINDOW_PATH } from './palette.js';

const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}

/* ---------- 星场：固定种子，三种画面共用 ---------- */
const STARS = (() => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const small = [];
  for (let i = 0; i < 70; i++) {
    const x = 46 + rnd() * 298, y = 66 + rnd() * rnd() * 420;
    const r = .55 + rnd() * .35, o = .35 + rnd() * .35;
    const dx = Math.abs(x - 195), tw = (y - 150) * 0.3;
    if (y > 150 && dx < tw + 18) continue;
    small.push([x, y, r, o]);
  }
  return {
    small,
    mid: [[130,92],[232,82],[176,70],[262,140],[120,170],[300,180],[78,210],[330,204],[152,230],[56,330],[336,326],[60,420],[332,430],[214,104]],
    big: [[96,128],[288,112],[318,250],[68,262],[246,186]],
  };
})();
const star4 = (x, y, a, b) => `M${x},${y-a} L${x+b},${y-b} L${x+a},${y} L${x+b},${y+b} L${x},${y+a} L${x-b},${y+b} L${x-a},${y} L${x-b},${y-b} Z`;

/* ---------- 一枝冷杉 ---------- */
function spray(side, x0, y0, len, slope, droop, thick, teeth) {
  const P = t => [x0 + side * len * t, y0 + len * (slope * t + droop * t * t)];
  const up = [], lo = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, [x, y] = P(t); up.push([x, y - thick * .28 * Math.pow(1 - t, .8)]); }
  const n = teeth.length;
  for (let j = n - 1; j >= 0; j--) {
    const ta = (j + 1) / n, tb = (j + .5) / n;
    const [xa, ya] = P(Math.min(ta, 1)), [xb, yb] = P(tb);
    const off = thick * Math.pow(1 - tb * .85, .9);
    lo.push([xa - side * 1.2, ya + thick * .38 * Math.pow(1 - ta * .9, .9)]);
    lo.push([xb - side * teeth[j] * .35, yb + off * (.75 + teeth[j] * .05)]);
  }
  lo.push([x0, y0 + thick * .6]);
  let d = `M${up[0][0]},${up[0][1]}`;
  for (let i = 1; i < up.length; i++) { const a = up[i-1], b = up[i]; d += ` Q${a[0]},${a[1]} ${(a[0]+b[0])/2},${(a[1]+b[1])/2}`; }
  const [tx, ty] = P(1); d += ` L${tx + side * 2},${ty + 1.5}`;
  lo.forEach(([x, y]) => d += ` L${x.toFixed(1)},${y.toFixed(1)}`);
  return { d: d + ' Z', top: up, tip: [tx + side * 2, ty + 1.5], P };
}

// 层：y, 左长, 右长, 左斜, 右斜, 垂, 厚, 左针簇, 右针簇 —— 逐层手调，左右不对称
const TIERS = [
  [168, 20,24, .42,.36, .10, 15, [3,4,3],[3,4,4]],
  [190, 34,30, .40,.44, .12, 18, [4,5,4,3],[4,4,3]],
  [214, 44,50, .38,.34, .14, 21, [5,6,5,4],[5,6,6,4]],
  [242, 60,55, .36,.40, .15, 24, [6,6,7,5,4],[6,7,5,4]],
  [270, 74,72, .37,.33, .16, 26, [6,7,7,6,4],[7,7,6,6,4]],
  [307, 88,82, .34,.38, .17, 29, [7,8,7,7,5,4],[7,7,8,6,5]],
  [338, 92,112,.36,.32, .18, 31, [8,8,9,7,6,4],[8,9,8,7,6,4]],
  [378, 114,108,.33,.36,.19, 33, [8,9,9,8,7,5],[9,8,9,7,6,5]],
  [420, 116,127,.35,.31,.20, 35, [9,9,10,8,8,6,4],[9,10,9,9,7,5]],
  [460, 136,130,.32,.35,.21, 37, [9,10,10,9,8,7,5],[10,9,10,8,8,6,4]],
  [504, 140,146,.33,.30,.22, 39, [10,10,11,9,9,7,5],[10,11,10,10,8,7,5]],
  [550, 147,143,.30,.33,.23, 40, [10,11,10,10,9,8,6],[11,10,11,9,9,7,5]],
];

// 所有枝的几何（三种画面共用，也用来给蜡烛定位）
const BOUGHS = (() => {
  const list = [];
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const [y, wL, wR, sL, sR, dr, th, tL, tR] = TIERS[i];
    const order = i % 2 ? [[-1, wL, sL, tL], [1, wR, sR, tR]] : [[1, wR, sR, tR], [-1, wL, sL, tL]];
    for (const [s, w, sl, tt] of order) {
      const ox = 195 - s * 5 + (y - 160) * .012 * (1 - s) / 2;
      const b = spray(s, ox, y, w + 5, sl, dr, th, tt);
      const hi = spray(s, ox, y, (w + 5) * .93, sl, dr, th * .48, tt.map(v => v * .6));
      list.push({ tier: i, s, y, w, th, b, hi });
    }
  }
  return list;
})();

const findBough = (tier, s) => BOUGHS.find(o => o.tier === tier && o.s === s);
/** 枝上缘的金带（从主干到梢），火星沿它走 */
export const bandOf = (tier, s) => { const o = findBough(tier, s); return [...o.b.top, o.b.tip]; };

/* ---------- 可点亮的蜡烛：立在枝的上缘 ---------- */
// [层, 左右, 上缘采样点 0–10]
const CANDLE_SPOTS = [[3, 1, 7], [6, -1, 6], [8, 1, 6], [10, -1, 7]];
export const CANDLES = CANDLE_SPOTS.map(([tier, s, k]) => {
  const [x, y] = findBough(tier, s).b.top[k];
  return { x: +x.toFixed(1), y: +(y - 1).toFixed(1), h: 9 + (tier % 3), tier, s, k };
});
export const LANTERN_HOME = { x: 100, y: 690 };

/* ---------- 草编星：会被火星点燃 ---------- */
export const STRAWS = [[228,330,5],[156,372,4],[284,452,6],[110,462,4.5],[200,420,3.6],[246,560,5.2],[142,560,4.4]];

/* ---------- 拱沿花环与两枚星坠 ---------- */
export const GARLAND = { cx: 195, cy: 215, R: 139, from: 188, to: 352 };
export const DROPS = [[222, 58], [318, 50]].map(([a, len], k) => {
  const r = a * Math.PI / 180, x = GARLAND.cx + Math.cos(r) * (GARLAND.R - 4), y = GARLAND.cy + Math.sin(r) * (GARLAND.R - 4);
  return { ang: a, x, y, len, sy: y + len + 7, A: 6.5 + k * .8 };
});

/* ---------- 顶星 ---------- */
export const STAR = { x: 195, y: 146 };
const ORNAMENTS = [[150,300,0],[244,262,1],[128,420,2],[262,398,3],[214,506,4],[170,226,1],[96,512,0],[296,500,2]];

/**
 * 终章用：画面里所有"被光显影过"的点。
 * c：0 亮金 1 素金 2 暗金 3 朱红 4 火色；tip：担任八芒星星尖的大光点
 */
export function lightPoints() {
  const P = [];
  BOUGHS.forEach(({ w, th, b }) => {
    const n = Math.round(w / 13);
    for (let j = 1; j < n; j++) { const t = j / n, [x, y] = b.P(t); P.push({ x, y: y + th * .18 * (1 - t), s: 1.1, c: 0 }); }
  });
  for (let x = 44; x < 350; x += 22) for (let y = 626; y < 708; y += 11) P.push({ x: x + 5.5, y: y + 5.5, s: 1.3, c: (x + y) % 22 ? 2 : 1 });
  for (let i = -80; i < 80; i++) for (let j = -80; j < 80; j++) {
    const u = 12 * i + 6, v = 12 * j + 6, x = (u - v) * Math.SQRT1_2, y = (u + v) * Math.SQRT1_2;
    if (x > 42 && x < 348 && y > 716 && y < 742) P.push({ x, y, s: 1.4, c: 1 });
  }
  const { cx, cy, R } = GARLAND;
  for (let a = 191.2, i = 0; a <= 349; a += 6.4, i++) {
    if (i % 2) continue;
    const r = a * Math.PI / 180, rr = R + (i % 4 ? 4.5 : -4);
    P.push({ x: cx + Math.cos(r) * rr, y: cy + Math.sin(r) * rr, s: 1.5, c: i % 4 ? 3 : 0 });
  }
  ORNAMENTS.forEach(([x, y]) => P.push({ x, y, s: 2, c: 1 }));
  CANDLES.forEach(c => P.push({ x: c.x, y: c.y - c.h - 3, s: 2.4, c: 4 }));
  DROPS.forEach(d => P.push({ x: d.x, y: d.sy, s: 2.4, c: 4 }));
  P.push({ x: STAR.x, y: STAR.y, s: 3.6, c: 4, tip: true });
  STRAWS.forEach(([x, y]) => P.push({ x, y, s: 3, c: 4, tip: true }));
  return P;
}

/* ---------- 藏在枝上的小鸟：只在光里看得见 ---------- */
const BIRD = (() => { const [x, y] = findBough(5, -1).b.top[6]; return { x, y: y + .6 }; })();

/* ---------- 手绘单元：一小枝冷杉 ---------- */
const NEEDLES = [[3,5.2,-52],[6,5.8,-48],[9,5.6,-46],[12,4.9,-44],[15,3.8,-40],[3.6,4.6,48],[6.8,5.2,46],[10,4.8,44],[13.2,3.9,40],[16.4,2.8,36]];
function sprig(parent, x, y, ang, sc, flip, col, sw) {
  const g = el(parent, 'g', { transform: `translate(${x},${y}) rotate(${ang}) scale(${sc},${sc * flip})` });
  el(g, 'path', { d: 'M0,0 C6,-1 12,-.5 19,1.5', fill: 'none', stroke: col, 'stroke-width': sw, 'stroke-linecap': 'round' });
  NEEDLES.forEach(([t, l, a]) => {
    const r = a * Math.PI / 180, yy = t * t * .004;
    el(g, 'line', { x1: t, y1: yy, x2: t + Math.cos(r) * l * .7, y2: yy + Math.sin(r) * l, stroke: col, 'stroke-width': sw * .8, 'stroke-linecap': 'round' });
  });
  return g;
}

/* ================================================================ */
function defs(svg) {
  const d = el(svg, 'defs', {});
  d.innerHTML = `
  <pattern id="punch" width="5" height="5" patternUnits="userSpaceOnUse">
    <rect width="5" height="5" fill="#b8913f"/>
    <circle cx="1.2" cy="1.2" r=".55" fill="#7f6128" opacity=".55"/>
    <circle cx="3.7" cy="3.7" r=".45" fill="#e2c57a" opacity=".45"/>
  </pattern>
  <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#07131f"/><stop offset=".62" stop-color="#0b2030"/><stop offset="1" stop-color="#12202a"/>
  </linearGradient>
  <clipPath id="win"><path d="${WINDOW_PATH}"/></clipPath>
  <pattern id="diam" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect x="4.5" y="4.5" width="3" height="3" fill="#d9b968"/>
  </pattern>`;
}

function frame(g, v) {
  // 画框随屏幕比例向外延展：多出来的都是素金休息区，窗与构图不动
  el(g, 'rect', { x: v.x, y: v.y, width: v.w, height: v.h, fill: 'url(#punch)' });
  const x0 = v.x, y0 = v.y, x1 = v.x + v.w, y1 = v.y + v.h;
  [[x0+20,y0+20],[x1-20,y0+20],[x0+20,y1-20],[x1-20,y1-20]].forEach(([x, y]) => {
    el(g, 'rect', { x: x-7, y: y-7, width: 14, height: 14, fill: INK });
    el(g, 'rect', { x: x-3, y: y-3, width: 6, height: 6, fill: GL });
  });
  ['M40,215 L40,46 L195,46 L195,60 A155,155 0 0 0 40,215 Z', 'M350,215 L350,46 L195,46 L195,60 A155,155 0 0 1 350,215 Z'].forEach(d => {
    el(g, 'path', { d, fill: TEAL });
    el(g, 'path', { d, fill: 'none', stroke: GL, 'stroke-width': .8 });
  });
  [22, 368].forEach(x => {
    el(g, 'rect', { x: x-5, y: 236, width: 10, height: 500, fill: TEAL });
    el(g, 'rect', { x: x-5, y: 236, width: 10, height: 500, fill: 'none', stroke: GD, 'stroke-width': .8 });
    let y = 252, k = 0;
    while (y < 726) {
      if (k % 3 === 0) el(g, 'path', { d: star4(x, y, 3.6, 1), fill: GL });
      else el(g, 'circle', { cx: x, cy: y, r: 1, fill: G });
      y += k % 3 === 0 ? 16 : 11; k++;
    }
  });
  el(g, 'rect', { x: x0 + 6, y: y0 + 6, width: v.w - 12, height: v.h - 12, fill: 'none', stroke: GD, 'stroke-width': 1.2 });
  el(g, 'rect', { x: x0 + 10, y: y0 + 10, width: v.w - 20, height: v.h - 20, fill: 'none', stroke: GL, 'stroke-width': .6, opacity: .8 });
  // 拱肩：大枝 + 星
  [-1, 1].forEach(s => {
    for (let k = 0; k < 8; k++) {
      const deg = s < 0 ? 196 + k * 8.2 : 344 - k * 8.2, a = deg * Math.PI / 180, R = 170 + k * 1.5;
      sprig(g, 195 + Math.cos(a) * R, 215 + Math.sin(a) * R, deg + (s < 0 ? -90 : 90) + (k % 2 ? 10 : -10), 1.02 - k * .06, k % 2 ? 1 : -1, G, 1.1);
    }
    [[s < 0 ? 72 : 318, 72, 5.5], [s < 0 ? 118 : 272, 62, 3.6], [s < 0 ? 96 : 294, 110, 2.6]].forEach(([x, y, A]) =>
      el(g, 'path', { d: star4(x, y, A, A * .22), fill: GL }));
  });
}

/* ---------- 窗外：月、远山、从树两侧露出来的小镇 ---------- */
export const MOON = { x: 78, y: 300, r: 10 };
const moonPath = ({ x, y, r }) => `M${x + r * .3},${y - r * .95} A${r},${r} 0 1 0 ${x + r * .3},${y + r * .95} A${r * .78},${r * .78} 0 1 1 ${x + r * .3},${y - r * .95} Z`;
// 房子：[左, 宽, 墙顶, 屋脊, 屋顶形] —— 手定，只在树的两侧边缘露出来
const HOUSES = [
  [40, 16, 486, 474, 'gable'], [55, 12, 492, 483, 'gable'], [44, 9, 470, 404, 'spire'],
  [324, 14, 490, 479, 'gable'], [337, 13, 482, 470, 'gable'], [313, 10, 498, 490, 'flat'],
];
// 亮着的窗：[x, y]（自发光）
const VILLAGE_WINDOWS = [[45, 490], [51, 494], [59, 497], [47, 478], [328, 494], [334, 497], [341, 487], [316, 503]];
const HILL = 'M40,505 C80,494 120,500 160,496 C210,492 260,500 300,495 C320,492 340,497 350,494 L350,622 L40,622 Z';

function outside(g) {
  // 远山与雪地
  el(g, 'path', { d: HILL, fill: '#0e1c26' });
  el(g, 'path', { d: 'M40,505 C80,494 120,500 160,496 C210,492 260,500 300,495 C320,492 340,497 350,494', fill: 'none', stroke: '#6f8090', 'stroke-width': .7, opacity: .5 });
  // 房子（剪影 + 屋顶积雪的一笔）
  HOUSES.forEach(([x, w, top, peak, kind]) => {
    const r = x + w, base = 505;
    let d;
    if (kind === 'spire') d = `M${x},${base} L${x},${top} L${x + w / 2},${peak} L${r},${top} L${r},${base} Z`;
    else if (kind === 'flat') d = `M${x},${base} L${x},${top} L${r},${top} L${r},${base} Z`;
    else d = `M${x},${base} L${x},${top} L${x + w / 2},${peak} L${r},${top} L${r},${base} Z`;
    el(g, 'path', { d, fill: '#081118' });
    const snow = kind === 'flat' ? `M${x},${top} L${r},${top}` : `M${x - .5},${top + .5} L${x + w / 2},${peak} L${r + .5},${top + .5}`;
    el(g, 'path', { d: snow, fill: 'none', stroke: '#c9d2da', 'stroke-width': 1, opacity: .55, 'stroke-linejoin': 'round' });
  });
  VILLAGE_WINDOWS.forEach(([x, y]) => el(g, 'rect', { x: x - 1.1, y: y - 1.4, width: 2.2, height: 2.8, fill: '#f0b860' }));
  // 月：细的一弯
  el(g, 'path', { d: moonPath(MOON), fill: '#efe3bf' });
}

function sky(g) {
  STARS.small.forEach(([x, y, r, o]) => el(g, 'circle', { cx: x, cy: y, r, fill: '#cdbf95', opacity: o }));
  STARS.mid.forEach(([x, y]) => el(g, 'circle', { cx: x, cy: y, r: 1.15, fill: GL, opacity: .85 }));
  STARS.big.forEach(([x, y], i) => el(g, 'path', { d: star4(x, y, 4.6 + (i % 2) * 1.2, 1), fill: GL }));
  outside(g);
}

function floor(g) {
  el(g, 'rect', { x: 40, y: 712, width: 310, height: 40, fill: WINE });
  el(g, 'line', { x1: 40, y1: 712, x2: 350, y2: 712, stroke: GD, 'stroke-width': 1.4 });
  el(g, 'rect', { x: 40, y: 622, width: 310, height: 90, fill: '#0c161d' });
  el(g, 'line', { x1: 40, y1: 622, x2: 350, y2: 622, stroke: GD, 'stroke-width': 1 });
}

function tree(g) {
  // 每层两枝作为一组，保持原来的压叠顺序
  let grp = null, lastTier = -1;
  for (const o of BOUGHS) {
    if (o.tier !== lastTier) { grp = el(g, 'g', {}); lastTier = o.tier; }
    el(grp, 'path', { d: o.b.d, fill: FIR });
    el(grp, 'path', { d: o.hi.d, fill: FIR2 });
    const t = o.b.top;
    let d = `M${t[0][0]},${t[0][1]}`;
    for (let k = 1; k < t.length; k++) { const a = t[k-1], c = t[k]; d += ` Q${a[0]},${a[1]} ${(a[0]+c[0])/2},${(a[1]+c[1])/2}`; }
    d += ` L${o.b.tip[0]},${o.b.tip[1]}`;
    el(grp, 'path', { d, fill: 'none', stroke: G, 'stroke-width': 1.9, 'stroke-linecap': 'round' });
  }
  // 方盆
  el(g, 'rect', { x: 191.5, y: 592, width: 7, height: 30, fill: '#2b2113' });
  const potD = 'M152,618 L238,618 L232,712 L158,712 Z';
  el(g, 'path', { d: potD, fill: '#16110c' });
  el(g, 'path', { d: potD, fill: 'none', stroke: G, 'stroke-width': 2.1, 'stroke-linejoin': 'round' });
  for (let c = 0; c < 13; c++) {
    el(g, 'rect', { x: 155.7 + c * 6.05, y: 626, width: 6.05, height: 6.05, fill: c % 2 ? G : '#16110c' });
    el(g, 'rect', { x: 155.7 + c * 6.05, y: 632.05, width: 6.05, height: 6.05, fill: c % 2 ? '#16110c' : G });
  }
  [175, 195, 215].forEach(x => el(g, 'line', { x1: x, y1: 650, x2: x, y2: 706, stroke: G, 'stroke-width': 1.1 }));
  el(g, 'line', { x1: 155, y1: 646, x2: 235, y2: 646, stroke: G, 'stroke-width': .8 });
  el(g, 'rect', { x: 157, y: 712, width: 7, height: 4, fill: G });
  el(g, 'rect', { x: 226, y: 712, width: 7, height: 4, fill: G });

  // 镂空金片
  ORNAMENTS.forEach(([x, y, k]) => {
    el(g, 'line', { x1: x, y1: y-14, x2: x, y2: y-5, stroke: GL, 'stroke-width': .5, opacity: .8 });
    const r = 4.2 + (k % 2) * .8;
    el(g, 'circle', { cx: x, cy: y, r, fill: G });
    el(g, 'circle', { cx: x, cy: y, r: r * .48, fill: INK });
    if (k % 2 === 0) el(g, 'path', { d: `M${x-r},${y} L${x+r},${y} M${x},${y-r} L${x},${y+r}`, stroke: INK, 'stroke-width': .7 });
  });
  // 草编星
  STRAWS.forEach(([x, y, A], k) => {
    el(g, 'line', { x1: x, y1: y-A-8, x2: x, y2: y-A, stroke: GL, 'stroke-width': .5 });
    for (let j = 0; j < 8; j++) {
      const r = (j * 45 + (k % 2 ? 22.5 : 0)) * Math.PI / 180, L = j % 2 ? A * .6 : A;
      el(g, 'line', { x1: x, y1: y, x2: x + Math.cos(r) * L, y2: y + Math.sin(r) * L, stroke: j % 2 ? G : GL, 'stroke-width': 1.05, 'stroke-linecap': 'round' });
    }
    el(g, 'circle', { cx: x, cy: y, r: 1.2, fill: k % 3 === 0 ? VERM : G });
  });
  // 蜡烛（烛身是静态画面的一部分，火苗在 overlay）
  CANDLES.forEach(({ x, y, h }) => {
    el(g, 'path', { d: `M${x-3.4},${y} L${x+3.4},${y} L${x+2.6},${y+2.6} L${x-2.6},${y+2.6} Z`, fill: G });
    el(g, 'rect', { x: x - 1.7, y: y - h, width: 3.4, height: h, fill: '#e8dcc0' });
    el(g, 'rect', { x: x - 1.7, y: y - h, width: 1.1, height: h, fill: '#fff6e0', opacity: .7 });
    el(g, 'line', { x1: x, y1: y - h, x2: x + .4, y2: y - h - 2.2, stroke: INK, 'stroke-width': .7 });
  });
  // 顶星
  const cx = 195, cy = 146;
  [[0,-36],[29,0],[0,30],[-27,0],[11,-11],[12,11],[-11,12],[-12,-10]].forEach(([dx, dy], i) => {
    const L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, wv = i < 4 ? 5.4 : 3.2, px = -uy * wv, py = ux * wv;
    el(g, 'path', { d: `M${cx},${cy} L${cx+px},${cy+py} L${cx+dx},${cy+dy} Z`, fill: i < 4 ? GL : G });
    el(g, 'path', { d: `M${cx},${cy} L${cx-px},${cy-py} L${cx+dx},${cy+dy} Z`, fill: i < 4 ? G : GD });
  });
  el(g, 'circle', { cx, cy, r: 3.4, fill: VERM });
  el(g, 'circle', { cx, cy, r: 3.4, fill: 'none', stroke: GL, 'stroke-width': .8 });
}

// 只在光里显影的纹样
function revealed(g) {
  el(g, 'rect', { x: 40, y: 714, width: 310, height: 30, fill: 'url(#diam)' });
  for (let x = 44; x < 350; x += 11) for (let y = 626; y < 708; y += 11)
    el(g, 'rect', { x: x + 3.5, y: y + 3.5, width: 4, height: 4, fill: (x + y) % 22 ? GD : '#a8843a' });
  BOUGHS.forEach(({ w, th, b }) => {
    const n = Math.round(w / 13);
    for (let j = 1; j < n; j++) { const t = j / n, [x, y] = b.P(t); el(g, 'circle', { cx: x, cy: y + th * .18 * (1 - t), r: 1.05, fill: GL }); }
  });
  // 花环里的小果：朱红与亮金交替，只有被光走过才看得见
  const { cx, cy, R } = GARLAND;
  for (let a = 191.2, i = 0; a <= 349; a += 6.4, i++) {
    if (i % 2) continue;
    const r = a * Math.PI / 180, rr = R + (i % 4 ? 4.5 : -4);
    el(g, 'circle', { cx: cx + Math.cos(r) * rr, cy: cy + Math.sin(r) * rr, r: 1.35, fill: i % 4 ? VERM : GL });
  }
  // 小鸟：一笔金色剪影，面朝主干
  const bg = el(g, 'g', { transform: `translate(${BIRD.x},${BIRD.y}) scale(1.15)` });
  el(bg, 'path', { d: 'M4,-9 C2,-11.5 -1.5,-11 -3,-8.5 C-6,-7.5 -9,-5 -12,-2 L-9.5,-2.5 C-7,-1 -3,0 0,-1.5 C3,-3 4.5,-5.5 4.8,-7.2 L7.5,-7.8 Z', fill: G, stroke: GL, 'stroke-width': .5, 'stroke-linejoin': 'round' });
  el(bg, 'path', { d: 'M-5.5,-6 C-3.5,-4 -.5,-3.6 1.4,-4.4', fill: 'none', stroke: GD, 'stroke-width': .7 });
  el(bg, 'circle', { cx: 2.2, cy: -8.4, r: .65, fill: INK });
  el(bg, 'path', { d: 'M-1.2,-1.2 L-1.6,1.4 M.6,-1.4 L.6,1.4', stroke: GD, 'stroke-width': .6 });
}

function garland(g) {
  const { cx, cy, R } = GARLAND;
  for (let a = 188; a <= 352; a += 6.4) {
    const r = a * Math.PI / 180, wob = ((a * 37) % 7 - 3) * .6;
    sprig(g, cx + Math.cos(r) * R, cy + Math.sin(r) * R, a + 90 + wob + ((a | 0) % 2 ? 14 : -14), .78 + ((a * 13) % 5) * .04, (a | 0) % 2 ? 1 : -1, G, 1);
  }
  DROPS.forEach(({ x, y, len, sy, A }) => {
    el(g, 'line', { x1: x, y1: y, x2: x, y2: y + len, stroke: GL, 'stroke-width': .55 });
    [.3, .55, .78].forEach(f => el(g, 'circle', { cx: x, cy: y + len * f, r: 1.1, fill: G }));
    [[0,-1],[1,0],[0,1],[-1,0]].forEach(([dx, dy]) => el(g, 'line', { x1: x, y1: sy, x2: x + dx * A, y2: sy + dy * A, stroke: GL, 'stroke-width': 1.3, 'stroke-linecap': 'round' }));
    [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dx, dy]) => el(g, 'line', { x1: x, y1: sy, x2: x + dx * A * .45, y2: sy + dy * A * .45, stroke: G, 'stroke-width': .9 }));
  });
}

function windowEdge(g) {
  el(g, 'path', { d: 'M40,744 L40,215 A155,155 0 0 1 350,215 L350,744', fill: 'none', stroke: INK, 'stroke-width': 5 });
  el(g, 'path', { d: 'M44,744 L44,215 A151,151 0 0 1 346,215 L346,744', fill: 'none', stroke: GL, 'stroke-width': 1 });
  el(g, 'line', { x1: 37.5, y1: 744, x2: 352.5, y2: 744, stroke: INK, 'stroke-width': 5 });
}

/** NOËL 字样的笔画（终章也用） */
export const PLAQUE_STROKES = [
  ['M146,806 L146,773 L165,804 L165,775', 3.1],
  ['M165,775 l2.5,-2.5', 1.6],
  ['M184,780 Q184,773 191,773 Q198,773 198,780 L198,799 Q198,806 191,806 Q184,806 184,799 Z', 3.1],
  ['M227,773 L212,773 L212,806 L227,806 M212,789 L223,789', 3.1],
  ['M238,773 L238,806 L252,806 q4,0 4,-4 q0,-3 -3,-3', 3.1],
];
function plaque(g) {
  el(g, 'rect', { x: 118, y: 760, width: 154, height: 58, fill: INK });
  el(g, 'rect', { x: 122, y: 764, width: 146, height: 50, fill: 'none', stroke: GD, 'stroke-width': 1 });
  const L = { stroke: GL, 'stroke-width': 3.1, fill: 'none', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' };
  el(g, 'path', { d: 'M146,806 L146,773 L165,804 L165,775', ...L });
  el(g, 'path', { d: 'M165,775 l2.5,-2.5', ...L, 'stroke-width': 1.6 });
  el(g, 'path', { d: 'M184,780 Q184,773 191,773 Q198,773 198,780 L198,799 Q198,806 191,806 Q184,806 184,799 Z', ...L });
  el(g, 'path', { d: 'M227,773 L212,773 L212,806 L227,806 M212,789 L223,789', ...L });
  el(g, 'rect', { x: 213.5, y: 765, width: 3.4, height: 3.4, fill: GL });
  el(g, 'rect', { x: 221.5, y: 765, width: 3.4, height: 3.4, fill: GL });
  el(g, 'path', { d: 'M238,773 L238,806 L252,806 q4,0 4,-4 q0,-3 -3,-3', ...L });
}

function maskArt(svg, v) {
  el(svg, 'rect', { x: v.x, y: v.y, width: v.w, height: v.h, fill: '#000' });
  el(svg, 'path', { d: WINDOW_PATH, fill: '#f00' });
  // 星：G 通道 = 自发光强度
  const st = el(svg, 'g', { 'clip-path': 'url(#win)' });
  STARS.small.forEach(([x, y, r, o]) => el(st, 'circle', { cx: x, cy: y, r: r + .3, fill: `rgb(255,${Math.round(255 * o)},0)` }));
  STARS.mid.forEach(([x, y]) => el(st, 'circle', { cx: x, cy: y, r: 1.6, fill: '#ff0' }));
  STARS.big.forEach(([x, y], i) => el(st, 'path', { d: star4(x, y, 5.4 + (i % 2) * 1.2, 1.4), fill: '#ff0' }));
  // 月与小镇亮窗也自己发光
  el(st, 'path', { d: moonPath({ ...MOON, r: MOON.r + .8 }), fill: '#ff0' });
  VILLAGE_WINDOWS.forEach(([x, y]) => el(st, 'rect', { x: x - 1.6, y: y - 1.9, width: 3.2, height: 3.8, fill: '#ff0' }));
}

/** 玻璃：窗里"能看到窗外"的部分（白），被树、地面、花环挡住的地方是黑 */
function glassArt(svg, v) {
  el(svg, 'rect', { x: v.x, y: v.y, width: v.w, height: v.h, fill: '#000' });
  el(svg, 'path', { d: WINDOW_PATH, fill: '#fff' });
  const occl = el(svg, 'g', { class: 'occ', 'clip-path': 'url(#win)' });
  el(svg, 'style', {}).textContent = '.occ *:not([fill=none]){fill:#000 !important}.occ *{stroke:#000 !important}';
  floor(el(occl, 'g', {}));
  tree(el(occl, 'g', {}));
  garland(el(svg, 'g', { class: 'occ' }));
  windowEdge(el(svg, 'g', { class: 'occ' }));
}

/** 生成一张 SVG 字符串，按 px 尺寸输出（栅格化时清晰） */
export function build(kind, pxW, pxH, view = { x: 0, y: 0, w: W, h: H }) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('xmlns', NS);
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  svg.setAttribute('width', pxW);
  svg.setAttribute('height', pxH);
  defs(svg);
  if (kind === 'mask') { maskArt(svg, view); return new XMLSerializer().serializeToString(svg); }
  if (kind === 'glass') { glassArt(svg, view); return new XMLSerializer().serializeToString(svg); }

  frame(el(svg, 'g', {}), view);
  const win = el(svg, 'g', { 'clip-path': 'url(#win)' });
  el(win, 'rect', { x: 40, y: 50, width: 310, height: 700, fill: 'url(#night)' });
  sky(el(win, 'g', {}));
  floor(el(win, 'g', {}));
  tree(el(win, 'g', {}));
  if (kind === 'reveal') revealed(el(win, 'g', {}));
  garland(el(svg, 'g', {}));
  windowEdge(el(svg, 'g', {}));
  // 蝴蝶结会被解开，画在动态层（overlay.js），不在静态画面里
  plaque(el(svg, 'g', {}));
  return new XMLSerializer().serializeToString(svg);
}
