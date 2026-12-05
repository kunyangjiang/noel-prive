// 暗处的秘密：藏在画里的小动物。它们在动态层里，但看不看得见取决于那一处有多少光。
// 小鸟：睡在枝上，被灯照到会醒；灯再凑近，它就跳到别的枝上 —— 可以追着它玩。
// 猫：坐在树右边的地上，暗处只看得见两点眼光；头跟着灯笼转，灯笼久留在它身边，它会打呼噜。
import { G, GL, GD } from './palette.js';
import { BIRD_PERCHES } from './scene.js';

const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 放在动态层最底下（灯笼之下） */
export function creatureLayer(svg) {
  const g = document.createElementNS(NS, 'g');
  svg.insertBefore(g, svg.firstChild);
  return g;
}

/* ---------- 小鸟 ---------- */
export function createBird(layer, audio) {
  const root = el(layer, 'g', { opacity: 0 });
  const flip = el(root, 'g');
  const body = el(flip, 'g');
  el(body, 'path', { d: 'M4,-9 C2,-11.5 -1.5,-11 -3,-8.5 C-6,-7.5 -9,-5 -12,-2 L-9.5,-2.5 C-7,-1 -3,0 0,-1.5 C3,-3 4.5,-5.5 4.8,-7.2 L7.5,-7.8 Z', fill: G, stroke: GL, 'stroke-width': .5, 'stroke-linejoin': 'round' });
  const wingDown = el(body, 'path', { d: 'M-5.5,-6 C-3.5,-4 -.5,-3.6 1.4,-4.4', fill: 'none', stroke: GD, 'stroke-width': .7 });
  const wingUp = el(body, 'path', { d: 'M-1,-6 C-3,-12 -7,-15.5 -11,-15 C-8.5,-12 -6,-8.5 -3.5,-5.5 Z', fill: GL, stroke: GD, 'stroke-width': .4, opacity: 0 });
  const eyeOpen = el(body, 'circle', { cx: 2.2, cy: -8.4, r: .65, fill: '#120c06' });
  const eyeShut = el(body, 'path', { d: 'M1.3,-8.3 Q2.2,-7.6 3.1,-8.3', fill: 'none', stroke: '#120c06', 'stroke-width': .5 });
  const legs = el(body, 'path', { d: 'M-1.2,-1.2 L-1.6,1.4 M.6,-1.4 L.6,1.4', stroke: GD, 'stroke-width': .6 });

  let perch = 0, x = BIRD_PERCHES[0].x, y = BIRD_PERCHES[0].y, face = 1;
  let state = 'sleep', timer = 0, hop = null, far = 0, hops = 0;
  const S = 1.15;

  function startHop(lx, ly) {
    // 往离灯笼远一点、但不太远的栖点跳
    let best = -1, score = -Infinity;
    BIRD_PERCHES.forEach((p, i) => {
      if (i === perch) return;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > 190) return;
      const s = Math.hypot(p.x - lx, p.y - ly) - d * .4 + Math.random() * 30;
      if (s > score) { score = s; best = i; }
    });
    if (best < 0) return;
    const p = BIRD_PERCHES[best];
    const d = Math.hypot(p.x - x, p.y - y);
    hop = { x0: x, y0: y, x1: p.x, y1: p.y, u: 0, dur: .38 + d / 420, h: 14 + d * .22 };
    perch = best; state = 'hop'; hops++;
    face = p.x > x ? 1 : -1;
    audio.wings(.9);
  }

  return {
    get hops() { return hops; },
    get awake() { return state !== 'sleep'; },
    x: () => x, y: () => y,
    update(dt, t, lantern, vis) {
      const d = Math.hypot(lantern.x - x, lantern.y - y);
      const near = lantern.lit > .9 && d < 78;
      if (state === 'sleep') {
        if (near) { timer += dt; if (timer > .45) { state = 'awake'; timer = 0; audio.ruffle(); } }
        else timer = 0;
      } else if (state === 'awake') {
        timer += dt;
        face = lantern.x > x ? 1 : -1;
        if (lantern.lit > .9 && d < 36 && timer > .5) startHop(lantern.x, lantern.y);
        else if (lantern.lit > .9 && d < 78 && timer > 3.2) startHop(lantern.x, lantern.y);
        far = d > 170 ? far + dt : 0;
        if (far > 9) { state = 'sleep'; timer = 0; far = 0; }
      } else if (state === 'hop') {
        hop.u = Math.min(1, hop.u + dt / hop.dur);
        const u = hop.u, e = u * u * (3 - 2 * u);
        x = hop.x0 + (hop.x1 - hop.x0) * e;
        y = hop.y0 + (hop.y1 - hop.y0) * e - Math.sin(Math.PI * u) * hop.h;
        if (u >= 1) { state = 'awake'; timer = 0; x = hop.x1; y = hop.y1; }
      }
      const flying = state === 'hop';
      const flap = flying && Math.sin(t * 52) > 0;
      wingUp.setAttribute('opacity', flap ? 1 : 0);
      wingDown.setAttribute('opacity', flap ? 0 : 1);
      legs.setAttribute('opacity', flying ? 0 : 1);
      const asleep = state === 'sleep';
      eyeOpen.setAttribute('opacity', asleep ? 0 : 1);
      eyeShut.setAttribute('opacity', asleep ? 1 : 0);
      // 睡着时缩成一团、头低；醒着时偶尔点一下头
      const bob = state === 'awake' ? Math.max(0, Math.sin(t * 3.1 + 1)) ** 6 * 1.2 : 0;
      const tilt = asleep ? 8 : (flying ? -12 : -bob * 6);
      body.setAttribute('transform', `rotate(${tilt.toFixed(1)} 0 -2) scale(${asleep ? '1.06,.9' : '1,1'})`);
      flip.setAttribute('transform', `scale(${face * S},${S})`);
      root.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)})`);
      root.setAttribute('opacity', Math.min(1, vis * 1.15 + (flying ? .25 : 0)).toFixed(3));
    },
  };
}

/* ---------- 猫 ---------- */
export const CAT = { x: 302, y: 713 };
export function createCat(layer, audio) {
  const root = el(layer, 'g', { transform: `translate(${CAT.x},${CAT.y})` });
  const ink = '#05080b';
  // 尾巴（在身后），尖端会慢慢摆
  const tail = el(root, 'path', { fill: 'none', stroke: ink, 'stroke-width': 3.2, 'stroke-linecap': 'round' });
  const tailRim = el(root, 'path', { fill: 'none', stroke: G, 'stroke-width': .6, 'stroke-linecap': 'round', opacity: 0 });
  // 坐姿的身体：背对窗外、侧脸朝树
  const bodyD = 'M-11,0 C-13.5,-6 -12.5,-15 -8,-21 C-6,-23.5 -1,-24.5 3,-22.5 C9,-19 13,-10 12.5,0 Z';
  el(root, 'path', { d: bodyD, fill: ink });
  const bodyRim = el(root, 'path', { d: 'M12.5,0 C13,-10 9,-19 3,-22.5 M-11,0 C-13.5,-6 -12.5,-15 -8,-21', fill: 'none', stroke: G, 'stroke-width': .7, opacity: 0 });
  const paws = el(root, 'path', { d: 'M-9,0 C-9,-2 -5,-2 -5,0 M-3,0 C-3,-2 1,-2 1,0', fill: 'none', stroke: GD, 'stroke-width': .6, opacity: 0 });
  // 头：绕脖子转
  const head = el(root, 'g');
  const headD = 'M-8.5,-22 C-10,-26 -10,-30 -8.6,-34.5 L-4.6,-31.2 C-1.8,-32.2 1.6,-32.2 4.4,-31.2 L8.4,-34.5 C9.8,-30 9.8,-26 8.3,-22 C5.5,-18.6 -5.5,-18.6 -8.5,-22 Z';
  el(head, 'path', { d: headD, fill: ink });
  const headRim = el(head, 'path', { d: headD, fill: 'none', stroke: G, 'stroke-width': .7, 'stroke-linejoin': 'round', opacity: 0 });
  const eyes = [-3.6, 3.6].map(ex => el(head, 'ellipse', { cx: ex, cy: -25.6, rx: 1.7, ry: 1.15, fill: '#d9e6a0', opacity: 0 }));
  const pupils = [-3.6, 3.6].map(ex => el(head, 'ellipse', { cx: ex, cy: -25.6, rx: .35, ry: 1.0, fill: '#0a0a05', opacity: 0 }));
  const whisk = el(head, 'path', { d: 'M-4,-22.6 L-12,-23.6 M-4,-22 L-11.5,-21.2 M4,-22.6 L12,-23.6 M4,-22 L11.5,-21.2', stroke: GL, 'stroke-width': .3, opacity: 0 });

  let ang = 0, blink = 0, nextBlink = 3, close = 0, purring = false, shine = 0;
  return {
    get purring() { return purring; },
    update(dt, t, lantern, vis) {
      const hx = CAT.x, hy = CAT.y - 26;
      const dx = lantern.x - hx, dy = lantern.y - hy, d = Math.hypot(dx, dy);
      const lit = lantern.lit;
      // 头跟着灯笼转（有上限、有惯性）
      const want = lit > .2 ? Math.max(-26, Math.min(26, Math.atan2(dy, Math.abs(dx) + 30) * 57 * .7 + (dx < 0 ? -8 : 8))) : 0;
      ang += (want - ang) * (1 - Math.exp(-dt * 4));
      // 眨眼
      nextBlink -= dt;
      if (nextBlink < 0) { blink = .14; nextBlink = 2.5 + Math.random() * 4; }
      blink = Math.max(0, blink - dt);
      // 灯笼久留身边：眯眼、打呼噜
      close = d < 64 && lit > .9 ? close + dt : Math.max(0, close - dt * 2);
      const content = smooth(1.2, 2.6, close);
      if (!purring && close > 1.4) { purring = true; audio.purr(true); }
      if (purring && close < .3) { purring = false; audio.purr(false); }
      const ry = (blink > 0 ? .12 : 1.15 * (1 - .75 * content));
      eyes.forEach(e => e.setAttribute('ry', ry.toFixed(2)));
      pupils.forEach(p => p.setAttribute('ry', Math.min(1, ry * .9).toFixed(2)));
      // 眼光：灯笼在它面前就会反光，暗处也看得见 —— 这是唯一的线索
      const s = lit * smooth(300, 70, d) * (blink > 0 ? 0 : 1);
      shine += (s - shine) * (1 - Math.exp(-dt * 8));
      eyes.forEach(e => e.setAttribute('opacity', Math.min(1, shine * .9 + vis * .5).toFixed(3)));
      pupils.forEach(p => p.setAttribute('opacity', (vis * .9).toFixed(3)));
      head.setAttribute('transform', `rotate(${(ang + content * 6).toFixed(2)} 0 -20)`);
      // 尾巴：慢摆；呼噜时几乎不动
      const sw = Math.sin(t * (purring ? .6 : 1.3)) * (purring ? 2 : 5) + Math.sin(t * 2.7) * 1.5;
      const td = `M10,-2 C20,-1 23,-8 ${(20 + sw * .5).toFixed(1)},${(-15 - Math.abs(sw) * .2).toFixed(1)} S${(14 + sw).toFixed(1)},-22 ${(16 + sw * 1.4).toFixed(1)},-25`;
      tail.setAttribute('d', td); tailRim.setAttribute('d', td);
      const rim = Math.min(1, vis * 1.2).toFixed(3);
      [tailRim, bodyRim, headRim, paws].forEach(e => e.setAttribute('opacity', rim));
      whisk.setAttribute('opacity', (vis * .7).toFixed(3));
    },
  };
}
