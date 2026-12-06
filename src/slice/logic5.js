// 第 5 关 · 穹顶之下（彩色玻璃）的规则：从 greybox/l5.js 移植，不含画面。
// 你站在冰湖上，抬头：玻璃穹顶外面那盏巨大的灯，就是你的灯笼。
//   在天上拖动 → 那个“太阳”沿穹顶移动。穹顶像透镜，把光聚成冰面上太阳那一侧的一个光斑；光斑停留处冰会化开。
//   光束被树冠挡住时光斑就没有（树脚下永远照不到）。
//   冰下冻着光点；冰化开，光点浮起来悬着；拖动太阳时能看到它们的路线；松手 → 朝太阳直线飞，一路穿过去，沿途的枝全部点亮。
//   没碰到的会落回冰里（滑到它那一侧的边上，光斑够得着），不会浪费。
// 目标：点亮树冠最下面靠近树干的两处 → 树从里面亮起来，自己的热化开树根下的冰 → 最后一颗光（灯笼的火）升上树顶。
import { clamp, approach } from './geom.js';

export const W = 390, ICE = 640, DC = { x: 195, y: ICE }, DR = 330, TRUNK = 195, STAR_Y = 318;
export const TIERS = [[330, 400, 40], [372, 450, 58], [420, 505, 76], [470, 560, 94], [520, 604, 112]];   // [顶 y, 底 y, 半宽]
export const CANOPY = TIERS.map(([a, b, w]) => [[TRUNK, a], [TRUNK + w, b], [TRUNK - w, b]]);
export const HOVER = ICE - 36, SPEED = 70, HIT = 11, CELLS = 98;

function makeNodes() {
  const n = [];
  TIERS.forEach(([a, b, w], ti) => {
    [-1, -.5, .5, 1].forEach(f => n.push({ x: TRUNK + f * w * .92, y: b - 3 - (1 - Math.abs(f)) * 6, lit: 0, inner: false, tier: ti }));
    if (ti === 4) [-1, 1].forEach(f => n.push({ x: TRUNK + f * 15, y: b - 4, lit: 0, inner: true, tier: ti }));
    n.push({ x: TRUNK + (ti % 2 ? -1 : 1) * w * .3, y: (a + b) / 2 + 6, lit: 0, inner: false, tier: ti });
  });
  return n;
}
// 线段与多边形是否相交（含端点在内）
function segPoly(ax, ay, bx, by, p) {
  const inside = (x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  if (inside(ax, ay) || inside(bx, by)) return true;
  for (let i = 0; i < p.length; i++) {
    const [cx, cy] = p[i], [dx, dy] = p[(i + 1) % p.length];
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (Math.abs(d) < 1e-9) continue;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

export function createLogic5({ log, fx = {}, rand = Math.random }) {
  const F = name => (...a) => fx[name] && fx[name](...a);
  const S = { ang: -1.15, angT: -1.15, phase: 'play', rootT: 0, flame: null, pulse: 0, innerPulse: 0, spotLog: 0, starLit: 0, dragging: false, blocked: false, done: false };
  const nodes = makeNodes();
  const heat = new Float32Array(CELLS), open = new Uint8Array(CELLS);
  let embers = [], floats = [];
  for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, x = TRUNK + side * (122 + (i * 37 % 64)); embers.push({ x, y: ICE + 14 + (i * 23 % 80), kind: i % 7 === 0 ? 'star' : 'dot', id: i }); }
  let nextId = 30;
  const seen = new Set(); const once = (k, m) => { if (!seen.has(k)) { seen.add(k); log.state(m); } };

  const sunPos = () => [DC.x + Math.cos(S.ang) * (DR + 40), DC.y + Math.sin(S.ang) * (DR + 40)];
  const aimPos = () => [DC.x + Math.cos(S.angT) * (DR + 40), DC.y + Math.sin(S.angT) * (DR + 40)];   // 手指指向的位置：瞄准和放飞都按它算
  const entry = () => [DC.x + Math.cos(S.ang) * DR, DC.y + Math.sin(S.ang) * DR];
  const spotX = () => DC.x + Math.cos(S.ang) * 192;          // 光斑落在太阳那一侧的冰面上

  // 手机屏幕窄：横向的手指移动放大一点，拖到屏幕边上就能把太阳压到地平线
  function aim(x, y) { S.angT = clamp(Math.atan2(Math.min(y, ICE - 30) - DC.y, (x - DC.x) * 1.9), -Math.PI + .08, -.08); }
  function down(x, y) { aim(x, y); S.dragging = true; }
  function move(x, y) { if (S.dragging) aim(x, y); }
  function up() {
    S.dragging = false;
    const ready = floats.filter(f => f.st === 'hover');
    if (!ready.length) return;
    const [px, py] = aimPos();
    ready.forEach(f => { const dx = px - f.x, dy = py - f.y, d = Math.hypot(dx, dy) || 1; f.vx = dx / d * SPEED; f.vy = dy / d * SPEED; f.st = 'fly'; });
    log.attempt('松手，放飞 ' + ready.length + ' 颗光');
    F('release')(ready.length);
  }
  const outside = (x, y) => Math.hypot(x - DC.x, y - DC.y) > DR - 6 || x < 2 || x > W - 2;
  // 从 (x,y) 朝太阳直线飞，一路会点亮哪些枝；返回 [终点x, 终点y, 沿途的暗枝[]]
  function trace(x, y) {
    const [px, py] = aimPos(), dx = px - x, dy = py - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const hits = new Set();
    for (let s = 0; s < 700; s += 3) {
      const qx = x + ux * s, qy = y + uy * s;
      for (const n of nodes) if (!n.lit && Math.hypot(n.x - qx, n.y - qy) < HIT) hits.add(n);
      if (outside(qx, qy)) return [qx, qy, [...hits]];
    }
    return [x, y, [...hits]];
  }

  function update(dt, { hold = false } = {}) {
    const a0 = S.ang; S.ang = approach(S.ang, S.angT, 5, dt);
    if (Math.abs(S.ang - a0) > .002) S.spotLog += Math.abs(S.ang - a0);
    if (S.spotLog > .6) { S.spotLog = 0; log.state('移动太阳'); }
    S.pulse = Math.max(0, S.pulse - dt); S.innerPulse = Math.max(0, S.innerPulse - dt * .6);
    nodes.forEach(n => { if (n.lit > 0) n.lit = Math.min(1, n.lit + dt * 2); });
    floats.forEach(f => { if (f.st === 'hover') f.life += dt; });
    if (hold) return;

    // 光斑：被树冠挡住就没有
    const [ex, ey] = entry(), sx = spotX();
    S.blocked = CANOPY.some(p => segPoly(ex, ey, sx, ICE, p)) || sx < 4 || sx > W - 4;
    if (!S.blocked && S.phase === 'play') {
      for (let k = 0; k < CELLS; k++) {
        const x = k * 4 + 2, d = Math.abs(x - sx);
        if (d < 22) { heat[k] += dt * 1.4 * (1 - d / 22); if (heat[k] >= 1 && !open[k]) { open[k] = 1; once('hole-' + (k >> 3), '冰化开一个洞'); F('melt')(x); } }
      }
    }
    // 冰洞里的光点浮起来
    embers = embers.filter(e => {
      const k = clamp(Math.floor(e.x / 4), 0, CELLS - 1);
      if (open[k]) { floats.push({ x: e.x, y: ICE - 2, vx: 0, vy: 0, life: 0, kind: e.kind, st: 'rise', id: e.id }); once('first-float', '第一颗光浮起来'); F('rise')(e.x); return false; }
      return true;
    });
    // 光点：先浮到冰面上方悬着；松手后朝太阳直线飞
    floats = floats.filter(f => {
      f.life += dt;
      if (f.st === 'rise') { f.y = Math.max(HOVER, f.y - 34 * dt); if (f.y <= HOVER) f.st = 'hover'; return true; }
      if (f.st === 'hover') return true;
      f.x += f.vx * dt; f.y += f.vy * dt;
      // 光一路穿过去，沿途经过的枝全部点亮
      for (const n of nodes) if (!n.lit && Math.hypot(n.x - f.x, n.y - f.y) < HIT) {
        n.lit = .01; F('lightNode')(n);
        log.state(n.inner ? '点亮了树根旁最低的一枝' : '点亮了一枝');
      }
      // 碰到穹顶：落回冰里，顺着穹顶滑到它那一侧的边上（光斑够得着）
      if (outside(f.x, f.y)) { const side = f.x < TRUNK ? -1 : 1; embers.push({ x: TRUNK + side * (128 + rand() * 50), y: ICE + 16 + rand() * 40, kind: f.kind, id: nextId++, back: 1 }); F('fallBack')(f); return false; }
      return true;
    });

    // 树从里面亮起来 → 自己的热化开树根下的冰 → 最后一颗光升上树顶
    if (S.phase === 'play' && nodes.filter(n => n.inner).every(n => n.lit >= 1)) { S.phase = 'root'; S.rootT = 0; log.state('树冠深处全亮了：树开始自己发热'); F('rootWarm')(); }
    if (S.phase === 'root') {
      S.rootT += dt;
      if (S.rootT > 2.2 && !S.flame) { S.flame = { y: ICE + 6 }; log.state('树根下的冰化开，最后一颗光升起'); F('flame')(); }
      if (S.flame) {
        S.flame.y -= dt * 80;
        nodes.forEach(n => { if (!n.lit && n.y > S.flame.y - 4) { n.lit = .01; F('lightNode')(n); } });     // 光沿树干升上去，整棵树一层层亮起来
        if (S.flame.y < STAR_Y + 4) { S.phase = 'star'; log.state('顶星亮了'); F('star')(); }
      }
    }
    if (S.phase === 'star') { S.starLit = Math.min(1, S.starLit + dt / 1.5); if (S.starLit >= 1 && !S.done) { S.done = true; F('done')(); } }
  }

  function hint(n) { S.pulse = 1; if (n >= 2) S.innerPulse = 1; }
  function tips() {
    return ['拖动手指移动太阳。光斑停在冰面上会融冰，冻住的光点会浮起来、悬着等你。', '按住拖动时，点线是光的路线，小圈是它一路会点亮的枝。松手，光就朝太阳飞过去。目标是树干两旁最低的那两处。', '光点总是在太阳那一侧浮起来。放出来以后，把太阳拖到另一侧、贴近地平线，光会贴着冰面横穿树底。'];
  }

  return {
    S, nodes, heat, open, down, move, up, aim, update, hint, tips, trace, sunPos, aimPos, entry, spotX,
    get embers() { return embers; }, get floats() { return floats; },
  };
}
