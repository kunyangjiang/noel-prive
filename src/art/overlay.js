// 动态物件：灯笼与火苗。画在 WebGL 画面之上的 SVG 里。
import { G, GL, VERM, WINDOW_PATH } from './palette.js';

const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}
const FLAME = 'M0,-9 C3,-4 2.5,2 0,3 C-2.5,2 -3,-4 0,-9 Z';

/** 灯笼（原点 = 灯身中心） */
export function createLantern(svg) {
  const defs = el(svg, 'defs');
  const cp = el(defs, 'clipPath', { id: 'ovwin' });
  el(cp, 'path', { d: WINDOW_PATH });
  const root = el(svg, 'g', { 'clip-path': 'url(#ovwin)' });
  const g = el(root, 'g');
  const sw = el(g, 'g');           // 摆动

  el(sw, 'path', { d: 'M-4,-30 a4,4 0 1 1 8,0', fill: 'none', stroke: G, 'stroke-width': 1.4 });
  el(sw, 'path', { d: 'M-11,-20 L-6,-27 L6,-27 L11,-20 Z', fill: G });
  el(sw, 'path', { d: 'M-12,-20 L12,-20 L12,14 L-12,14 Z', fill: '#2a1a0c' });
  const glow = el(sw, 'ellipse', { cx: 0, cy: -2, rx: 7, ry: 11, fill: '#f3c77a', opacity: 0 });
  const flame = el(sw, 'path', { d: FLAME, fill: '#fff2d0', opacity: 0, transform: 'translate(0,-2)' });
  const ember = el(sw, 'circle', { cx: 0, cy: 1, r: 1.3, fill: VERM });
  [[-12,-4],[-4,4],[4,12]].forEach(([a, b]) => {
    el(sw, 'path', { d: `M${a},-20 L${b},-20 L${b},14 L${a},14 Z`, fill: 'none', stroke: G, 'stroke-width': 1.3 });
    for (let k = 0; k < 4; k++)
      el(sw, 'path', { d: `M${a},${-14+k*7} L${(a+b)/2},${-17+k*7} L${b},${-14+k*7}`, fill: 'none', stroke: G, 'stroke-width': .9 });
  });
  el(sw, 'path', { d: 'M-14,14 L14,14 L11,20 L-11,20 Z', fill: G });
  // 暗处的灯笼不该比四周亮：一层随光量变化的暗影
  const shade = el(sw, 'path', { d: 'M-4,-34 L4,-34 L6,-27 L11,-20 L12,-20 L12,14 L14,14 L11,20 L-11,20 L-14,14 L-12,14 L-12,-20 L-11,-20 L-6,-27 Z', fill: '#05080b', opacity: .62 });

  return {
    update({ x, y, swing, lit, flick, hint }) {
      g.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)})`);
      sw.setAttribute('transform', `rotate(${swing.toFixed(2)} 0 -30)`);
      shade.setAttribute('opacity', (.62 * (1 - lit)).toFixed(3));
      glow.setAttribute('opacity', (lit * (.85 + .15 * flick)).toFixed(3));
      flame.setAttribute('opacity', lit.toFixed(3));
      const sy = (.4 + .6 * lit) * (.92 + .16 * flick), sx = (.4 + .6 * lit) * (1.04 - .08 * flick);
      flame.setAttribute('transform', `translate(0,-2) scale(${sx.toFixed(3)},${sy.toFixed(3)})`);
      // 未点亮时，余烬缓慢呼吸 —— 唯一的提示
      ember.setAttribute('opacity', lit > .5 ? '1' : (.45 + .55 * hint).toFixed(3));
      ember.setAttribute('r', lit > .5 ? '1.3' : (1.1 + .9 * hint).toFixed(2));
    },
  };
}

/** 火星：沿金带跑的一粒光，带一小段尾巴 */
export function createSparkPool(svg, n = 10) {
  const g = el(svg, 'g');
  const pool = Array.from({ length: n }, () => {
    const s = el(g, 'g', { opacity: 0 });
    const trail = el(s, 'path', { fill: 'none', stroke: '#f3c77a', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .55 });
    const halo = el(s, 'circle', { r: 3.6, fill: '#f3c77a', opacity: .45 });
    const core = el(s, 'circle', { r: 1.5, fill: '#fff4d8' });
    return { s, trail, halo, core };
  });
  return {
    /** list: [{x, y, tail:[[x,y]...], a}] */
    update(list) {
      pool.forEach((p, i) => {
        const o = list[i];
        if (!o) { p.s.setAttribute('opacity', 0); return; }
        p.s.setAttribute('opacity', o.a.toFixed(3));
        p.halo.setAttribute('cx', o.x.toFixed(1)); p.halo.setAttribute('cy', o.y.toFixed(1));
        p.core.setAttribute('cx', o.x.toFixed(1)); p.core.setAttribute('cy', o.y.toFixed(1));
        p.trail.setAttribute('d', o.tail.length > 1 ? 'M' + o.tail.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L') : '');
      });
    },
  };
}

/** 被点燃的草编星 / 星坠：八芒的光，慢慢转 */
export function createTwinkles(svg, points) {
  const g = el(svg, 'g');
  return points.map(([x, y, A]) => {
    const t = el(g, 'g', { transform: `translate(${x},${y})`, opacity: 0 });
    const rot = el(t, 'g');
    el(rot, 'circle', { r: A * .9, fill: '#f3c77a', opacity: .28 });
    for (let j = 0; j < 8; j++) {
      const r = j * Math.PI / 4, L = (j % 2 ? .75 : 1.35) * A;
      el(rot, 'line', { x1: 0, y1: 0, x2: Math.cos(r) * L, y2: Math.sin(r) * L, stroke: j % 2 ? '#f3c77a' : '#fff2d0', 'stroke-width': j % 2 ? .8 : 1.1, 'stroke-linecap': 'round' });
    }
    el(rot, 'circle', { r: 1.3, fill: '#fff6e0' });
    return {
      update(level, time, ph) {
        t.setAttribute('opacity', level.toFixed(3));
        const s = (.6 + .4 * level) * (.92 + .08 * Math.sin(time * 2.1 + ph));
        rot.setAttribute('transform', `rotate(${((time * 9 + ph * 40) % 360).toFixed(1)}) scale(${s.toFixed(3)})`);
      },
    };
  });
}

/** 提示：下一个可点亮的东西轻轻闪一下（四芒小光） */
export function createGlint(svg) {
  const g = el(svg, 'g', { opacity: 0 });
  el(g, 'path', { d: 'M0,-7 L1,-1 L7,0 L1,1 L0,7 L-1,1 L-7,0 L-1,-1 Z', fill: '#fff2d0' });
  return {
    update(x, y, a, time) {
      g.setAttribute('opacity', a.toFixed(3));
      if (a > 0) g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(time * 30 % 90).toFixed(1)}) scale(${(.5 + .5 * a).toFixed(3)})`);
    },
  };
}

/**
 * 蝴蝶结（可解开）。整扇窗是一份被系好的礼物。
 * 两环大小不同、两条飘带长短不一、末端剪成燕尾——手绘，与 S1h 相同。
 */
export function createBow(svg) {
  const KX = 195, KY = 58;   // 结心
  const root = el(svg, 'g');
  const f = { fill: VERM, stroke: GL, 'stroke-width': 1, 'stroke-linejoin': 'round' };
  const part = (d, extra = {}, crease) => {
    const g = el(root, 'g');
    el(g, 'path', { d, ...f, ...extra });
    if (crease) el(g, 'path', { d: crease, fill: 'none', stroke: '#7a2618', 'stroke-width': 1 });
    const sh = el(g, 'path', { d, fill: '#000', opacity: .5 });       // 随环境光变暗
    return { g, sh };
  };
  const tailL = part('M191,62 C186,78 176,92 166,110 L174,107 L172,118 C182,98 190,80 196,64 Z');
  const tailR = part('M199,62 C206,74 210,86 220,98 L212,98 L218,108 C206,94 199,80 194,64 Z');
  const loopL = part('M195,58 C181,36 152,30 149,47 C147,60 170,66 195,58 Z', {}, 'M193,57 C178,46 162,43 157,48');
  const loopR = part('M195,58 C206,33 236,28 240,44 C243,58 219,65 195,58 Z', {}, 'M197,56 C209,44 226,40 233,45');
  const knot = part('M188,52 C193,49 198,49 203,52 L201,65 C197,67 193,67 190,65 Z', { fill: '#a0361f' });
  const parts = [tailL, tailR, loopL, loopR, knot];

  return {
    hit(x, y) { return x > 140 && x < 250 && y > 22 && y < 125; },
    /** light：0–1 的受光程度；u：解开的进度 0–1；pull：拉飘带时的预拉伸（0–1） */
    update(light, u, pull) {
      parts.forEach(p => p.sh.setAttribute('opacity', (1 - light).toFixed(3)));
      const e = u * u * (3 - 2 * u);
      // 两环：向外翻、收拢、淡出
      loopL.g.setAttribute('transform', `rotate(${(-38 * e).toFixed(2)} ${KX} ${KY}) translate(${KX} ${KY}) scale(${(1 - .75 * e).toFixed(3)}) translate(${-KX} ${-KY})`);
      loopR.g.setAttribute('transform', `rotate(${(42 * e).toFixed(2)} ${KX} ${KY}) translate(${KX} ${KY}) scale(${(1 - .75 * e).toFixed(3)}) translate(${-KX} ${-KY})`);
      loopL.g.setAttribute('opacity', (1 - e).toFixed(3));
      loopR.g.setAttribute('opacity', (1 - e).toFixed(3));
      knot.g.setAttribute('opacity', (1 - Math.min(1, e * 1.6)).toFixed(3));
      // 飘带：被拉长一点，然后落下去
      const fall = Math.max(0, u - .15) / .85, drop = 340 * fall * fall;
      tailL.g.setAttribute('transform', `translate(${(-14 * fall).toFixed(1)} ${(drop + pull * 10).toFixed(1)}) rotate(${(-28 * fall).toFixed(2)} 191 62)`);
      tailR.g.setAttribute('transform', `translate(${(16 * fall).toFixed(1)} ${(drop * 1.1 + pull * 12).toFixed(1)}) rotate(${(24 * fall).toFixed(2)} 199 62)`);
      tailL.g.setAttribute('opacity', (1 - fall).toFixed(3));
      tailR.g.setAttribute('opacity', (1 - fall).toFixed(3));
    },
  };
}

/** 顶星被点亮后的光：八道细长的光线，慢慢转；不是泛光 */
export function createStarGlow(svg, { x, y }) {
  const g = el(svg, 'g', { transform: `translate(${x},${y})`, opacity: 0 });
  const rot = el(g, 'g');
  for (let j = 0; j < 16; j++) {
    const r = j * Math.PI / 8, L = j % 2 ? 34 + (j % 4) * 6 : 70 + (j % 4 === 0 ? 30 : 0);
    el(rot, 'line', { x1: Math.cos(r) * 8, y1: Math.sin(r) * 8, x2: Math.cos(r) * L, y2: Math.sin(r) * L, stroke: j % 2 ? '#e3c77c' : '#fff2d0', 'stroke-width': j % 2 ? .5 : .8, opacity: j % 2 ? .35 : .55, 'stroke-linecap': 'round' });
  }
  el(g, 'circle', { r: 9, fill: '#f3c77a', opacity: .32 });
  el(g, 'circle', { r: 3.6, fill: '#fff4d8' });
  return {
    update(level, t) {
      g.setAttribute('opacity', level.toFixed(3));
      rot.setAttribute('transform', `rotate(${(t * 4 % 360).toFixed(2)}) scale(${(.7 + .3 * level).toFixed(3)})`);
    },
  };
}

/** 蜡烛火苗 */
export function createCandleFlames(svg, candles) {
  const g = el(svg, 'g');
  return candles.map(c => {
    const fg = el(g, 'g', { transform: `translate(${c.x},${c.y - c.h - 3.2})` });
    const halo = el(fg, 'ellipse', { cx: 0, cy: -2.6, rx: 4.2, ry: 6.5, fill: '#f3c77a', opacity: 0 });
    const f = el(fg, 'path', { d: FLAME, fill: '#fff2d0', opacity: 0 });
    return {
      // wait：还没点的蜡烛，烛芯上一点很淡、慢慢起伏的暖光（开场里告诉人"这是要去点的东西"）
      update(level, flick, wait = 0) {
        const s = .65 * level * (.9 + .2 * flick);
        f.setAttribute('transform', `scale(${(s * 1.05).toFixed(3)},${s.toFixed(3)}) translate(0,-1)`);
        f.setAttribute('opacity', Math.min(1, level * 1.5).toFixed(3));
        halo.setAttribute('opacity', Math.max(level * .55, wait * .42).toFixed(3));
      },
    };
  });
}
