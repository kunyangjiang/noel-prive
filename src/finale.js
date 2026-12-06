// 第三乐章后半：画框作为两扇门向两侧打开；门后，之前被光显影过的每一点浮在原处，
// 然后流动、拼成一个大八芒星（顶星的放大），外围一圈环。最后进入自由模式：手指拨动光点。
import { lightPoints, PLAQUE_STROKES, STAR } from './art/scene.js';
import { WINDOW_PATH } from './art/palette.js';

const C = { x: 195, y: 372 };      // 图形中心（设计坐标）
const R = 132;                     // 星尖半径
const COLORS = ['#e3c77c', '#c9a24e', '#a8843a', '#c4492f', '#fff0c8'];

/* ---------- 目标图形 ---------- */
function samplePolyline(pts, n, closed) {
  const P = closed ? [...pts, pts[0]] : pts, cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum[cum.length - 1], out = [];
  for (let k = 0; k < n; k++) {
    const d = (k + .5) / n * L;
    let i = 1; while (cum[i] < d) i++;
    const u = (d - cum[i - 1]) / (cum[i] - cum[i - 1]);
    out.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]);
  }
  return out;
}
function figureTargets(n) {
  // 八芒：上下左右四长，斜向四短；尖与尖之间收成细腰
  const tips = [], outline = [];
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 4, L = k % 2 ? R * .6 : R;
    tips.push([C.x + Math.cos(a) * L, C.y + Math.sin(a) * L]);
    const aw = a + Math.PI / 8, rw = R * .33;
    outline.push([C.x + Math.cos(a) * L, C.y + Math.sin(a) * L], [C.x + Math.cos(aw) * rw, C.y + Math.sin(aw) * rw]);
  }
  const nRing = Math.round(n * .26), nSpoke = Math.round(n * .1), nOut = n - 8 - nRing - nSpoke;
  const ring = [];
  for (let i = 0; i < nRing; i++) { const a = i / nRing * Math.PI * 2; ring.push([C.x + Math.cos(a) * R * 1.16, C.y + Math.sin(a) * R * 1.16]); }
  const spokes = [];
  for (let i = 0; i < nSpoke; i++) {
    const k = i % 8, f = .18 + .7 * (Math.floor(i / 8) + .5) / Math.ceil(nSpoke / 8);
    spokes.push([C.x + (tips[k][0] - C.x) * f, C.y + (tips[k][1] - C.y) * f]);
  }
  return { tips, rest: [...samplePolyline(outline, nOut, true), ...ring, ...spokes] };
}

export function createFinale(stage, audio) {
  // 门
  const doors = document.createElement('div'); doors.id = 'doors';
  const mk = side => {
    const d = document.createElement('div'); d.className = 'door ' + side;
    const c = document.createElement('canvas');
    const sh = document.createElement('div'); sh.className = 'shade';
    d.append(c, sh); doors.appendChild(d);
    return { d, c, sh };
  };
  const L = mk('l'), Rt = mk('r');
  // 门后
  const cv = document.createElement('canvas'); cv.id = 'finale';
  stage.prepend(cv);
  stage.appendChild(doors);
  const ctx = cv.getContext('2d');

  let view = null, sx = 1, active = false, t0 = 0, formed = false, finger = null, lastPluck = 0;
  let parts = [];
  const arch = new Path2D(WINDOW_PATH);
  const plaque = PLAQUE_STROKES.map(([d, w]) => [new Path2D(d), w]);

  // 光点贴图（只给大光点用，'lighter' 叠加）
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
  { const g = sprite.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(.25, 'rgba(243,199,122,.35)'); gr.addColorStop(1, 'rgba(243,199,122,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }

  function build() {
    // 蜡烛与星坠在终章里是普通光点：大光晕只留给八个星尖，图形才读得清
    const src = lightPoints().map(p => (p.s >= 2.4 && !p.tip ? { ...p, s: 1.7 } : p));
    const tipsSrc = src.filter(p => p.tip), others = src.filter(p => !p.tip);
    const { tips, rest } = figureTargets(src.length);
    // 按绕中心的角度排序后一一对应，流动时不互相穿插
    const ang = (x, y) => Math.atan2(y - C.y, x - C.x);
    others.sort((a, b) => ang(a.x, a.y) - ang(b.x, b.y));
    rest.sort((a, b) => ang(a[0], a[1]) - ang(b[0], b[1]));
    // 星尖：顶星去最上面的尖，七颗草编星按顺时针（从正上方起算）依次占其余七个尖
    const fromTop = p => ((ang(p.x, p.y) + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const isStar = p => p.x === STAR.x && p.y === STAR.y;
    const tipOrder = [...tipsSrc].sort((a, b) => (isStar(a) ? -1 : isStar(b) ? 1 : fromTop(a) - fromTop(b)));
    parts = [
      ...tipOrder.map((p, i) => ({ ...p, tx: tips[i][0], ty: tips[i][1] })),
      ...others.map((p, i) => ({ ...p, tx: rest[i][0], ty: rest[i][1] })),
    ].map(p => {
      const a0 = ang(p.x, p.y), a1 = ang(p.tx, p.ty);
      return {
        ...p, x0: p.x, y0: p.y, ox: 0, oy: 0, glow: 0,
        delay: .15 + ((a0 + Math.PI) / (Math.PI * 2)) * 1.3 + Math.random() * .25,
        swirl: (Math.random() < .5 ? -1 : 1) * (40 + Math.random() * 50),
        ph: Math.random() * 10,
        dA: a1 - a0,
      };
    });
  }

  function layout(v, pw, ph) {
    view = v; cv.width = pw; cv.height = ph; sx = pw / v.w;
    [L, Rt].forEach(({ c }) => { c.width = pw; c.height = ph; });
  }

  /** snapshot：一张和画面同尺寸的画布（门上的画） */
  let figure = true, reverse = false, onDone = null, onOpen = null;
  function open(snapshot, opts = {}) {
    figure = opts.figure !== false; reverse = !!opts.reverse; onDone = opts.onDone || null; onOpen = opts.onOpen || null;
    doors.style.transition = ''; doors.style.opacity = '1';
    [L, Rt].forEach(({ c }) => c.getContext('2d').drawImage(snapshot, 0, 0, c.width, c.height));
    build();
    cv.style.display = figure ? 'block' : 'none'; doors.style.display = 'block';
    active = true; t0 = performance.now() / 1000;
    audio.open();
  }

  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const toPx = (x, y) => [(x - view.x) * sx, (y - view.y) * sx];

  function frame(t) {
    if (!active) return;
    const e = t - t0;
    // 门：先松开一点（0.25 秒），再向两侧打开
    const p = ease(Math.min(1, Math.max(0, (e - .1) / 2.6)));
    const ajar = Math.min(1, e / .25) * 2.5;
    const ang = reverse ? (1 - p) * 84 : Math.max(ajar, p * 84);
    L.d.style.transform = `rotateY(${-ang}deg)`;
    Rt.d.style.transform = `rotateY(${ang}deg)`;
    L.sh.style.opacity = Rt.sh.style.opacity = ((reverse ? 1 - p : p) * .7).toFixed(3);
    if (reverse) { if (p >= 1 && onDone) { const f = onDone; onDone = null; f(); } return; }   // 门合上：交回给窗
    if (p >= 1 && doors.style.opacity !== '0') { doors.style.transition = 'opacity 1.6s'; doors.style.opacity = '0'; }
    if (p >= 1 && onOpen) { const f = onOpen; onOpen = null; f(); }   // 门完全打开
    if (p >= 1 && onDone && e > 4.4) { const f = onDone; onDone = null; f(); }
    if (!figure) return;

    // 门后的夜
    const W = cv.width, H = cv.height;
    const bg = ctx.createRadialGradient(W / 2, H * .44, 0, W / 2, H * .44, H * .75);
    bg.addColorStop(0, '#0d2331'); bg.addColorStop(.55, '#08141e'); bg.addColorStop(1, '#04080c');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // 窗的轮廓留在原处，很淡：画走了，形还在
    ctx.save(); ctx.setTransform(sx, 0, 0, sx, -view.x * sx, -view.y * sx);
    ctx.strokeStyle = 'rgba(201,162,78,.16)'; ctx.lineWidth = 1; ctx.stroke(arch);
    // NOËL：门打开后它留在门后，慢慢显出来
    const pl = Math.min(1, Math.max(0, (e - 5.5) / 2.5));
    if (pl > 0) {
      ctx.strokeStyle = `rgba(227,199,124,${(.85 * pl).toFixed(3)})`; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
      plaque.forEach(([path, w]) => { ctx.lineWidth = w; ctx.stroke(path); });
      ctx.fillStyle = `rgba(227,199,124,${(.85 * pl).toFixed(3)})`;
      ctx.fillRect(213.5, 765, 3.4, 3.4); ctx.fillRect(221.5, 765, 3.4, 3.4);
    }
    ctx.restore();

    // 光点
    const appear = Math.min(1, Math.max(0, (e - .2) / 1.2));
    const hoverEnd = 2.6, travel = 2.8;
    const rot = formed ? (e - 9) * .03 : 0, breathe = 1 + .018 * Math.sin(t * .8);
    let allHome = true;
    for (const q of parts) {
      const k = Math.min(1, Math.max(0, (e - hoverEnd - q.delay) / travel));
      if (k < 1) allHome = false;
      const ke = ease(k);
      // 浮在原处时轻轻往上飘一点
      const drift = Math.min(e, hoverEnd + q.delay) * 2.2;
      const sxp = q.x0 + Math.sin(t * .9 + q.ph) * 1.2, syp = q.y0 - drift;
      // 目标：随整个图形缓慢旋转、呼吸
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const dx = (q.tx - C.x) * breathe, dy = (q.ty - C.y) * breathe;
      const txp = C.x + dx * cr - dy * sr, typ = C.y + dx * sr + dy * cr;
      // 路径：直线插值 + 一段垂直方向的弧（漩涡感）
      const mx = (sxp + txp) / 2, my = (syp + typ) / 2;
      const nx = -(typ - syp), ny = txp - sxp, nl = Math.hypot(nx, ny) || 1;
      const bend = Math.sin(Math.PI * ke) * q.swirl;
      let x = sxp + (txp - sxp) * ke + nx / nl * bend, y = syp + (typ - syp) * ke + ny / nl * bend;
      // 手指拨动
      if (finger && formed) {
        const fx = x + q.ox - finger.x, fy = y + q.oy - finger.y, d = Math.hypot(fx, fy);
        if (d < 54) { const push = (1 - d / 54) * 9; q.ox += fx / (d || 1) * push * .3; q.oy += fy / (d || 1) * push * .3; q.glow = 1; }
      }
      q.ox *= .9; q.oy *= .9; q.glow *= .96;
      x += q.ox; y += q.oy;
      q.cx = x; q.cy = y;

      const a = appear * (k > 0 && k < 1 ? 1 : .92 + .08 * Math.sin(t * 1.7 + q.ph));
      const [px, py] = toPx(x, y), s = q.s * sx * (1 + .6 * q.glow + (k > 0 && k < 1 ? .25 : 0));
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      ctx.fillStyle = COLORS[q.c];
      ctx.beginPath(); ctx.moveTo(px, py - s); ctx.lineTo(px + s, py); ctx.lineTo(px, py + s); ctx.lineTo(px - s, py); ctx.closePath(); ctx.fill();
      if (q.s >= 2.4 || q.glow > .05) {
        const gs = (q.tip ? 22 : q.s >= 2.4 ? 14 : 8) * sx * (1 + q.glow * .5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * (q.s >= 2.4 ? .8 : q.glow * .6);
        ctx.drawImage(sprite, px - gs, py - gs, gs * 2, gs * 2);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (allHome && !formed && e > hoverEnd + 1) { formed = true; audio.swell(); audio.setLevel(3); }
  }

  return {
    get active() { return active; },
    get formed() { return formed; },
    layout, open, frame,
    reset() {                       // 整条旅程里门要开合两次：用完收起来
      active = false; formed = false; finger = null; onDone = null;
      doors.style.display = 'none'; doors.style.transition = ''; doors.style.opacity = '1';
      L.d.style.transform = Rt.d.style.transform = ''; cv.style.display = 'none';
    },
    pointer(x, y) {
      if (!formed) return;
      const now = performance.now();
      if (finger && now - lastPluck > 140) {
        // 手指划过光点时，按它在图形上的角度给一个柔和的拨音
        const hit = parts.find(q => Math.hypot(q.cx - x, q.cy - y) < 10);
        if (hit) {
          const a = (Math.atan2(hit.cy - C.y, hit.cx - C.x) + Math.PI) / (Math.PI * 2);
          audio.pluck(Math.floor(a * 7) % 7, .55);
          lastPluck = now;
        }
      }
      finger = { x, y };
    },
    release() { finger = null; },
  };
}
