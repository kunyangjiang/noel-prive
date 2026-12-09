// 玻璃球后半段 · 配重吊桥方案（灰盒原型，入口 ?gb&l4c；不进正式流程，也不改正式版和其他灰盒）
// 业主（2026-12-08）：正式版里"暖雪变黏"和前半段"暖雪化成水"矛盾。这一版把"黏"整个去掉，后半段和前半段用同一套规则——
//   雪：干粉，球一斜就滑；暖 + 晒到 → 化成水        水：往低处流；冷 → 结冰        冰：不动，能踩；暖 → 化回水
// 不摇、不偷偷关掉融化。材料真的不够了（倒进深谷、湖水洒光）→ 画面暗一下，这一段连同灯和倾斜一起回到开头。
// ① 倒雪进裂缝（正式版第 1 段）：往右斜把雪倒进裂缝；也可以晒化成水流进去，再冻住
// ② 配重吊桥（替换"变黏"那段）：雪挡在路上，往右倒，雪从崖边落进吊桶；桶越重，对岸竖着的吊桥越往这边倒，最后"咚"一声落下。
//    先晒化也行：水顺着地势流进桶里，重量一样
// ③ 雪球撞枯树（正式版第 3 段，换成同一套物理）
import { W, H, clamp, approach, glow, circle, drawLantern, drawDeer, dist } from './kit.js';
import { C, R, BASE_Y, skyOf, tempOf, clipInside, drawSky, drawGlass, drawBase, litAt, inPoly } from './globe.js';

const G0 = 530, X0 = 42, DX = 4, N = 77, MAXTILT = .8;
const REPOSE = 2.3, REPOSE_DYN = 1.7, RATE = .2;   // 和正式版第 4 关一样：静止时能堆这么陡，滑起来就像细沙一样整片泻下去
const colX = k => X0 + k * DX;
const idx = x => clamp(Math.round((x - X0) / DX), 0, N - 1);
const SEQ = ['pour', 'weight', 'tree'];
const POWDER = 16;
const LAMP0 = { x: 195, y: 212 };

function stage(kind) {
  const gnd = new Array(N).fill(G0), snow = new Array(N).fill(0), water = new Array(N).fill(0), ice = new Array(N).fill(0);
  const each = (a, b, f) => { for (let k = 0; k < N; k++) { const x = colX(k); if (x >= a && x <= b) f(k, x); } };
  const S = { kind, gnd, snow, water, ice, start: 60, goal: 290, fill: null, bucket: null, bridge: null, gorge: null, pit: null, ball: null, tree: null, crack: null, packed: false };
  if (kind === 'pour') {
    each(42, 158, (k, x) => gnd[k] = G0 - 4 * (158 - x) / 116);   // 地面朝裂缝微微低下去：化出来的水会自己流进裂缝，不在鹿脚下积着
    S.fill = { x0: 162, x1: 194 };
    each(162, 194, k => gnd[k] = 555);
    each(44, 156, (k, x) => snow[k] = Math.max(0, 30 * (1 - Math.abs(x - 100) / 56)));
  } else if (kind === 'weight') {
    // 业主（2026-12-08）：只有一堆雪、一倒就过太简单。现在重量分在两处，单靠倾斜或单靠灯都不够——
    //   ① 鹿面前一小堆粉雪：往右倒进桶（或晒化流进去），桥倾过来一大半，但还差一点
    //   ② 左边洼地里冻着一汪冰：冰不会滑，倒不出来；晒化成水还待在洼地里，再往右斜，水才漫过洼沿、顺坡流进桶
    //   先后顺序随便；水半路被冻住也没关系，再晒化就接着流。没有死局
    each(42, 48, k => gnd[k] = 518);
    S.basin = { x0: 52, x1: 80 };
    each(52, 80, k => { gnd[k] = 540; ice[k] = 14; });   // 冰面比洼沿低一截：放平时化出来的水待在洼里
    each(84, 182, (k, x) => gnd[k] = 520 + 10 * (x - 84) / 98);   // 洼地右沿往崖口一路低下去：水会顺坡流进吊桶
    each(124, 178, (k, x) => snow[k] = Math.max(0, Math.min(14, (x - 122) * .55, (180 - x) * .55)));
    S.start = 92;
    S.gorge = { x0: 186, x1: 262, floor: 612 };
    each(186, 262, k => gnd[k] = 612);
    S.bucket = { x0: 186, x1: 210, snow: 0, water: 0, ice: 0, drop: 0, creak: 0 };
    S.bridge = { hx: 264, len: 80, a: Math.PI / 2 + .45, av: 0, down: false };   // 开局往右靠得明显一点：桶每重一点，桥就看得出往这边立起来
    S.need = 150;
    S.goal = 328;
  } else {
    each(52, 68, (k, x) => gnd[k] = G0 + 3 * (1 - Math.abs(x - 60) / 8));
    each(92, 150, k => snow[k] = 6);
    S.packed = true;   // 正式版就有：路上的薄雪是压实的，不流，只让雪球滚起来粘走
    S.pit = { x0: 162, x1: 230, floor: 546 };
    each(162, 230, k => { gnd[k] = 546; water[k] = 12; });
    S.crack = { x0: 272, x1: 310 };
    each(272, 310, k => gnd[k] = 590);
    S.tree = { x: 262, fall: 0, down: false };
    S.ball = { x: 60, v: 0, r: 8, gone: 0, home: 60, spin: 0 };
    S.start = 46; S.goal = 328;
  }
  return S;
}

export function level4c({ audio, log, done }) {
  let si = 0, S = stage(SEQ[0]);
  const L = { ...LAMP0, tx: LAMP0.x, ty: LAMP0.y };
  let T = 0, tilt = 0, tiltT = 0, drag = null, cut = 0, pulse = 0, refill = 0, deadT = 0, flowAmt = 0, puff = 0, lastFill = false;
  const deer = { x: 60, walk: 0, face: 1, why: '', calm: 0 };
  const slide = new Float32Array(N);
  // 看得见的变化（业主 2026-12-08：冰在不注意的时候化了，桶里多出来的重量不知道从哪来）：
  //   化的地方冒水汽；流动的水画成一道亮的细水流；从崖口落进桶的水和雪画出来
  const wflux = new Float32Array(N), wdir = new Float32Array(N), steam = [];
  const inflow = { water: 0, snow: 0, w: 0, s: 0 };
  const puffAt = (x, y, n) => { for (let i = 0; i < n; i++) if (steam.length < 140) steam.push({ x: x + (Math.random() - .5) * 4, y, vx: (Math.random() - .5) * 6, vy: -10 - Math.random() * 10, life: 1.4 + Math.random() * .8, age: 0, r: 2 + Math.random() * 2 }); };
  function reset(i, why) {
    si = i; S = stage(SEQ[i]); deer.x = S.start; deer.why = ''; deer.calm = 0;
    tilt = tiltT = 0; drag = null; deadT = 0; cut = 0; refill = 0; slide.fill(0); steam.length = 0; inflow.w = inflow.s = 0;
    // 业主（2026-12-08）：重来时灯也要回到开头的位置
    L.x = L.tx = LAMP0.x; L.y = L.ty = LAMP0.y; T = tempOf(skyOf(L).d);
    log.state(why || ('第 ' + (i + 1) + ' 段开始'));
  }
  reset(0);

  const solidTop = k => S.gnd[k] - S.ice[k] - S.snow[k];
  const surf = x => solidTop(idx(x));
  const inCols = (x, a, b) => x >= a && x <= b;
  const inBucket = k => S.bucket && inCols(colX(k), S.bucket.x0, S.bucket.x1);
  const load = () => S.bucket ? S.bucket.snow + S.bucket.water + S.bucket.ice : 0;
  const treeDown = () => S.tree && S.tree.down && S.tree.fall >= 1;
  const bridgeDown = () => S.bridge && S.bridge.down && S.bridge.a <= .001;
  const walkY = x => {
    if (S.crack && treeDown() && inCols(x, S.crack.x0 - 4, S.crack.x1 + 4)) return G0 - 3;
    if (S.gorge && bridgeDown() && inCols(x, S.gorge.x0 - 4, S.gorge.x1 + 4)) return G0 - 3;
    return surf(x);
  };

  function down(x, y) {
    if (y > BASE_Y - 6) { drag = { x, t0: tiltT }; return; }
    L.tx = x; L.ty = y - 40;
  }
  function move(x, y, d) {
    if (!d) return;
    if (drag) { tiltT = clamp(drag.t0 + (x - drag.x) / 150, -MAXTILT, MAXTILT); return; }
    L.tx = x; L.ty = y - 40;
  }
  function up() { if (drag) { log.attempt('倾斜到 ' + Math.round(tilt * 57) + '°'); drag = null; } }

  // 落进吊桶那几列的东西直接进桶（桶就挂在崖口正下方）
  function put(arr, name, j, m) { if (inBucket(j)) { S.bucket[name] += m; inflow[name] += m; } else arr[j] += m; }
  function flowSnow(dt) {
    if (S.packed) return 0;
    const s = Math.sin(tilt), c = Math.cos(tilt);
    for (let k = 0; k < N; k++) slide[k] = Math.max(0, slide[k] - dt);
    const U = k => -(colX(k) * s + solidTop(k) * c);
    const free = k => Math.max(0, S.snow[k] - Math.max(0, S.gnd[k] - G0));   // 落进坑里的雪卡住压实（正式版）
    let moved = 0;
    const its = Math.max(1, Math.min(24, Math.round(dt * 60 * 8)));
    for (let it = 0; it < its; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      const thr = (slide[k] > 0 || slide[j] > 0) && Math.abs(tilt) > .25 ? REPOSE_DYN : REPOSE;
      if (d > thr && free(k) > 0) { const m = Math.min(free(k), (d - thr) * RATE); S.snow[k] -= m; put(S.snow, 'snow', j, m); moved += m; if (m > .02) slide[k] = slide[j] = .35; }
      else if (-d > thr && free(j) > 0) { const m = Math.min(free(j), (-d - thr) * RATE); S.snow[j] -= m; put(S.snow, 'snow', k, m); moved += m; if (m > .02) slide[k] = slide[j] = .35; }
    }
    return moved / (its / 3);
  }
  function flowWater() {
    const s = Math.sin(tilt), c = Math.cos(tilt);
    const U = k => -(colX(k) * s + (solidTop(k) - S.water[k]) * c);
    for (let it = 0; it < 4; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      if (d > .2 && S.water[k] > 0) { const m = Math.min(S.water[k], d * .24); S.water[k] -= m; put(S.water, 'water', j, m); wflux[k] += m; wflux[j] += m; wdir[k] += m; wdir[j] += m; }
      else if (-d > .2 && S.water[j] > 0) { const m = Math.min(S.water[j], -d * .24); S.water[j] -= m; put(S.water, 'water', k, m); wflux[k] += m; wflux[j] += m; wdir[k] -= m; wdir[j] -= m; }
    }
  }
  const sum = (a, f) => a.reduce((s, v, k) => s + (f(k) ? v : 0), 0);

  function update(dt, t) {
    L.tx = clamp(L.tx, 12, W - 12); L.ty = clamp(L.ty, 40, BASE_Y - 30);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    const dd = dist(L.x, L.y, C.x, C.y); if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    if (!drag) tiltT = approach(tiltT, 0, 1.6, dt);   // 正式版：松手后摇篮慢慢摆回水平
    tilt = approach(tilt, tiltT, 7, dt);
    const sky = skyOf(L);
    const T0 = T; T = approach(T, tempOf(sky.d), tempOf(sky.d) < T ? 1.9 : 1.3, dt);
    if (T0 <= .3 && T > .3) log.state('球里变暖'); if (T0 >= -.3 && T < -.3) log.state('球里变冷');
    pulse = Math.max(0, pulse - dt); puff += dt;
    if (cut > 0) { cut -= dt; if (cut <= 0) { if (si < SEQ.length - 1) reset(si + 1); else done(); } return; }
    if (refill > 0) { const r0 = refill; refill -= dt; if (r0 > 1.2 && refill <= 1.2) { const keep = refill; reset(si, '这一段回到开头（灯也回到原位）'); refill = keep; } return; }   // 暗下去 → 换回开头 → 亮起来
    const warm = T > .3, cold = T < -.3, up = sky.up;

    const cs = Math.cos(-tilt), sn = Math.sin(-tilt);
    const ldir = [sky.dir[0] * cs - sky.dir[1] * sn, sky.dir[0] * sn + sky.dir[1] * cs];
    // 化与冻：和第 3 关前半段一样
    for (let k = 0; k < N; k++) { wflux[k] = 0; wdir[k] = 0; }
    inflow.water = inflow.snow = 0;
    let melted = 0;
    for (let k = 0; k < N; k++) {
      if (S.snow[k] > .2 && warm && up && litAt(colX(k), solidTop(k) - 1, ldir, surf, [], inPoly)) { const m = Math.min(S.snow[k], dt * 4); S.snow[k] -= m; S.water[k] += m; melted += m; if (Math.random() < m * .5) puffAt(colX(k), solidTop(k) - S.water[k], 1); }
      if (cold && S.water[k] > 0) { const f = Math.min(S.water[k], dt * 4); S.water[k] -= f; S.ice[k] += f; }
      if (warm && S.ice[k] > 0) { const f = Math.min(S.ice[k], dt * 3.5); S.ice[k] -= f; S.water[k] += f; if (Math.random() < .5) puffAt(colX(k), solidTop(k) - S.water[k], 1); if (!S.iceLog) { S.iceLog = true; log.state('冰在化'); } }   // 冰化得慢一点（约 3 秒），看得出在化
    }
    if (melted > .5 && !S.meltLog) { S.meltLog = true; log.state('雪被晒化成水'); }
    const moved = flowSnow(dt); flowWater();
    flowAmt = approach(flowAmt, Math.min(1, moved * 2.5), 6, dt);
    if (S.fill) { let full = true; for (let k = 0; k < N; k++) if (inCols(colX(k), S.fill.x0, S.fill.x1) && solidTop(k) > G0 + 6) full = false; if (full !== lastFill) { lastFill = full; log.state(full ? '裂缝被填平' : '裂缝又空了'); } }
    // 平滑一下，画的时候不闪
    inflow.w = approach(inflow.w, Math.min(1, inflow.water / Math.max(dt, 1e-3) / 20), 8, dt);
    inflow.s = approach(inflow.s, Math.min(1, inflow.snow / Math.max(dt, 1e-3) / 20), 8, dt);
    if (!S.flux) S.flux = new Float32Array(N);
    for (let k = 0; k < N; k++) S.flux[k] = approach(S.flux[k], Math.min(1, wflux[k] / Math.max(dt, 1e-3) / 6) * Math.sign(wdir[k] || 1), 6, dt);
    if (S.bucket) updBucket(dt, warm, cold, up, ldir);
    if (S.ball) updBall(dt, warm, ldir, up);
    checkDead(dt);

    // 鹿：和正式版一样，球还斜着、雪还在流就站着等
    if (!up) { if (deer.why !== 'dark') { deer.why = 'dark'; log.attempt('天黑，鹿停下'); } return; }
    const settled = Math.abs(tilt) < .12 && flowAmt < .08;
    deer.calm = settled ? deer.calm + dt : 0;
    if (deer.calm < .45) return;
    const ahead = deer.x + 6, b = blockedAt(ahead);
    const step = Math.abs(walkY(ahead) - walkY(deer.x + 3));
    if (!b && step < 9 && deer.x < S.goal) { deer.x += 30 * dt; deer.walk += dt * 9; deer.face = 1; deer.why = ''; }
    else if (deer.x < S.goal) { const why = b || 'steep'; if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ powder: '粉雪太深', water: '前面是水', hole: '前面是坑', gorge: '深谷，桥还竖着', crack: '裂缝', steep: '太陡' })[why]); } }
    if (deer.x >= S.goal) { log.state('第 ' + (si + 1) + ' 段完成'); audio.swell && audio.swell(); audio.pluck && audio.pluck(4 + si, .7); cut = 1.4; }
  }
  function blockedAt(x) {
    const k = idx(x);
    if (S.gorge && inCols(x, S.gorge.x0 - 2, S.gorge.x1 + 2)) return bridgeDown() ? '' : 'gorge';
    if (S.crack && inCols(x, S.crack.x0 - 2, S.crack.x1 + 2)) return treeDown() ? '' : 'crack';
    if (S.water[k] > 2.5) return 'water';
    if (solidTop(k) > G0 + 6) return 'hole';
    if (S.snow[k] > POWDER && S.gnd[k] <= G0 + 1) return 'powder';
    return '';
  }

  // ② 吊桶 + 吊桥：桶越重，对岸竖着的桥越往这边倒；重到够了，桥翻过去落下
  function updBucket(dt, warm, cold, up, ldir) {
    const B = S.bucket, Br = S.bridge, p = clamp(load() / S.need, 0, 1);
    const mx = (B.x0 + B.x1) / 2, by = G0 + 16 + 34 * p;
    if (warm && up && B.snow > 0 && litAt(mx, by - 2, ldir, surf, [], inPoly)) { const m = Math.min(B.snow, dt * 4); B.snow -= m; B.water += m; }
    if (cold && B.water > 0) { const f = Math.min(B.water, dt * 4); B.water -= f; B.ice += f; }
    if (warm && B.ice > 0) { const f = Math.min(B.ice, dt * 3.5); B.ice -= f; B.water += f; if (Math.random() < .4) puffAt(mx, by, 1); }
    const d0 = B.drop; B.drop = approach(B.drop, Br.down ? 1 : p, 3, dt);
    if (Math.abs(B.drop - d0) > .0005) B.creak = .4; else B.creak = Math.max(0, B.creak - dt);
    if (!Br.down) {
      Br.a = approach(Br.a, Math.PI / 2 + .45 * (1 - p), 3, dt);
      if (p > .05 && !B.moved) { B.moved = true; log.state('吊桶变重，桥开始往这边倾'); }
      if (p >= 1) { Br.down = true; Br.av = 0; log.state('桥翻过去，往下落'); }
    } else if (Br.a > 0) {
      Br.av += dt * 5.5; Br.a = Math.max(0, Br.a - Br.av * dt);
      if (Br.a <= 0) { log.state('吊桥"咚"地落下，搭在崖口'); audio.step && audio.step(1); audio.wick && audio.wick(.6); }
    }
  }

  // ③ 雪球（同灰盒 l4b：同一套物理，每换一次方向算新的一趟，一趟最多长 2.4）
  function updBall(dt, warm, ldir, up) {
    const B = S.ball, TR = S.tree;
    if (TR && TR.down) TR.fall = Math.min(1, TR.fall + dt * 1.4);
    if (B.gone > 0) { B.gone -= dt; if (B.gone <= 0) { B.x = B.home; B.v = 0; B.r = 8; B.big = false; } return; }
    const k = idx(B.x), slope = (surf(B.x + 3) - surf(B.x - 3)) / 6;
    B.v += 300 * (Math.sin(tilt) + Math.cos(tilt) * slope * .9) * dt;
    const onIce = S.ice[k] > 1 && S.snow[k] < .5;
    B.v *= Math.exp(-(onIce ? .05 : S.snow[k] > 1 ? .9 : .5) * dt);
    B.x += B.v * dt; B.spin += B.v * dt / B.r;
    const dir = Math.sign(B.v); if (dir && dir !== B.dir) { B.dir = dir; B.pass = 0; }
    if (S.snow[k] > 1 && Math.abs(B.v) > 8 && B.r < 14 && (B.pass || 0) < 2.4) { const m = Math.min(S.snow[k] - .5, Math.abs(B.v) * dt * .06, (2.4 - (B.pass || 0)) / .8); S.snow[k] -= m; B.pass = (B.pass || 0) + m * .8; B.r = Math.min(14, B.r + m * .8); if (B.r > 11 && !B.big) { B.big = true; log.state('雪球滚大了'); } }
    if (warm && up && litAt(B.x, surf(B.x) - B.r * 2, ldir, surf, [], inPoly)) { B.r -= dt * 1.2; S.water[k] += dt * 5; if (B.r < 4) { B.gone = 2.5; B.big = false; log.attempt('雪球晒化了'); return; } }
    if (S.pit && inCols(B.x, S.pit.x0 + 4, S.pit.x1 - 4) && pitWater() > 1.5) { B.gone = 2; B.big = false; log.attempt('雪球沉进湖水里'); audio.step && audio.step(.4); return; }
    if (TR && !TR.down && B.x + B.r > TR.x - 3 && B.v > 0) {
      if (B.r >= 11 && B.v > 60) { TR.down = true; log.state('雪球撞倒枯树，树横在裂缝上'); audio.wick && audio.wick(.8); audio.step && audio.step(1); }
      else { if (B.v > 20) log.attempt(B.r < 11 ? '雪球太小，弹回来' : '雪球太慢，弹回来'); B.v = -B.v * .35; B.x = TR.x - 3 - B.r; }
    }
    if (S.crack && inCols(B.x, S.crack.x0, S.crack.x1) && !treeDown()) { B.gone = 2; log.attempt('雪球掉进裂缝'); return; }
    B.x = clamp(B.x, X0 + B.r, X0 + (N - 1) * DX - B.r);
  }
  const pitCols = f => { let s = 0, n = 0; for (let k = 0; k < N; k++) if (inCols(colX(k), S.pit.x0, S.pit.x1)) { s += f(k); n++; } return s / n; };
  const pitWater = () => pitCols(k => S.water[k]);

  // 死局：材料真的不够了 → 这一段回到开头（灯和倾斜也回原位）
  function checkDead(dt) {
    let dead = false;
    if (S.kind === 'weight' && !S.bridge.down) {
      const left = sum(S.snow, k => colX(k) < S.gorge.x0) + sum(S.water, k => colX(k) < S.gorge.x0) + sum(S.ice, k => colX(k) < S.gorge.x0);
      dead = load() + left < S.need && flowAmt < .05;   // 掉进深谷底的雪拿不回来了
      if (dead && deadT === 0) log.attempt('剩下的雪不够把桥拉下来');
    } else if (S.kind === 'tree' && !S.tree.down) {
      const lvl = pitCols(k => S.water[k] + S.ice[k] + S.snow[k]);
      const snowLeft = sum(S.snow, () => true);
      dead = lvl < 4 || (snowLeft < 3 && S.ball.r < 11);
      if (dead && deadT === 0) log.attempt(lvl < 4 ? '湖水洒光了' : '路上的雪没了，雪球长不大');
    }
    deadT = dead ? deadT + dt : 0;
    if (deadT > 2) { refill = 2.4; deadT = 0; }
  }

  function tips() {
    switch (S.kind) {
      case 'pour': return ['按住底座左右拖，球会倾斜', '往右拖住，等雪堆流进裂缝', '雪化成水流进裂缝也行，拿远灯让它冻住'];
      case 'weight': return ['桥被崖口下的木桶拉着，桶越重，桥越往这边倒', '雪堆倒进去还不够，左边洼地里还冻着一汪冰', '冰倒不出来：先用灯把它晒化，再往右斜，水就流进桶里'];
      default: return ['雪球要滚大、滚快，才撞得倒枯树', '先把灯拿远，让湖结冰', '往右冲一次，再往左拖回来，多滚几次'];
    }
  }
  function hint() { pulse = 1; }

  function draw(g, t) {
    g.fillStyle = '#0d121a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#16120e'; g.fillRect(0, BASE_Y + 40, W, H);
    const sky = skyOf(L);
    g.save(); clipInside(g);
    drawSky(g, T, sky, 0, pulse);
    g.translate(C.x, C.y); g.rotate(tilt); g.translate(-C.x, -C.y);
    const shade = (sky.up ? 1 : .35) * (.6 + .4 * clamp((T + 1) / 2, 0, 1));
    const rgb = (r, gg, b) => `rgb(${r * shade | 0},${gg * shade | 0},${b * shade | 0})`;
    g.fillStyle = rgb(110, 100, 95);
    g.beginPath(); g.moveTo(colX(0) - 40, 900);
    for (let k = 0; k < N; k++) g.lineTo(colX(k), S.gnd[k]);
    g.lineTo(colX(N - 1) + 40, S.gnd[N - 1]); g.lineTo(colX(N - 1) + 40, 900); g.fill();
    for (let k = 0; k < N; k++) {
      const x = colX(k); let y = S.gnd[k];
      if (S.ice[k] > .2) { g.fillStyle = 'rgba(190,228,248,.95)'; g.fillRect(x - DX / 2, y - S.ice[k], DX + .6, S.ice[k]); y -= S.ice[k]; }
      if (S.snow[k] > .2) { g.fillStyle = rgb(244, 247, 252); g.fillRect(x - DX / 2, y - S.snow[k], DX + .6, S.snow[k]); y -= S.snow[k]; }
      if (S.water[k] > .2) { g.fillStyle = 'rgba(70,120,175,.85)'; g.fillRect(x - DX / 2, y - S.water[k], DX + .6, S.water[k]); }
    }
    drawStream(g, t);
    if (S.bucket) drawRig(g, t, rgb);
    if (S.tree) {
      const TR = S.tree; g.save(); g.translate(TR.x, G0); g.rotate(TR.fall * Math.PI / 2);
      g.strokeStyle = '#5b4632'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -56); g.moveTo(0, -30); g.lineTo(-10, -42); g.moveTo(0, -38); g.lineTo(9, -48); g.stroke();
      g.restore();
    }
    if (S.ball && S.ball.gone <= 0) {
      const B = S.ball, by = surf(B.x) - B.r;
      circle(g, B.x, by, B.r, '#f2f6fb', 'rgba(150,170,200,.6)');
      g.strokeStyle = 'rgba(150,170,200,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(B.x, by); g.lineTo(B.x + Math.cos(B.spin) * B.r * .8, by + Math.sin(B.spin) * B.r * .8); g.stroke();
    }
    g.save(); g.translate(deer.x, walkY(deer.x)); drawDeer(g, 0, 0, .62, '#5a3d2a', deer.face, deer.walk); g.restore();
    if (deer.why === 'powder') { const p = (puff % .9) / .9, px = deer.x + 9; for (let i = 0; i < 4; i++) circle(g, px + i * 3 - 3 + p * 6, surf(px) - 3 - p * (8 + i * 3), 1.4, `rgba(255,255,255,${(1 - p) * .9})`); }
    glow(g, S.goal + 6, walkY(S.goal + 6) - 14, 18, 'rgba(255,230,170,A)', .3);
    drawSteam(g);
    g.restore();
    if (!sky.up) { g.save(); clipInside(g); g.fillStyle = 'rgba(2,4,10,.5)'; g.fillRect(C.x - R, C.y - R, 2 * R, 2 * R); g.restore(); }
    drawGlass(g, T, t);
    drawBase(g, tilt);
    if (refill > 0) { g.fillStyle = `rgba(6,8,12,${1 - Math.abs(refill - 1.2) / 1.2})`; g.fillRect(0, 0, W, H); }
    drawLantern(g, L.x, L.y, t, 1, T > 0 ? '255,190,110' : '200,220,255');
    SEQ.forEach((_, i) => circle(g, W / 2 + (i - 1) * 10, 44, 2, i <= si ? '#c9a45a' : '#3a4250'));
  }

  // 流动的水：沿着水面画一道亮线，上面的亮点顺着水流的方向走
  function drawStream(g, t) {
    if (!S.flux) return;
    let k = 0;
    while (k < N) {
      if (Math.abs(S.flux[k]) < .06) { k++; continue; }
      const k0 = k; let a = 0, dir = 0;
      while (k < N && Math.abs(S.flux[k]) >= .06) { a = Math.max(a, Math.abs(S.flux[k])); dir += S.flux[k]; k++; }
      const pts = []; for (let i = k0; i < k; i++) pts.push([colX(i), solidTop(i) - Math.max(1.2, S.water[i])]);
      if (pts.length === 1) pts.push([pts[0][0] + DX * Math.sign(dir || 1), pts[0][1]]);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = `rgba(90,150,215,${.55 + .4 * a})`; g.lineWidth = 2.6;
      g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
      g.setLineDash([2, 6]); g.lineDashOffset = -t * 40 * Math.sign(dir || 1);
      g.strokeStyle = `rgba(220,240,255,${.8 * a})`; g.lineWidth = 1.4;
      g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
      g.setLineDash([]);
    }
  }
  // 水汽：化的地方冒出来，慢慢往上飘、散开
  function drawSteam(g) {
    for (let i = steam.length - 1; i >= 0; i--) {
      const p = steam[i]; p.age += 1 / 60; if (p.age > p.life) { steam.splice(i, 1); continue; }
      p.x += p.vx / 60 + Math.sin(p.age * 3 + i) * .15; p.y += p.vy / 60; p.vy *= .99;
      const f = p.age / p.life;
      circle(g, p.x, p.y, p.r * (1 + f * 1.6), `rgba(235,240,248,${.38 * (1 - f) * Math.min(1, f * 6)})`);
    }
  }

  // 吊桶、滑轮、绳子、吊桥
  function drawRig(g, t, rgb) {
    const B = S.bucket, Br = S.bridge;
    const px = 184, py = G0 + 2;                       // 崖口的滑轮
    const bw = B.x1 - B.x0 + 2, bh = 22, mx = (B.x0 + B.x1) / 2 + 2;
    const bTop = G0 + 14 + 34 * B.drop + (B.creak > 0 ? Math.sin(t * 40) * .6 : 0);
    // 桥：铰链在对岸崖口，a = π/2 竖直，a = 0 平躺搭到这边；桥头 = (hx − cos a·len, G0 − sin a·len)
    const bx2 = Br.hx - Math.cos(Br.a) * Br.len, by2 = G0 - Math.sin(Br.a) * Br.len;
    // 木桩和滑轮
    g.fillStyle = '#5b4632'; g.fillRect(px - 6, G0 - 2, 5, 12);
    g.strokeStyle = '#c8b48a'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(bx2, by2); g.lineTo(px, py - 4); g.lineTo(px + 4, py); g.lineTo(mx, bTop - 8); g.stroke();
    circle(g, px, py, 4.5, '#3a3a40', '#9a9aa4');
    // 吊桥
    g.save(); g.translate(Br.hx, G0); g.rotate(Br.a);
    g.fillStyle = '#8a6440'; g.fillRect(-Br.len, -5, Br.len, 6); g.strokeStyle = '#5b4632'; g.lineWidth = 1; g.strokeRect(-Br.len, -5, Br.len, 6);
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(-i * Br.len / 8, -5); g.lineTo(-i * Br.len / 8, 1); g.stroke(); }
    g.restore();
    g.fillStyle = '#5b4632'; g.fillRect(Br.hx + 28, G0 - 60, 4, 60);   // 对岸撑着桥的木桩（桥开局斜靠在上面）
    // 吊桶（里面：冰、雪、水，按量画高）
    const inner = bh - 3, tot = Math.max(1, S.need * 1.6), hOf = v => Math.min(inner, v / tot * inner);
    let y = bTop + bh - 1;
    const fillBand = (v, col) => { const h = hOf(v); if (h > .3) { g.fillStyle = col; g.fillRect(mx - bw / 2 + 2, y - h, bw - 4, h); y -= h; } };
    fillBand(B.ice, 'rgba(190,228,248,.95)'); fillBand(B.snow, rgb(244, 247, 252)); fillBand(B.water, 'rgba(70,120,175,.85)');
    g.strokeStyle = '#b08a52'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(mx - bw / 2, bTop); g.lineTo(mx - bw / 2 + 3, bTop + bh); g.lineTo(mx + bw / 2 - 3, bTop + bh); g.lineTo(mx + bw / 2, bTop); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.arc(mx, bTop, bw / 2, Math.PI, 0); g.stroke();   // 提手
    // 从崖口落进桶里的水和雪
    const fx0 = 187, fy0 = G0 + 1, fy1 = bTop + bh * .5;
    if (inflow.w > .03) {
      g.strokeStyle = `rgba(90,150,215,${.5 + .45 * inflow.w})`; g.lineWidth = 1.5 + 2 * inflow.w;
      g.beginPath(); g.moveTo(fx0, fy0); g.quadraticCurveTo(fx0 + 4, fy0 + 6, fx0 + 5, fy1); g.stroke();
      g.setLineDash([2, 7]); g.lineDashOffset = -t * 90; g.strokeStyle = `rgba(220,240,255,${.8 * inflow.w})`; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(fx0, fy0); g.quadraticCurveTo(fx0 + 4, fy0 + 6, fx0 + 5, fy1); g.stroke(); g.setLineDash([]);
    }
    if (inflow.s > .03) for (let i = 0; i < 10; i++) { const q = (t * 1.8 + i * .1) % 1; circle(g, fx0 + 2 + q * 6 + Math.sin(i * 7) * 3, fy0 + q * (fy1 - fy0), 1.4, `rgba(245,248,252,${.9 * inflow.s})`); }
  }

  const dbg = { lamp(x, y) { L.tx = L.x = x; L.ty = L.y = y; }, tilt(v) { tiltT = v; }, seg(i) { reset(i); }, get deer() { return deer; }, get S() { return S; }, get T() { return T; }, load };
  return { dbg, update, draw, down, move, up, hint, tips, get operable() { return cut <= 0 && refill <= 0; } };
}
