// 星图：仰望冰湖上空，三组暗着的星座 —— 小鸟、猫、鹿（窗前遇见过的三个）。
// 手指从亮着的星划向下一颗，金线就连上；一组连完，那只动物用窗前那种金色线描活过来。
// 坐标用设计坐标（390×844），按屏幕等比放进来；画在 3D 天空之上的一张 2D 画布里。
const W = 390, H = 844;
const GOLD = '#e3c77c';

// 把窗前用过的剪影路径（局部坐标）放到天上：x = ox + px*s, y = oy + py*s
const place = (ox, oy, s) => ([x, y]) => [ox + x * s, oy + y * s];

const BIRD = 'M4,-9 C2,-11.5 -1.5,-11 -3,-8.5 C-6,-7.5 -9,-5 -12,-2 L-9.5,-2.5 C-7,-1 -3,0 0,-1.5 C3,-3 4.5,-5.5 4.8,-7.2 L7.5,-7.8 Z';
const BIRD_WING = 'M-5.5,-6 C-3.5,-4 -.5,-3.6 1.4,-4.4';
const BIRD_WING_UP = 'M-1,-6 C-3,-12 -7,-15.5 -11,-15 C-8.5,-12 -6,-8.5 -3.5,-5.5';
const CAT_BODY = 'M-11,0 C-13.5,-6 -12.5,-15 -8,-21 C-6,-23.5 -1,-24.5 3,-22.5 C9,-19 13,-10 12.5,0 Z';
const CAT_HEAD = 'M-8.5,-22 C-10,-26 -10,-30 -8.6,-34.5 L-4.6,-31.2 C-1.8,-32.2 1.6,-32.2 4.4,-31.2 L8.4,-34.5 C9.8,-30 9.8,-26 8.3,-22 C5.5,-18.6 -5.5,-18.6 -8.5,-22 Z';
const DEER = 'M-6,0 L-5.4,-5 C-6.5,-5.5 -7,-6.6 -6.6,-7.6 C-4,-8.6 1,-8.6 3.6,-7.8 L5.6,-11.6 L6.8,-11.8 L8,-10.4 L6.6,-9.8 L5.2,-6.8 C5.4,-6 4.8,-5.2 4.2,-5 L4.6,0 L3.6,0 L3.2,-4.6 L-3.8,-4.6 L-4.4,0 Z';
const DEER_ANT = 'M6.2,-11.7 L5.4,-14.8 M5.8,-13.3 L4.2,-14.2 M6.9,-11.8 L8.6,-14.5 M7.8,-13.2 L9.6,-13.4';

const FIGS = [
  { name: 'bird', o: [150, 215], s: 7.2,
    stars: [[-12, -2], [-3, -8.5], [2, -10.3], [7.5, -7.8], [4.8, -7.2], [0, -1.5]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
  { name: 'cat', o: [282, 492], s: 4.1,
    stars: [[-11, 0], [-9.5, -26], [-8.6, -34.5], [8.4, -34.5], [9, -19], [12.5, 0], [17, -25]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [5, 6]] },
  { name: 'deer', o: [176, 772], s: 11,
    stars: [[-4.4, 0], [-6.6, -7.6], [3.6, -7.8], [4.6, 0], [8, -10.4], [5.4, -14.8], [8.6, -14.5]],
    edges: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [4, 6]] },
];

export function createConstellations(host, audio, { onComplete } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'scene3d';
  cv.style.pointerEvents = 'none'; cv.style.zIndex = '3';
  host.appendChild(cv);
  const g = cv.getContext('2d');
  let dpr = 1, sc = 1, ox = 0, oy = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    sc = Math.min(innerWidth / W, innerHeight / H);
    ox = (innerWidth - W * sc) / 2; oy = (innerHeight - H * sc) / 2;
  }
  resize(); addEventListener('resize', resize);
  const toDesign = (x, y) => [(x - ox) / sc, (y - oy) / sc];

  const figs = FIGS.map(f => {
    const P = place(f.o[0], f.o[1], f.s);
    return {
      ...f, P, pts: f.stars.map(P),
      lit: f.stars.map((_, i) => i === f.edges[0][0] ? 1 : 0),
      draw: f.edges.map(() => 0),          // 每条线画到了几成
      step: 0, done: false, doneT: 0, art: 0,
      seed: Math.random() * 10,
    };
  });
  let cur = 0, finger = null, trail = [], idle = 0, time = 0, fade = 1, finished = false, note = 0;
  let appear = 0;                           // 星图整体渐显

  function connect(f) {
    const [a, b] = f.edges[f.step];
    f.lit[b] = 1; f.step++; idle = 0;
    audio.pluck(note % 7, .5 + .15 * (note % 3) / 2, 0); note++;
    if (f.step >= f.edges.length) {
      f.done = true; f.doneT = time;
      setTimeout(() => { audio.swell(); }, 300);
      if (f.name === 'deer') setTimeout(() => { finished = true; onComplete && onComplete(); }, 2600);
      else setTimeout(() => { cur++; idle = 0; }, 2200);
    }
  }

  return {
    get active() { return !finished || fade > 0; },
    pointer(x, y, down) {
      if (finished) return;
      const [dx, dy] = toDesign(x, y);
      finger = down ? [dx, dy] : null;
      if (!down) return;
      idle = 0;
      trail.push([dx, dy, time]);
      const f = figs[cur];
      if (!f || f.done) return;
      const [, b] = f.edges[f.step];
      const [bx, by] = f.pts[b];
      if (Math.hypot(dx - bx, dy - by) < 34) connect(f);
    },
    /** 调试：一口气连完 */
    autoplay() {
      const id = setInterval(() => { const f = figs[cur]; if (!f) { clearInterval(id); return; } if (!f.done) connect(f); }, 260);
    },
    frame(dt, t) {
      time = t; idle += dt;
      appear = Math.min(1, appear + dt / 2.5);
      if (finished) fade = Math.max(0, fade - dt / 3.5);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
      g.globalAlpha = fade * appear;
      g.lineCap = 'round'; g.lineJoin = 'round';

      figs.forEach((f, fi) => {
        const focus = fi === cur ? 1 : fi < cur ? .55 : .28;
        // 连线：画出来的那一下有个生长
        f.edges.forEach(([a, b], k) => {
          if (k >= f.step) return;
          f.draw[k] = Math.min(1, f.draw[k] + dt / .32);
          const [x1, y1] = f.pts[a], [x2, y2] = f.pts[b];
          const u = f.draw[k];
          g.strokeStyle = GOLD; g.lineWidth = 1.1;
          g.shadowColor = 'rgba(240,200,120,.8)'; g.shadowBlur = 6;
          g.globalAlpha = fade * appear * (.55 + .25 * focus) * (f.done ? 1 - .5 * f.art : 1);
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + (x2 - x1) * u, y1 + (y2 - y1) * u); g.stroke();
        });
        // 提示：闲了一会儿，下一笔用虚线轻轻画出来
        if (fi === cur && !f.done && idle > 3) {
          const [a, b] = f.edges[f.step];
          const [x1, y1] = f.pts[a], [x2, y2] = f.pts[b];
          g.setLineDash([2, 5]); g.lineDashOffset = -t * 10;
          g.strokeStyle = GOLD; g.lineWidth = .8; g.shadowBlur = 0;
          g.globalAlpha = fade * Math.min(.45, (idle - 3) * .3);
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
          g.setLineDash([]);
        }
        // 星
        f.pts.forEach(([x, y], i) => {
          const isNext = fi === cur && !f.done && f.edges[f.step][1] === i;
          const tw = .8 + .2 * Math.sin(t * 2.3 + i * 1.7 + f.seed);
          let a = f.lit[i] ? 1 : (.5 + .15 * tw) * (.4 + .6 * focus);
          let r = f.lit[i] ? 2.6 : 1.9;
          if (isNext) { const p = .5 + .5 * Math.sin(t * 3); a = .55 + .4 * p; r = 1.9 + .9 * p; }
          g.globalAlpha = fade * appear * a;
          const gr = g.createRadialGradient(x, y, 0, x, y, r * 4.5);
          gr.addColorStop(0, f.lit[i] ? 'rgba(255,240,205,1)' : 'rgba(215,225,255,1)');
          gr.addColorStop(.18, f.lit[i] ? 'rgba(240,200,130,.55)' : 'rgba(170,190,240,.35)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.shadowBlur = 0; g.fillStyle = gr;
          g.beginPath(); g.arc(x, y, r * 4.5, 0, 7); g.fill();
        });
        // 连完：金色线描的动物显现，然后动起来
        if (f.done) {
          const e = time - f.doneT;
          f.art = Math.min(1, e / 1.2);
          g.save();
          let [x0, y0] = f.o, s = f.s, alpha = f.art;
          if (f.name === 'bird' && e > 1.6) {           // 扑翅飞走
            const u = Math.min(1, (e - 1.6) / 2.2);
            x0 -= u * 120; y0 -= u * 160 + Math.sin(u * 12) * 6; s *= 1 - .5 * u; alpha *= 1 - u;
          }
          if (f.name === 'deer' && e > 1.4) {           // 从天上奔下去
            const u = Math.min(1, (e - 1.4) / 3.2);
            x0 += u * 60; y0 += u * 300 - Math.abs(Math.sin(u * Math.PI * 3)) * 40; s *= 1 + .4 * u; alpha *= 1 - u * u;
          }
          g.translate(x0, y0); g.scale(s, s);
          g.globalAlpha = fade * alpha;
          g.strokeStyle = GOLD; g.lineWidth = 1.3 / s;
          g.shadowColor = 'rgba(240,200,120,.9)'; g.shadowBlur = 10;
          if (f.name === 'bird') {
            g.stroke(new Path2D(BIRD));
            const flap = e > 1.6 && Math.sin(e * 22) > 0;
            g.stroke(new Path2D(flap ? BIRD_WING_UP : BIRD_WING));
          } else if (f.name === 'cat') {
            g.stroke(new Path2D(CAT_BODY));
            g.save(); g.translate(0, -20); g.rotate(Math.sin(e * 1.3) * .06); g.translate(0, 20);
            g.stroke(new Path2D(CAT_HEAD));
            const blink = (e % 3.2) < .14;
            g.fillStyle = '#f3e7b0';
            if (!blink) [-3.6, 3.6].forEach(ex => { g.beginPath(); g.ellipse(ex, -25.6, .75, .5, 0, 0, 7); g.fill(); });
            g.restore();
            const sw = Math.sin(e * 1.4) * 4;
            g.stroke(new Path2D(`M10,-2 C20,-1 23,-8 ${20 + sw * .5},-15 S${14 + sw},-22 ${16 + sw * 1.4},-25`));
          } else {
            const run = e > 1.4;
            g.save(); if (run) g.rotate(Math.sin(e * 9) * .08);
            g.stroke(new Path2D(DEER)); g.stroke(new Path2D(DEER_ANT));
            g.restore();
          }
          g.restore();
        }
      });
      // 手指划过的一小段光尾
      trail = trail.filter(p => t - p[2] < .35);
      if (trail.length > 1) {
        g.shadowBlur = 8; g.shadowColor = 'rgba(240,200,120,.8)';
        for (let i = 1; i < trail.length; i++) {
          const k = 1 - (t - trail[i][2]) / .35;
          g.globalAlpha = fade * k * .6; g.strokeStyle = '#fff1cf'; g.lineWidth = 1.6 * k;
          g.beginPath(); g.moveTo(trail[i - 1][0], trail[i - 1][1]); g.lineTo(trail[i][0], trail[i][1]); g.stroke();
        }
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
      if (!this.active && cv.parentNode) cv.remove();
    },
    dispose() { removeEventListener('resize', resize); cv.remove(); },
  };
}
