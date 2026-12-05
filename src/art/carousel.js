// 热力转盘：地上的一座小木塔。点亮底下的蜡烛，热气推着顶上的扇叶，人偶一圈圈转起来。
// 蜡烛在人偶下方，人偶转到背后时，影子被投到身后的护墙板上：越靠边越大、跑得越快。
// 转够几圈后，小鹿的影子会从墙上脱出来，跳出窗外，留在雪坡上。
import { G, GL, GD } from './palette.js';

const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const CAROUSEL = { x: 316, y: 712 };
const CX = CAROUSEL.x, PLATE = 684, R = 16, LIGHT_Y = 697, WALL = 40;
export const CAROUSEL_WICK = { x: CX, y: 701 };          // 灯笼碰这里点燃
const DEER_HOME = { x: 86, y: 497 };                      // 雪坡上它最后站的地方

// 人偶（原点在脚下，面朝右，约 13 高）
const FIG = {
  deer: { d: 'M-6,0 L-5.4,-5 C-6.5,-5.5 -7,-6.6 -6.6,-7.6 C-4,-8.6 1,-8.6 3.6,-7.8 L5.6,-11.6 L6.8,-11.8 L8,-10.4 L6.6,-9.8 L5.2,-6.8 C5.4,-6 4.8,-5.2 4.2,-5 L4.6,0 L3.6,0 L3.2,-4.6 L-3.8,-4.6 L-4.4,0 Z',
          s: 'M6.2,-11.7 L5.4,-14.8 M5.8,-13.3 L4.2,-14.2 M6.9,-11.8 L8.6,-14.5 M7.8,-13.2 L9.6,-13.4' },
  fir:  { d: 'M0,-13 L4,-7 L2.4,-7 L5.4,-2 L1,-2 L1,0 L-1,0 L-1,-2 L-5.4,-2 L-2.4,-7 L-4,-7 Z', s: '' },
  child:{ d: 'M-3,0 L-1.6,-7 L1.6,-7 L3,0 Z M-1.6,-8.6 A1.6,1.6 0 1 0 1.6,-8.6 A1.6,1.6 0 1 0 -1.6,-8.6 Z M4,-17.2 L4.7,-15.2 L6.7,-14.5 L4.7,-13.8 L4,-11.8 L3.3,-13.8 L1.3,-14.5 L3.3,-15.2 Z',
          s: 'M1.6,-6 L4,-13.6' },
  sheep:{ d: 'M-5,-2 C-6.5,-2.5 -6.5,-5.5 -5,-6 C-4.5,-7.8 -1.5,-8 -.5,-7 C.5,-8 3.5,-7.8 4,-6 L5.8,-6.6 C6.8,-6.4 7,-5 6,-4.4 L4.6,-4 C4.6,-2.6 3.6,-2 2.6,-2 Z',
          s: 'M-3.5,-2 L-3.5,0 M2,-2 L2,0' },
};
const ORDER = ['deer', 'child', 'sheep', 'fir'];

function figure(parent, kind, fill, stroke) {
  const g = el(parent, 'g');
  el(g, 'path', { d: FIG[kind].d, fill, stroke: stroke || 'none', 'stroke-width': .4, 'stroke-linejoin': 'round' });
  if (FIG[kind].s) el(g, 'path', { d: FIG[kind].s, fill: 'none', stroke: stroke || fill, 'stroke-width': .8, 'stroke-linecap': 'round' });
  return g;
}

export function createCarousel(layer, audio) {
  // 影子层：贴在护墙板上，被花盆挡住
  const defs = el(layer, 'defs');
  const cp = el(defs, 'clipPath', { id: 'wallclip' });
  el(cp, 'path', { d: 'M40,622 L350,622 L350,712 L40,712 Z M152,618 L238,618 L232,712 L158,712 Z', 'clip-rule': 'evenodd' });
  const blur = el(defs, 'filter', { id: 'shblur', x: '-20%', y: '-20%', width: '140%', height: '140%' });
  el(blur, 'feGaussianBlur', { stdDeviation: .9 });
  const wall = el(layer, 'g', { 'clip-path': 'url(#wallclip)' });
  const shadowG = el(wall, 'g', { filter: 'url(#shblur)' });
  const shadows = ORDER.map(k => { const o = el(shadowG, 'g', { opacity: 0 }); figure(o, k, '#020305'); return o; });

  // 塔本体
  const root = el(layer, 'g', { opacity: 0 });
  const back = el(root, 'g');      // 转到背后的人偶（在立柱后面）
  el(root, 'path', { d: `M${CX},712 L${CX},630`, stroke: GD, 'stroke-width': 1.6 });
  el(root, 'path', { d: `M${CX - 9},630 L${CX + 9},630`, stroke: G, 'stroke-width': .8 });
  el(root, 'path', { d: `M${CX},630 L${CX},624`, stroke: G, 'stroke-width': .8 });
  el(root, 'path', { d: `M${CX},617 L${CX + 1.4},621.6 L${CX + 4},622.6 L${CX + 1.4},623.6 L${CX},628 L${CX - 1.4},623.6 L${CX - 4},622.6 L${CX - 1.4},621.6 Z`, fill: GL });
  const blades = Array.from({ length: 6 }, () => el(root, 'path', { fill: G, stroke: GD, 'stroke-width': .3 }));
  el(root, 'ellipse', { cx: CX, cy: PLATE, rx: R + 6, ry: 3.4, fill: '#1a120a', stroke: G, 'stroke-width': .9 });
  const front = el(root, 'g');
  // 底座与三支蜡烛
  el(root, 'path', { d: `M${CX - 27},712 L${CX + 27},712 L${CX + 24},707 L${CX - 24},707 Z`, fill: '#1a120a', stroke: G, 'stroke-width': .9 });
  const wicks = [[-18, 707], [0, 709], [18, 707]];
  wicks.forEach(([dx, y]) => el(root, 'rect', { x: CX + dx - 1.4, y: y - 9, width: 2.8, height: 9, fill: '#e9dcc0' }));
  const flames = wicks.map(([dx, y]) => el(root, 'path', { d: 'M0,-5 C1.6,-2.4 1.4,.8 0,1.4 C-1.4,.8 -1.6,-2.4 0,-5 Z', fill: '#ffe7b0', opacity: 0, transform: `translate(${CX + dx},${y - 10})` }));

  const figs = ORDER.map(k => ({ kind: k, g: figure(front, k, G, GL) }));

  // 跳出窗外的那只鹿
  const freeG = el(layer, 'g', { opacity: 0 });
  const freeBody = figure(freeG, 'deer', G, GL);

  let on = false, level = 0, speed = 0, ang = 0, blade = 0, turned = 0;
  let free = null;          // 鹿影脱出的动画状态
  return {
    get on() { return on; },
    get level() { return level; },
    get freed() { return !!free; },
    light() {
      if (on) return;
      on = true;
      audio.wick(1);
    },
    /** 给画面加的光源 */
    lightSource(flick) { return level > 0 ? [CX, LIGHT_Y - 4, 120, .55 * level * (.85 + .15 * flick)] : null; },
    update(dt, t, vis, wallVis) {
      if (on) level = Math.min(1, level + dt / .8);
      // 热气慢慢把扇叶推起来
      const target = on ? .95 : 0;
      speed += (target - speed) * dt * .22;
      ang += speed * dt; blade += speed * 2.4 * dt; turned += speed * dt;
      root.setAttribute('opacity', Math.min(1, vis * 1.1 + level * .55).toFixed(3));
      flames.forEach((f, i) => {
        const fl = .9 + .1 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i);
        f.setAttribute('opacity', level.toFixed(3));
        f.setAttribute('transform', `translate(${CX + wicks[i][0]},${wicks[i][1] - 10}) scale(${(.9 + .1 * fl).toFixed(3)},${(level * fl).toFixed(3)})`);
      });
      // 扇叶：从侧面看，转到前面的亮、后面的暗
      blades.forEach((b, k) => {
        const a = blade + k * Math.PI / 3, s = Math.sin(a), c = Math.cos(a);
        const x1 = CX + 3 * s, x2 = CX + 22 * s, y1 = 630 + 1.2 * c, y2 = 630 + 3.5 * c;
        b.setAttribute('d', `M${x1.toFixed(2)},${(y1 - .6).toFixed(2)} L${x2.toFixed(2)},${(y2 - 2.6).toFixed(2)} L${x2.toFixed(2)},${(y2 + .8).toFixed(2)} L${x1.toFixed(2)},${(y1 + .6).toFixed(2)} Z`);
        b.setAttribute('opacity', (.45 + .55 * (c * .5 + .5)).toFixed(3));
      });
      // 人偶：前半圈在立柱前，后半圈在后；侧着的时候变窄
      figs.forEach((f, i) => {
        const a = ang + i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
        const x = CX + R * s, y = PLATE - .5 + 2.6 * c;
        const sx = Math.sign(c || 1) * Math.max(.18, Math.abs(c));
        const parent = c > 0 ? front : back;
        if (f.g.parentNode !== parent) parent.appendChild(f.g);
        f.g.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${sx.toFixed(3)},1)`);
        f.g.setAttribute('opacity', (c > 0 ? 1 : .55).toFixed(2));
        // 影子：人偶在背后（朝墙）时才有；放大倍数 = 墙距 / 人偶离灯的深度
        const sh = shadows[i];
        const behind = -c;
        if (behind < .12 || (f.kind === 'deer' && free) || level <= 0) { sh.setAttribute('opacity', 0); return; }
        const m = Math.min(5, WALL / (R * behind));
        const sxs = CX + R * s * m;
        const op = .85 * Math.max(wallVis, .45 * level) * smooth(.12, .4, behind) * (1 - smooth(3.4, 5, m));
        sh.setAttribute('opacity', op.toFixed(3));
        sh.setAttribute('transform', `translate(${sxs.toFixed(2)},${(LIGHT_Y + (PLATE - LIGHT_Y) * m).toFixed(2)}) scale(${(sx * m).toFixed(3)},${m.toFixed(3)})`);
        // 转够几圈、转稳了：鹿的影子在正后方时脱出
        if (f.kind === 'deer' && !free && turned > Math.PI * 2 * 2.6 && speed > .8 && behind > .97) {
          free = { u: 0, x0: sxs, y0: LIGHT_Y + (PLATE - LIGHT_Y) * m, m0: m };
          sh.setAttribute('opacity', 0);
          [2, 3, 4, 6].forEach((n, j) => audio.pluck(n, .55, j * .16));
        }
      });
      // 脱出的鹿：三跳，跳上窗外的雪坡，变小、变成金色，留在那里
      if (free) {
        free.u = Math.min(1, free.u + dt / 2.6);
        const u = free.u, e = u * u * (3 - 2 * u);
        const x = free.x0 + (DEER_HOME.x - free.x0) * e;
        const yb = free.y0 + (DEER_HOME.y - free.y0) * e;
        const hopH = 26 * (1 - u * .6);
        const y = yb - Math.abs(Math.sin(u * Math.PI * 3)) * hopH;
        const m = free.m0 + (.85 - free.m0) * e;
        freeG.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${(-m).toFixed(3)},${m.toFixed(3)})`);
        freeG.setAttribute('opacity', Math.min(1, u * 4).toFixed(3));
        freeBody.setAttribute('opacity', (.55 + .45 * smooth(.3, .9, u)).toFixed(3));
      }
    },
  };
}
