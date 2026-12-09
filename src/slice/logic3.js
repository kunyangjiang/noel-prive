// 垂直切片 · 第 3 关的规则（纯逻辑，不画任何东西；坐标沿用灰盒的 390×844 设计坐标）
// 灯笼在球外 → 球里的日月：方向 = 光从哪边来；远近 = 冷暖；在地平线下 = 夜。
// 雪要“暖 + 晒到”才化；雪水流进沟；冷 → 水结冰；暖 → 冰化。
// 小鹿：天黑不走；夜里只走月光照到的地方；冰化了会跳回岸上。
// 相对灰盒：石檐缩短、抬高，雪堆的可照角度从约 25–43° 放宽（见 design 文档）。
import { C, R, skyOf, tempOf, litAt, inPoly, clamp, approach, lampRate } from './geom.js';

export const G0 = 530;
export const NOOK = { x0: 112, x1: 140 }, GULLY = { x0: 165, x1: 190, floor: 556 }, KNOLL = { x0: 205, x1: 245, top: 518 }, POND = { x0: 262, x1: 318, y: 534 };
export const ROCK = [[88, 532], [88, 482], [134, 476], [134, 483], [98, 488], [98, 532]];
export const PINES = [[[240, 530], [250, 452], [260, 530]], [[320, 530], [330, 448], [340, 530]]];
export const START = 60, GOAL = 328;   // 终点就在右边那棵松树脚下：再往右鹿头会伸出玻璃（球在这一高度的内半径只有约 0.89）
const DRIFT_PT = [124, 508], KNOLL_PT = [225, 512];

export function ground(x) {
  if (x >= GULLY.x0 && x <= GULLY.x1) return GULLY.floor;
  if (x >= KNOLL.x0 && x <= KNOLL.x1) return KNOLL.top;
  if (x >= POND.x0 && x <= POND.x1) return POND.y;
  return G0;
}
const blockers = [ROCK, ...PINES];

export function createLogic3({ log, fx }) {
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  const S = { T: 0, drift: 1, snow: 1, water: 0, gIce: 0, pIce: 0, done: false, trickle: 0, melting: 0, freezing: 0 };
  const deer = { x: START, walk: 0, face: 1, why: '', hop: null, hopU: 0, bank: START, moving: false };
  const seen = new Set(); let upPrev = null;
  const once = (k, m) => { if (!seen.has(k)) { seen.add(k); log.state(m); } };
  const surf = x => (x >= GULLY.x0 && x <= GULLY.x1 && S.water > .8) ? G0 : ground(x);
  const lit = (x, y, sky) => sky.up && litAt(x, y, sky.dir, ground, blockers, inPoly);
  function passable(x) {
    if (x >= NOOK.x0 && x <= NOOK.x1 && S.drift > .12) return 'drift';
    if (x >= GULLY.x0 - 2 && x <= GULLY.x1 + 2) return S.water > .8 && S.gIce > .99 ? true : S.water > .8 ? 'water' : 'gully';
    if (x >= POND.x0 && x <= POND.x1) return S.pIce > .99 ? true : 'pond';
    return true;
  }

  function update(dt, bounds) {
    L.tx = clamp(L.tx, bounds.x0, bounds.x1); L.ty = clamp(L.ty, bounds.y0, bounds.y1);
    { const k = lampRate(L, 9); L.x = approach(L.x, L.tx, k, dt); L.y = approach(L.y, L.ty, k, dt); }
    const dd = Math.hypot(L.x - C.x, L.y - C.y);
    if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    const sky = skyOf(L);
    const T0 = S.T; S.T = approach(S.T, tempOf(sky.d), tempOf(sky.d) < S.T ? 1.9 : 1.3, dt);   // 变冷快一点（变暖不变）
    if (T0 <= .3 && S.T > .3) log.state('球里变暖');
    if (T0 >= -.3 && S.T < -.3) log.state('球里变冷');
    if (sky.up !== upPrev) { if (upPrev !== null) log.state(sky.up ? '日月升起' : '天黑'); upPrev = sky.up; }
    S.sky = sky;
    if (S.done) return;
    const warm = S.T > .3, cold = S.T < -.3;
    S.melting = 0; S.freezing = 0;
    if (warm && S.drift > 0 && lit(...DRIFT_PT, sky)) { S.drift = Math.max(0, S.drift - dt * .45); S.melting += 1; if (S.drift < .12) once('drift', '石檐下的雪堆化了'); }
    if (warm && S.snow > 0 && lit(...KNOLL_PT, sky)) {
      const m = Math.min(S.snow, dt * .4); S.snow -= m; S.water = Math.min(1, S.water + m * 1.05); S.trickle = 1; S.melting += 1;
      once('snowmelt', '坡上的雪化成水，流进沟里');
    } else S.trickle = Math.max(0, S.trickle - dt);
    if (cold && S.water > .8 && S.gIce < 1) { const a = S.gIce; S.gIce = Math.min(1, S.gIce + dt / 1.2); S.freezing += 1; if (a < 1 && S.gIce >= 1) { log.state('沟里的水结冰'); fx.freezeDone(); } }
    if (warm && S.gIce > 0) { const a = S.gIce; S.gIce = Math.max(0, S.gIce - dt / 1.2); if (a >= 1 && S.gIce < 1) log.state('沟里的冰化了'); }
    if (cold && S.pIce < 1) { const a = S.pIce; S.pIce = Math.min(1, S.pIce + dt / 1.2); S.freezing += 1; if (a < 1 && S.pIce >= 1) { log.state('湖面结冰'); fx.freezeDone(); } }
    if (warm && S.pIce > 0) { const a = S.pIce; S.pIce = Math.max(0, S.pIce - dt / 1.2); if (a >= 1 && S.pIce < 1) log.state('湖面的冰化了'); }

    // 鹿
    deer.moving = false;
    if (deer.hop) {
      deer.hopU += dt / .45; deer.x = deer.hop.a + (deer.hop.b - deer.hop.a) * Math.min(1, deer.hopU);
      if (deer.hopU >= 1) deer.hop = null; return;
    }
    const on = passable(deer.x);
    if (on !== true) { deer.hop = { a: deer.x, b: deer.bank }; deer.hopU = 0; deer.face = -1; log.attempt('冰化了，鹿跳回岸上'); fx.hop(); return; }
    if (deer.x < GOAL) {
      const ahead = deer.x + 7, p = passable(ahead), ok = sky.up && (S.T > -.3 || lit(ahead, surf(ahead) - 8, sky));
      if (p === true && ok) {
        deer.face = 1; deer.x += 30 * dt; deer.walk += dt * 9; deer.moving = true;
        if (deer.why) deer.why = '';
        const here = passable(deer.x - 6) === true && ground(deer.x) <= G0 && !(deer.x > GULLY.x0 - 4 && deer.x < GULLY.x1 + 4) && !(deer.x > POND.x0 - 2 && deer.x < POND.x1 + 2);
        if (here) deer.bank = deer.x;
        if (deer.x > 150) once('pass-drift', '鹿过了雪堆');
        if (deer.x > 200) once('pass-gully', '鹿踩着冰过了沟');
        if (deer.x > 322) once('pass-pond', '鹿过了冰湖');
      } else {
        const why = p !== true ? p : 'dark';
        if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ drift: '雪堆', gully: '干沟', water: '沟里是水', pond: '湖是水', dark: '前面太暗' })[why]); }
      }
    } else { S.done = true; log.state('鹿过了冰湖，到了对岸'); }
  }

  function tips() {   // 业主 2026-12-07 定稿：短、只说怎么做
    if (S.drift > .12) return ['灯近是暖，灯远是冷', '雪堆要从右上方斜着晒', '灯放在球的右上方，贴近一点'];
    if (S.gIce < 1) {
      if (S.water < .8) return ['先把坡上的雪晒化', '灯放在球的正上方，贴近'];
      return ['有水了，现在要冷', '把灯拿远，等它结冰'];
    }
    return ['湖要冻住，还要有月光', '灯拿远，放在球的正上方'];
  }
  // 跳过这一段（提示都看完还过不去）：直接接上本来过关以后的转场
  const skip = { can: () => !S.done, go() { S.done = true; log.state('跳过这一段'); } };

  return { L, S, deer, update, tips, skip, surf, passable, lit: (x, y) => S.sky && lit(x, y, S.sky) };
}
