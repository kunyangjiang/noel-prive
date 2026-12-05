// 雪景球（第 3、4 关共用）：灯笼在球外的方位 = 球里日月的方向；离球的远近 = 冷暖。
import { W, H, clamp, dist, lerp, glow, poly, circle } from './kit.js';

export const C = { x: 195, y: 470 }, R = 165;
export const BASE_Y = C.y + R - 18;          // 木座的顶

/** 灯笼 → 球里的天象 */
export function skyOf(L) {
  const dx = L.x - C.x, dy = L.y - C.y, d = Math.hypot(dx, dy) || 1;
  return { dir: [dx / d, dy / d], d, up: dy / d < -.06 };
}
/** 距离 → 目标温度：近 = 暖(+1)，远 = 冷(-1) */
export const tempOf = d => clamp(1 - 2 * (d - 215) / 90, -1, 1);

export function clipInside(g) { g.beginPath(); g.arc(C.x, C.y, R - 3, 0, Math.PI * 2); g.clip(); }

/** 球内天空 + 日/月（不含地面），T：温度，sky：skyOf 的结果，rot：球的倾斜 */
export function drawSky(g, T, sky, rot = 0, pulse = 0) {
  const day = clamp((T + 1) / 2, 0, 1) * (sky.up ? 1 : .15);
  const top = `rgb(${lerp(14, 80, day) | 0},${lerp(22, 118, day) | 0},${lerp(44, 160, day) | 0})`;
  const bot = `rgb(${lerp(26, 210, day) | 0},${lerp(34, 180, day) | 0},${lerp(60, 150, day) | 0})`;
  const gr = g.createLinearGradient(0, C.y - R, 0, C.y + R);
  gr.addColorStop(0, top); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(C.x - R, C.y - R, 2 * R, 2 * R);
  if (!sky.up) return;
  // 日/月画在球壁内侧、灯的方向上
  const sx = C.x + sky.dir[0] * (R - 26), sy = C.y + sky.dir[1] * (R - 26);
  const warm = T > 0;
  glow(g, sx, sy, 46 + pulse * 30, warm ? 'rgba(255,210,120,A)' : 'rgba(190,215,255,A)', .55);
  circle(g, sx, sy, 9, warm ? '#ffe6a8' : '#e6eefa');
  if (T < -.2) for (let i = 0; i < 26; i++) { const a = i * 2.39, r = (i * 37 % 140); circle(g, C.x + Math.cos(a) * r, C.y - 40 + Math.sin(a) * r * .5 - 30, .9, `rgba(230,240,255,${-T * .7})`); }
}

/** 玻璃、木座、冷暖的迹象（暖：边缘泛橙；冷：玻璃上结霜点） */
export function drawGlass(g, T, t) {
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(220,235,255,.55)';
  g.beginPath(); g.arc(C.x, C.y, R, 0, Math.PI * 2); g.stroke();
  if (T > .1) { g.lineWidth = 8; g.strokeStyle = `rgba(255,150,80,${T * .18})`; g.beginPath(); g.arc(C.x, C.y, R - 4, 0, Math.PI * 2); g.stroke(); }
  if (T < -.1) for (let i = 0; i < 60; i++) { const a = i * 2.4 + .3, r = R - 6 - (i * 13 % 18); circle(g, C.x + Math.cos(a) * r, C.y + Math.sin(a) * r, 1.6, `rgba(230,240,255,${-T * .5})`); }
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3; g.beginPath(); g.arc(C.x, C.y, R - 10, -2.6, -2.0); g.stroke();
}
export function drawBase(g, rot = 0) {
  g.save(); g.translate(C.x, BASE_Y + 20); g.rotate(rot * .3);
  poly(g, [[-120, -12], [120, -12], [138, 34], [-138, 34]], '#4a3826', '#6b5236', 2);
  g.restore();
}

/** 从点 (x,y) 沿方向 dir 看向天空，有没有被挡（地形函数 groundAt、遮挡多边形 blockers），最多走到球壁 */
export function litAt(x, y, dir, groundAt, blockers0, insidePoly) {
  const blockers = blockers0.filter(b => !insidePoly(x, y, b));     // 站在石柱前面时，石柱不算挡光
  for (let s = 4; s < 2 * R; s += 3) {
    const px = x + dir[0] * s, py = y + dir[1] * s;
    if ((px - C.x) ** 2 + (py - C.y) ** 2 > (R - 2) ** 2) return true;
    if (py > groundAt(px) + .5) return false;
    for (const b of blockers) if (insidePoly(px, py, b)) return false;
  }
  return true;
}
export function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
