// 设计坐标（灰盒的 390×844）与三维坐标之间的换算，以及两关共用的几何判定。
// 雪景球球心 = 设计坐标 (195,470) = 三维原点；球半径 165 设计像素 = 1 个三维单位。
export const C = { x: 195, y: 470 }, R = 165;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const approach = (v, t, rate, dt) => v + (t - v) * (1 - Math.exp(-rate * dt));
// 灯跟手指的速度（业主 2026-12-09：操作不跟手）：手指正在拖的时候几乎贴着走（约 30 毫秒追上），
//   松手、回原位、被规则挡住这些自动的移动照样是原来那样软软地过去
export const lampRate = (L, slow) => L.live && performance.now() - L.live < 160 ? 34 : slow;
export const X = x => (x - C.x) / R;
export const Y = y => -(y - C.y) / R;
export const dx = X0 => C.x + X0 * R;
export const dy = Y0 => C.y - Y0 * R;

export function skyOf(L) {
  const ddx = L.x - C.x, ddy = L.y - C.y, d = Math.hypot(ddx, ddy) || 1;
  return { dir: [ddx / d, ddy / d], d, up: ddy / d < -.06 };
}
// 业主（2026-12-07 朋友试玩：灯举高了也没结冰）：暖的一侧不变；变冷提前——原来要离球心 274 才算冷、305 才最冷，
// 现在离开暖区以后降得更快：约 266 就算冷、约 289 最冷。灯笼一开始停在 258（正上方），那里仍然不冷不暖
export const tempOf = d => d <= 246.5 ? clamp(1 - 2 * (d - 215) / 90, -1, 1) : clamp(.3 - .6 * (d - 246.5) / 19.5, -1, 1);

export function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function litAt(x, y, dir, groundAt, blockers0, insidePoly = inPoly) {
  const blockers = blockers0.filter(b => !insidePoly(x, y, b));
  for (let s = 4; s < 2 * R; s += 3) {
    const px = x + dir[0] * s, py = y + dir[1] * s;
    if ((px - C.x) ** 2 + (py - C.y) ** 2 > (R - 2) ** 2) return true;
    if (py > groundAt(px) + .5) return false;
    for (const b of blockers) if (insidePoly(px, py, b)) return false;
  }
  return true;
}
