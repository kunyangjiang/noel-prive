// 第 3 关 · 它们的天空（雪景球，外面看）
// 规则：灯笼在球外 → 球里的太阳/月亮。方向 = 光从哪边来；远近 = 冷暖（近暖、远冷）；灯在地平线以下 = 黑夜。
//   被晒到（受光）又暖 → 雪化；化掉的雪水往低处流；冷 → 水结冰；暖 → 冰化回水。
//   小鹿怕黑：天黑（灯在地平线下）不走；夜里（冷、月光）只走进有月光的地方；站在冰上时冰化了，它会跳回岸上。
// 障碍：①石檐下的雪堆（只有从右侧、不太高的光才晒得到）②干沟（要先让坡上的雪化成水流进去，再冻住）
//      ③两棵高松之间的冰湖（冷的时候只有从正上方的月光，才不会被松影挡住）
import { W, H, clamp, dist, approach, glow, poly, circle, drawLantern, drawDeer, smooth } from './kit.js';
import { C, R, BASE_Y, skyOf, tempOf, clipInside, drawSky, drawGlass, drawBase, litAt, inPoly } from './globe.js';

const G0 = 530;
const NOOK = { x0: 112, x1: 140 }, GULLY = { x0: 165, x1: 190, floor: 556 }, KNOLL = { x0: 205, x1: 245, top: 518 }, POND = { x0: 262, x1: 318, y: 534 };
const ROCK = [[90, 532], [90, 488], [142, 484], [142, 491], [100, 494], [100, 532]];
const PINES = [[[240, 530], [250, 448], [260, 530]], [[320, 530], [330, 448], [340, 530]]];
const START = 60, GOAL = 344;

function ground(x) {
  if (x >= GULLY.x0 && x <= GULLY.x1) return GULLY.floor;
  if (x >= KNOLL.x0 && x <= KNOLL.x1) return KNOLL.top;
  if (x >= POND.x0 && x <= POND.x1) return POND.y;
  return G0;
}

export function level3({ audio, log, done }) {
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  let T = 0, drift = 1, snow = 1, water = 0, gIce = 0, pIce = 0, cut = 0, fin = false, pulse = 0, glint = { k: '', a: 0 }, trickle = 0;
  const deer = { x: START, walk: 0, face: 1, look: 0, hop: null, bank: START, waitDark: 0 };
  const seen = new Set(); let upPrev = null;
  const surf = x => (x >= GULLY.x0 && x <= GULLY.x1 && water > .8) ? G0 : ground(x);
  const once = (k, msg) => { if (!seen.has(k)) { seen.add(k); log.state(msg); } };

  function down(x, y) { L.tx = x; L.ty = y - 40; }
  function move(x, y, d) { if (d) { L.tx = x; L.ty = y - 40; } }

  const blockers = [ROCK, ...PINES];
  const lit = (x, y, sky) => sky.up && litAt(x, y, sky.dir, ground, blockers, inPoly);
  function passable(x) {
    if (x >= NOOK.x0 && x <= NOOK.x1 && drift > .12) return 'drift';
    if (x >= GULLY.x0 - 2 && x <= GULLY.x1 + 2) return water > .8 && gIce > .99 ? true : water > .8 ? 'water' : 'gully';
    if (x >= POND.x0 && x <= POND.x1) return pIce > .99 ? true : 'pond';
    return true;
  }

  function update(dt, t) {
    // 灯笼不能进到球里
    L.tx = clamp(L.tx, 12, W - 12); L.ty = clamp(L.ty, 40, H - 20);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    const dd = dist(L.x, L.y, C.x, C.y); if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    const sky = skyOf(L);
    const T0 = T; T = approach(T, tempOf(sky.d), 1.3, dt);
    if (T0 <= .3 && T > .3) { log.state('球里变暖'); audio.swell(); }
    if (T0 >= -.3 && T < -.3) { log.state('球里变冷'); }
    if (sky.up !== upPrev) { if (upPrev !== null) log.state(sky.up ? '日月升起' : '灯到了地平线下：天黑'); upPrev = sky.up; }
    pulse = Math.max(0, pulse - dt);
    glint.a = Math.max(0, glint.a - dt * .5);
    if (cut > 0) { cut -= dt; if (cut <= 0) done(); return; }

    // 雪：暖 + 被晒到才化
    const warm = T > .3, cold = T < -.3;
    if (warm && drift > 0 && lit(126, 506, sky)) { drift = Math.max(0, drift - dt * .45); if (drift < .12) once('drift', '石檐下的雪堆化了'); }
    if (warm && snow > 0 && lit(225, 510, sky)) {
      const m = Math.min(snow, dt * .4); snow -= m; water = Math.min(1, water + m * 1.05); trickle = 1;
      once('snowmelt', '坡上的雪化成水，流进沟里');
    } else trickle = Math.max(0, trickle - dt);
    if (cold && water > .8) { const a = gIce; gIce = Math.min(1, gIce + dt / 1.6); if (a < 1 && gIce >= 1) { log.state('沟里的水结冰'); audio.step(.6); } }
    if (warm && gIce > 0) { const a = gIce; gIce = Math.max(0, gIce - dt / 1.2); if (a >= 1 && gIce < 1) log.state('沟里的冰化了'); }
    if (cold) { const a = pIce; pIce = Math.min(1, pIce + dt / 1.6); if (a < 1 && pIce >= 1) { log.state('湖面结冰'); audio.step(.6); } }
    if (warm && pIce > 0) { const a = pIce; pIce = Math.max(0, pIce - dt / 1.2); if (a >= 1 && pIce < 1) log.state('湖面的冰化了'); }

    // 鹿
    deer.look = Math.max(0, deer.look - dt);
    if (deer.hop) {
      deer.hop.u += dt / .45; deer.x = deer.hop.a + (deer.hop.b - deer.hop.a) * Math.min(1, deer.hop.u);
      if (deer.hop.u >= 1) deer.hop = null; return;
    }
    // 站在冰上，冰化了：跳回岸
    const on = passable(deer.x);
    if (on !== true) { const back = deer.bank; deer.hop = { a: deer.x, b: back, u: 0 }; deer.face = -1; log.attempt('冰化了，鹿跳回岸上'); audio.step(.5); return; }
    if (deer.x < GOAL) {
      const ahead = deer.x + 7, p = passable(ahead), l = sky.up && (T > -.3 || lit(ahead, surf(ahead) - 8, sky));   // 白天不怕影子；夜里（冷、月光）只走有月光的地方
      if (p === true && l) {
        deer.face = 1; deer.x += 32 * dt; deer.walk += dt * 9; deer.waitDark = 0;
        const here = passable(deer.x - 6) === true && ground(deer.x) <= G0 && !(deer.x > GULLY.x0 - 4 && deer.x < GULLY.x1 + 4) && !(deer.x > POND.x0 - 2 && deer.x < POND.x1 + 2);
        if (here) deer.bank = deer.x;
        if (deer.x > 150) once('pass-drift', '鹿过了雪堆');
        if (deer.x > 200) once('pass-gully', '鹿踩着冰过了沟');
        if (deer.x > 322) once('pass-pond', '鹿过了冰湖');
      } else {
        deer.look = .3;
        const why = p !== true ? p : 'dark';
        if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ drift: '雪堆', gully: '干沟', water: '沟里是水', pond: '湖是水', dark: '前面太暗' })[why]); }
      }
    } else if (!fin) { fin = true; log.state('鹿到了湖心'); audio.swell(); audio.pluck(5, .7); cut = 2.2; }
  }

  function hint(n) {
    pulse = 1;
    const k = deer.why || 'drift';
    glint = { k, a: 1 };
    if (n >= 2 && k === 'gully') trickle = 1;   // 坡上的雪往沟里滴一点水
  }

  function draw(g, t) {
    g.fillStyle = '#0d121a'; g.fillRect(0, 0, W, H);
    // 房间里的远景（模糊的桌面）
    g.fillStyle = '#16120e'; g.fillRect(0, BASE_Y + 40, W, H);
    const sky = skyOf(L);
    g.save(); clipInside(g);
    drawSky(g, T, sky, 0, pulse);
    const shade = (sky.up ? 1 : .35) * (.55 + .45 * clamp((T + 1) / 2, 0, 1));
    const gc = v => `rgb(${(v[0] * shade) | 0},${(v[1] * shade) | 0},${(v[2] * shade) | 0})`;
    // 地面
    g.fillStyle = gc([200, 210, 225]);
    g.beginPath(); g.moveTo(C.x - R, H); for (let x = C.x - R; x <= C.x + R; x += 2) g.lineTo(x, ground(x)); g.lineTo(C.x + R, H); g.fill();
    // 沟里的水/冰
    if (water > 0) { const lv = GULLY.floor - water * 26; g.fillStyle = gIce > .99 ? gc([190, 230, 250]) : `rgba(70,120,170,${.85})`; g.fillRect(GULLY.x0, lv, GULLY.x1 - GULLY.x0, GULLY.floor - lv); if (gIce > 0 && gIce < 1) { g.fillStyle = `rgba(220,240,255,${gIce * .7})`; g.fillRect(GULLY.x0, lv, GULLY.x1 - GULLY.x0, 3); } }
    // 湖
    g.fillStyle = pIce > .99 ? gc([185, 225, 245]) : `rgb(60,105,150)`; g.fillRect(POND.x0, POND.y - 2, POND.x1 - POND.x0, 8);
    if (pIce > 0 && pIce < 1) { g.fillStyle = `rgba(220,240,255,${pIce * .8})`; g.fillRect(POND.x0, POND.y - 2, (POND.x1 - POND.x0) * pIce, 3); }
    // 坡上的雪、水流
    if (snow > 0) { g.fillStyle = '#f4f8fc'; g.beginPath(); g.ellipse((KNOLL.x0 + KNOLL.x1) / 2, KNOLL.top, 24, 10 * snow + 1, 0, Math.PI, 0); g.fill(); }
    if (trickle > 0) { g.strokeStyle = `rgba(110,170,220,${trickle * .8})`; g.lineWidth = 2; g.beginPath(); g.moveTo(KNOLL.x0 + 4, KNOLL.top); g.quadraticCurveTo(KNOLL.x0 - 6, 530, GULLY.x1 - 4, GULLY.floor - water * 26 - 2); g.stroke(); }
    // 石檐和雪堆
    poly(g, ROCK, gc([90, 84, 80]));
    if (drift > 0) { g.fillStyle = '#f6f9fd'; g.beginPath(); g.ellipse(126, G0, 15, 24 * drift + 1, 0, Math.PI, 0); g.fill(); }
    PINES.forEach(p => poly(g, p, gc([40, 70, 52])));
    // 受光示意：光线方向上的影子（逐点画在地面）
    if (sky.up) for (let x = C.x - R + 10; x < C.x + R - 10; x += 3) { if (!lit(x, ground(x) - 2, sky)) { g.fillStyle = 'rgba(10,15,30,.35)'; g.fillRect(x, ground(x) - 2, 3, 4); } }
    // 提示闪光
    if (glint.a > 0) { const p = { drift: [126, 505], gully: [178, 545], water: [178, 535], pond: [290, 532], dark: [deer.x + 30, 520] }[glint.k] || [126, 505]; glow(g, p[0], p[1], 26, 'rgba(255,255,255,A)', glint.a * .4); }
    // 鹿
    const hy = deer.hop ? -Math.sin(Math.min(1, deer.hop.u) * Math.PI) * 16 : 0;
    drawDeer(g, deer.x, surf(deer.x) - (deer.x > POND.x0 && deer.x < POND.x1 ? 2 : 0) + hy, .62, '#5a3d2a', deer.face, deer.walk);
    // 黑夜：没有光时整体暗下去
    if (!sky.up) { g.fillStyle = 'rgba(2,4,10,.55)'; g.fillRect(C.x - R, C.y - R, 2 * R, 2 * R); }
    g.restore();
    drawGlass(g, T, t);
    drawBase(g);
    drawLantern(g, L.x, L.y, t, 1, T > 0 ? '255,190,110' : '200,220,255');
  }

  const dbg = { lamp(x, y) { L.tx = L.x = x; L.ty = L.y = y; }, get deer() { return deer; }, get T() { return T; }, get w() { return [drift, snow, water, gIce, pIce].map(v => +v.toFixed(2)); }, get S() { return typeof S !== 'undefined' ? S : null; }, tilt(v) { if (typeof tiltT !== 'undefined') tiltT = v; } };
  function tips() {
    const base = '灯在球外的方向，就是球里太阳的方向；灯靠近球是暖，拿远是冷。';
    if (drift > .12) return [base, '石檐下的雪堆要暖光从右侧斜着照进去：太高被石檐挡住，太低被右边的松树挡住。', '把灯贴近球的右侧，高度大约在球心和顶部之间（斜上方三十多度）。'];
    if (gIce < 1) {
      if (water < .8) return ['沟是干的，冷也没用。坡上的雪化了会流进沟里。', '把灯放在球的正上方、靠近（暖），晒化坡上的雪。'];
      return ['沟里有水了。', '把灯拿远，让球里变冷，沟里的水会结冰。'];
    }
    return ['湖要冻着，鹿才能过；可夜里鹿只走月光照到的地方。', '把灯拿远（冷），并放在球的正上方：月亮在头顶时，松树的影子才不会盖住湖面。'];
  }
  return { dbg, update, draw, down, move, hint, tips, get operable() { return cut <= 0; } };
}
