// 灰盒公用小工具：数学、碰撞、绘制
export const W = 390, H = 844;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const approach = (v, target, rate, dt) => v + (target - v) * (1 - Math.exp(-rate * dt));

/** 线段 p→q 与线段 a→b 是否相交 */
export function segHit(px, py, qx, qy, ax, ay, bx, by) {
  const d = (qx - px) * (by - ay) - (qy - py) * (bx - ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((ax - px) * (by - ay) - (ay - py) * (bx - ax)) / d;
  const u = ((ax - px) * (qy - py) - (ay - py) * (qx - px)) / d;
  return t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1;
}
/** 线段与多边形（点数组 [[x,y],...]）的边是否相交 */
export function segPoly(px, py, qx, qy, poly) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (segHit(px, py, qx, qy, a[0], a[1], b[0], b[1])) return true;
  }
  return false;
}
export const rectPoly = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export function glow(g, x, y, r, color, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color.replace('A', a));
  gr.addColorStop(1, color.replace('A', 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
export function poly(g, pts, fill, stroke, lw = 1) {
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
export function circle(g, x, y, r, fill, stroke, lw = 1) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}

/** 灯笼：金色的小灯，带光晕；lit=0 时是熄灭的 */
export function drawLantern(g, x, y, t, lit = 1, tint = '255,200,120') {
  if (lit > 0) glow(g, x, y, 70, `rgba(${tint},A)`, .35 * lit);
  g.strokeStyle = '#8a7444'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x, y - 20); g.stroke();
  poly(g, [[x - 8, y - 12], [x + 8, y - 12], [x + 10, y + 10], [x - 10, y + 10]], lit > 0 ? `rgba(${tint},${.35 + .5 * lit})` : '#2a2a30', '#c9a45a', 1.4);
  if (lit > 0) circle(g, x, y + 1 + Math.sin(t * 9) * .6, 3.4, `rgba(255,240,200,${lit})`);
}

/** 小鹿剪影（朝右）：x,y 为脚底中点 */
export function drawDeer(g, x, y, s = 1, color = '#0b0b12', face = 1, walk = 0) {
  g.save(); g.translate(x, y); g.scale(s * face, s);
  g.fillStyle = color; g.strokeStyle = color; g.lineWidth = 2; g.lineCap = 'round';
  const l = Math.sin(walk) * 3;
  g.beginPath(); g.ellipse(0, -16, 11, 5.5, 0, 0, Math.PI * 2); g.fill();
  [[-8, l], [-5, -l], [6, -l], [9, l]].forEach(([lx, o]) => { g.beginPath(); g.moveTo(lx, -13); g.lineTo(lx + o, 0); g.stroke(); });
  g.beginPath(); g.moveTo(9, -19); g.lineTo(13, -27); g.stroke();
  g.beginPath(); g.ellipse(15, -28, 4, 2.6, -.3, 0, Math.PI * 2); g.fill();
  g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(13, -31); g.lineTo(11, -38); g.moveTo(12, -35); g.lineTo(8, -37); g.moveTo(15, -31); g.lineTo(17, -38); g.moveTo(16.5, -35); g.lineTo(20, -37); g.stroke();
  g.restore();
}
