// 第 5 关新玩法验证（交叉成形 · 叠树）的规则，不含画面。入口：?cross
// 钟罩里的雪悬在半空。灯笼在玻璃外移动；靠近一扇画着图形的窗会吸过去。
// 灯离窗越近，光道越粗（离光越近影子越大）；尖顶窗后面有近、中、远三个位置。
// 松手：光穿过窗，在雪里照出一条这个形状的光道，雪记住它。
// 再在另一扇窗松手：两条光道都照到的雪结成玻璃（形状是两个剪影的交集），落下来，叠在下面的东西上。
//   两扇尖顶窗 → 一层树冠（大小取决于两次灯的远近）；两扇星窗 → 顶星。
//   比下面宽的东西压上去站不住，整摞倒下摔回雪里；点一下那一摞也能把它推倒重来。
// 目标：三层，从下到上一层比一层小，顶上一颗星。
// 三维坐标：钟罩球心在冰面正中，半径 1，y 向上；az 从正面 (+z) 往 +x 转。
import { inPoly } from './geom.js';

export const LAMP_R = 1.16;          // 灯笼自由移动时离球心的距离
const P_LOW = [0, .36, 0], P_HIGH = [0, .8, 0];

const mirror = half => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
// 剪影（u, v ∈ [-1, 1]，v 向上）：每个是多边形的并集
export const SHAPES = {
  // 尖顶：一层树冠，底边带一点垂下来的弧
  tier: [mirror([[0, .55], [.62, -.2], [1, -.5], [.72, -.42], [.48, -.55], [.24, -.46], [0, -.55]])],
  star: [Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1; return [r * Math.cos(a), r * Math.sin(a)]; })],
};
const D2R = Math.PI / 180;
export const TIER_D = [.3, .46, .7];     // 近、中、远
export const TIERS_NEEDED = 3;
// dists：灯在窗后的几个吸附位置（离窗的距离），近的光道粗
export const WINDOWS = [
  { id: 'triA', shape: 'tier', az: 135 * D2R, h: P_LOW, s: .08, dists: TIER_D, col: [.25, .85, .42], name: '尖顶' },
  { id: 'triB', shape: 'tier', az: 225 * D2R, h: P_LOW, s: .08, dists: TIER_D, col: [.3, .8, .62], name: '尖顶' },
  { id: 'starA', shape: 'star', az: 135 * D2R, h: P_HIGH, s: .06, dists: [.5], col: [1, .9, .5], name: '星' },
  { id: 'starB', shape: 'star', az: 225 * D2R, h: P_HIGH, s: .06, dists: [.5], col: [1, .8, .38], name: '星' },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
WINDOWS.forEach(w => {
  const y = w.h[1], rr = Math.sqrt(1 - y * y);
  w.c = [Math.sin(w.az) * rr, y, Math.cos(w.az) * rr];
  w.a = norm(sub(w.h, w.c));                                   // 光往里走的方向
  w.right = norm(cross(w.a, [0, 1, 0])); w.up = cross(w.right, w.a);
  w.spots = w.dists.map(d => [w.c[0] - w.a[0] * d, w.c[1] - w.a[1] * d, w.c[2] - w.a[2] * d]);   // 灯的吸附位置
});
export const byId = id => WINDOWS.find(w => w.id === id);
export const lampAt = (w, k) => w.spots[k];

// 点 p 在不在"灯在窗 w 后 d 处"时的光道里
export function inBeam(w, d, p) {
  const L = [w.c[0] - w.a[0] * d, w.c[1] - w.a[1] * d, w.c[2] - w.a[2] * d];
  const v = sub(p, L), along = dot(v, w.a);
  if (along <= d + .001) return false;
  const t = d / along, q = [L[0] + v[0] * t - w.c[0], L[1] + v[1] * t - w.c[1], L[2] + v[2] * t - w.c[2]];
  const u = dot(q, w.right) / w.s, vv = dot(q, w.up) / w.s;
  if (u < -1 || u > 1 || vv < -1 || vv > 1) return false;
  return SHAPES[w.shape].some(poly => inPoly(u, vv, poly));
}
const inDome = p => p[1] > .005 && dot(p, p) < .97 * .97;

// 两条光道（{w, d}）交叉结出的玻璃：体素中心
export const VOX = .022;
export function crystalOf(b1, b2) {
  const pts = [];
  for (let x = -.96; x <= .96; x += VOX) for (let y = VOX / 2; y <= .96; y += VOX) for (let z = -.96; z <= .96; z += VOX) {
    const p = [x, y, z]; if (inDome(p) && inBeam(b1.w, b1.d, p) && inBeam(b2.w, b2.d, p)) pts.push(p);
  }
  return pts;
}
// 一块玻璃的尺寸：中心、半宽（水平方向最远）、高
export function measure(vox) {
  const n = vox.length, m = [0, 0, 0]; let minY = 9, maxY = -9;
  vox.forEach(p => { m[0] += p[0] / n; m[1] += p[1] / n; m[2] += p[2] / n; minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
  let w = 0; vox.forEach(p => { w = Math.max(w, Math.abs(p[0] - m[0]), Math.abs(p[2] - m[2])); });
  return { m, w, h: maxY - minY + VOX, minY };
}
export const NEST = .38;            // 上一层压进下一层多少（按下一层的高度算）
export const kindOf = (a, b) => a.shape === 'star' && b.shape === 'star' ? 'star' : a.shape === 'tier' && b.shape === 'tier' ? 'tier' : 'none';

export function createLogicX({ log, fx = {} }) {
  const F = name => (...a) => fx[name] && fx[name](...a);
  // snap：吸附着的 {w, k}；mem：雪记住的上一条光道 {w, d}；stack：叠在冰面正中的东西（从下到上）
  const S = { lampDir: norm([.5, .25, -.8]), snap: null, mem: null, stack: [], done: false, dragging: false, nextId: 1 };
  const seen = new Set(); const once = (k, m) => { if (!seen.has(k)) { seen.add(k); log.state(m); } };

  function drag(dir, snap) {
    S.dragging = true; S.lampDir = dir;
    const changed = !snap !== !S.snap || (snap && (snap.w !== S.snap.w || snap.k !== S.snap.k));
    S.snap = snap;
    if (changed && snap) F('snap')(snap);
  }
  function release() {
    S.dragging = false;
    const sn = S.snap; if (!sn) return;
    const cur = { w: sn.w, d: sn.w.dists[sn.k], k: sn.k };
    const prev = S.mem;
    if (!prev || prev.w === cur.w || kindOf(prev.w, cur.w) === 'none') {
      S.mem = cur; log.state('光道：' + cur.w.name + (cur.w.dists.length > 1 ? ['（近）', '（中）', '（远）'][cur.k] : ''));
      if (prev && prev.w !== cur.w) log.attempt('两道光没有交叉：' + prev.w.name + '+' + cur.w.name);
      F('beam')(cur); return;
    }
    // 交叉：结出玻璃，记忆用掉
    S.mem = null;
    const kind = kindOf(prev.w, cur.w), vox = crystalOf(prev, cur);
    if (vox.length < 20) { S.mem = cur; F('beam')(cur); return; }
    const mm = measure(vox);
    const piece = { id: S.nextId++, kind, vox, ...mm, a: prev, b: cur, y: 0, size: prev.k + cur.k };
    // 落在哪：冰面正中这一摞的顶上
    const top = S.stack[S.stack.length - 1];
    let fall = false;
    if (!top) piece.y = 0;
    else {
      piece.y = top.kind === 'star' ? top.y + top.h * .8 : top.y + top.h * (1 - NEST);
      if (piece.w > top.w * 1.12) fall = true;        // 比下面的宽：压不住
      if (top.kind === 'star') fall = true;           // 星上面放不住东西（业主 2026-12-08：星上又叠了一颗星也不倒）
      // 业主（2026-12-08）：判错要够多，不然玩家一直往上堆也不知道该干什么——和下面那层差不多大（不是明显小一圈）也站不住；
      // 这样留在台上的永远是一棵还能完成的树
      if (kind === 'tier' && top.kind === 'tier' && piece.w > top.w * .92) fall = true;
    }
    // 业主（2026-12-08）：两扇尖顶窗一近一远，结出来的那层一边宽一边窄、歪着，站不住——摔回去，提示两边要一样远
    const lop = kind === 'tier' && prev.k !== cur.k; if (lop) fall = true;
    S.stack.push(piece);
    once('first-' + kind, kind === 'star' ? '结出了星' : '第一次结出一层');
    log.state('结出：' + (kind === 'star' ? '星' : ['大', '中大', '中', '中小', '小'][piece.size] + '层') + '，落在第 ' + S.stack.length + ' 层');
    F('crystal')(piece, fall);
    if (fall) { log.attempt(lop ? '两边一近一远，结出来的一层是歪的，整摞倒了' : top.kind === 'star' ? '星上面又放了东西，整摞倒了' : piece.w > top.w * 1.12 ? '上面比下面宽，整摞倒了' : '和下面那层差不多大，整摞倒了'); topple('wide'); return; }
    checkDone();
    // 星放上去了却没成（不到三层、或者不是一层比一层小）：这一摞已经成不了树，直接倒掉重来，不让人接着往上叠
    if (kind === 'star' && !S.done) { log.attempt('星放上去了，但下面的树不对，整摞倒了'); topple('wide'); }
  }
  // 整摞倒下，摔回雪里
  function topple(why) {
    if (!S.stack.length) return;
    const gone = S.stack; S.stack = [];
    if (why === 'poke') log.attempt('把那一摞推倒了');
    F('topple')(gone, why);
  }
  // 成了：至少三层、每一层都比下面那层明显小、最上面是星
  function checkDone() {
    const st = S.stack, n = st.length;
    if (S.done || n < TIERS_NEEDED + 1 || st[n - 1].kind !== 'star') return;
    const tiers = st.slice(0, -1);
    if (!tiers.every(p => p.kind === 'tier')) return;
    for (let i = 1; i < tiers.length; i++) if (tiers[i].w > tiers[i - 1].w * .92) { once('flat', '叠上了星，但下面不是一层比一层小'); return; }
    S.done = true; log.state('树叠成了'); F('done')();
  }
  return { S, drag, release, topple };
}
