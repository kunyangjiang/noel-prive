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

/** 蜡烛火苗 */
export function createCandleFlames(svg, candles) {
  const g = el(svg, 'g');
  return candles.map(c => {
    const fg = el(g, 'g', { transform: `translate(${c.x},${c.y - c.h - 2.6})` });
    const halo = el(fg, 'ellipse', { cx: 0, cy: -2, rx: 3.2, ry: 5, fill: '#f3c77a', opacity: 0 });
    const f = el(fg, 'path', { d: FLAME, fill: '#fff2d0', opacity: 0 });
    return {
      update(level, flick) {
        const s = .5 * level * (.9 + .2 * flick);
        f.setAttribute('transform', `scale(${(s * 1.05).toFixed(3)},${s.toFixed(3)}) translate(0,-1)`);
        f.setAttribute('opacity', Math.min(1, level * 1.5).toFixed(3));
        halo.setAttribute('opacity', (level * .55).toFixed(3));
      },
    };
  });
}
