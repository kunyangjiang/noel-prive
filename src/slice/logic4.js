// 垂直切片 · 第 4 关的规则（纯逻辑）。三段：①雪倒进裂缝 ②配重吊桥 ③雪球撞倒枯树
// 摇篮底座：按住拖动就倾斜，松手会慢慢摆回水平（像真的摇篮）。
// 业主（2026-12-08）：原来这一关的"暖雪变黏"和第 3 关的"暖雪化成水"矛盾，很多人卡住。现在和第 3 关同一套规则——
//   雪：干粉，球一斜就滑；暖 + 晒到 → 化成水        水：往低处流；冷 → 结冰        冰：不动，能踩；暖 → 化回水
// 不偷偷关掉融化：①化成的水往两边球壁流走，雪不够填平裂缝就暗一下重来（业主 2026-12-08：这一段只靠倒雪过）；②化成水一样流进吊桶；③路上的雪被晒光了，这一段暗一下回到开头（灯也回原位）。
import { C, R, skyOf, tempOf, litAt, inPoly, clamp, approach, lampRate } from './geom.js';

export const G0 = 530, X0 = 42, DX = 4, N = 77;
export const colX = i => X0 + i * DX;
const idx0 = x => Math.round((x - X0) / DX);
export const MAXTILT = .8;
const REPOSE = 2.3;       // 粉雪起滑的坡度（静止时能堆这么陡）
const REPOSE_DYN = 1.7;    // 一旦滑起来，要滑到这么缓才停：像细沙一样"哗"一下整片泻下去，不是一点一点挪（试玩反馈：像稀泥）
const RATE = .2;         // 每一步搬走超出部分的比例（< .5 才稳定）
const GROW = 2.4;   // 雪球每滚一趟最多长这么多：一趟不够撞倒树（要 11），得滚回去再滚一次（试玩反馈：一次就撞倒太简单）
const MELT = 4, THAW = 3.5, FREEZE = 4;   // 深的地方按比例加快：一堆雪、一坑水、一层冰，不管多厚都在约 3 秒内化完/冻透，彼此协调（深裂缝原来要冻 6 秒多）
// 每秒化/解冻/结冰多少。业主（2026-12-08）：原来 10/5/14 太快、快慢不一，不协调——三种放慢、拉到相近：一层冰、一小堆雪大约 3–4 秒
const POWDER = 16;

export function stage(i) {
  const gnd = new Array(N).fill(G0), snow = new Array(N).fill(0), water = new Array(N).fill(0), ice = new Array(N).fill(0), wet = new Array(N).fill(0);
  const S = { i, gnd, snow, water, ice, wet, rocks: [], pond: null, start: 60, goal: 330, ball: null, tree: null, crack: null, fill: null, basin: null, gorge: null, bucket: null, bridge: null, need: 0 };
  const each = (a, b, f) => { for (let k = 0; k < N; k++) { const x = colX(k); if (x >= a && x <= b) f(k, x); } };
  if (i === 0) {
    // 业主（2026-12-08 定）：这一段只靠倾斜过——把雪堆倒进裂缝。雪照样会被晒化，但化成的水顺着地势往左右两边球壁流走，灌不进裂缝；
    // 剩下的雪不够填平裂缝了，这一段就暗一下、回到开头（和雪球那段一样）
    S.goal = 290; // 倒多了的雪会堆在右边的球壁下，终点停在它前面
    each(42, 158, (k, x) => gnd[k] = G0 - 5 * (x - 42) / 116);   // 裂缝两岸略高、往两边球壁低下去：水往外流，不往裂缝里流
    each(198, 346, (k, x) => gnd[k] = G0 - 5 * (346 - x) / 148);
    S.fill = { x0: 162, x1: 194 };
    S.drain = [[42, 50], [334, 346]];   // 球壁根下：流到这里的水渗走
    each(162, 194, k => gnd[k] = 555);
    each(44, 156, (k, x) => snow[k] = Math.max(0, 20 * (1 - Math.abs(x - 100) / 56)));   // 倒进去刚好填平、略有富余
    S.fillNeed = 240;   // 一开始约 280。裂缝 9 列、深 25 要 225，倒进去还会一头高一头低：剩下的雪少于 240 就填不平了
    } else if (i === 1) {
    // 配重吊桥（业主 2026-12-08 定）：对岸的桥竖着，绳子绕过崖口的滑轮拴在吊桶上，桶越重桥越往这边倒，最后落下。
    // 重量分在两处，单靠倾斜或单靠灯都不够：
    //   ① 鹿面前一小堆粉雪：往右倒进桶（或晒化流进去），桥立起来一大半，还差一点
    //   ② 左边洼地里冻着一汪冰：冰不会滑；晒化成水还待在洼里，再往右斜，水才漫过洼沿、顺坡流进桶
    // 先后随便；水半路被冻住，再晒化就接着流。没有死局
    // 洼地在左边一块石台上：放在地面高度时被球前沿挡住、几乎看不见（试玩 2026-12-08），抬高一截
    each(42, 48, k => gnd[k] = 496);
    S.basin = { x0: 52, x1: 80 };
    each(52, 80, k => { gnd[k] = 516; ice[k] = 14; });   // 冰面比洼沿低一截：放平时化出来的水待在洼里
    gnd[idx0(84)] = 500; gnd[idx0(88)] = 510;           // 石台右沿，往下一个陡坎
    each(92, 182, (k, x) => gnd[k] = 520 + 10 * (x - 92) / 90);   // 再往崖口一路缓缓低下去：水会顺坡流进吊桶
    each(124, 178, (k, x) => snow[k] = Math.max(0, Math.min(14, (x - 122) * .55, (180 - x) * .55)));
    S.gorge = { x0: 186, x1: 262, floor: 612 };
    each(186, 262, k => gnd[k] = 612);
    S.bucket = { x0: 186, x1: 210, snow: 0, water: 0, ice: 0, drop: 0, creak: 0 };
    S.bridge = { hx: 264, len: 80, a: Math.PI / 2 + .45, av: 0, down: false };   // a：π/2 竖直，0 平躺搭到这边；开局往右斜靠在木桩上
    S.need = 150; S.start = 100; S.goal = 328;
  } else {
    // 业主（2026-12-08）：鹿进场时身子露在玻璃外——起点原来 46，球在这一高度的内半径只到约 41，鹿身子往后伸出玻璃；
    // 三段都改成和第 1 段一样从 60 起步，雪球和它的小土包跟着往右挪，和鹿的间距不变；终点也收回到 328（再右鹿头会伸出去）
    S.start = 60; S.goal = 328;
    each(66, 82, (k, x) => gnd[k] = G0 + 3 * (1 - Math.abs(x - 74) / 8));
    each(96, 150, k => snow[k] = 6);
    S.pond = { x0: 160, x1: 230, ice: 0 };
    each(160, 230, k => gnd[k] = 534);
    S.crack = { x0: 272, x1: 310 };
    each(272, 310, k => gnd[k] = 580);
    S.tree = { x: 262, fall: 0, down: false };
    S.packed = true;   // 路上的薄雪是压实的：不流，只让雪球滚起来粘走（晒到一样会化）
    S.ball = { x: 74, v: 0, r: 8, sink: 0, home: 74, roll: 0, cap: 8 + GROW, rest: 0 };
  }
  S.flux = new Float32Array(N);              // 每列水流的强弱和方向（画水流用）
  S.inflow = { water: 0, snow: 0 };          // 这一刻正落进吊桶的水和雪（画用）
  S.melt = new Float32Array(N);              // 这一刻每列化了多少（冒水汽用）
  return S;
}

export function createLogic4({ log, fx }) {
  let S = stage(0);
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  const W = { T: 0, tilt: 0, tiltT: 0, holding: false, flow: 0, sky: null, done: false, stageDone: false, refill: 0, L0: null };
  const deer = { x: 50, walk: 0, face: 1, why: '', moving: false, calm: 0 };
  let lastFill = false, time = 0, lastTiltLog = 0, deadT = 0;
  const seen = new Set(); const once = (k, m) => { if (!seen.has(k)) { seen.add(k); log.state(m); } };

  function setStage(i) { S = stage(i); deer.x = S.start; deer.why = ''; W.tilt = W.tiltT = 0; W.stageDone = false; W.refill = 0; deadT = 0; W.L0 = null; seen.clear(); log.state('第 4 关第 ' + (i + 1) + ' 段开始'); }
  const idx = x => clamp(Math.round((x - X0) / DX), 0, N - 1);
  const solidTop = k => S.gnd[k] - S.ice[k] - S.snow[k];
  const surf = x => solidTop(idx(x));
  // 冷下来、一坑水大半冻成冰：表面已经是一层冰壳，鹿能踩（业主 2026-12-08：结了冰鹿还站两三秒——原来要整坑冻透才算能走）
  const crust = k => W.T < -.3 && S.ice[k] > 1 && S.ice[k] > S.water[k];
  const walkTop = k => solidTop(k) - (crust(k) ? S.water[k] : 0);
  const inCols = (x, a, b) => x >= a && x <= b;
  const inBucket = k => S.bucket && inCols(colX(k), S.bucket.x0, S.bucket.x1);
  const dryAt = x => S.dry && S.dry.some(([a, b]) => x >= a && x <= b);
  const inPond = k => S.pond && inCols(colX(k), S.pond.x0, S.pond.x1);
  const load = () => S.bucket ? S.bucket.snow + S.bucket.water + S.bucket.ice : 0;
  const treeBridge = () => S.tree && S.tree.down && S.tree.fall >= 1;
  const bridgeDown = () => S.bridge && S.bridge.down && S.bridge.a <= .001;
  const walkY = x => {
    if (S.crack && treeBridge() && inCols(x, S.crack.x0 - 4, S.crack.x1 + 4)) return G0 - 3;
    if (S.gorge && bridgeDown() && inCols(x, S.gorge.x0 - 4, S.gorge.x1 + 4)) return G0 - 3;
    return walkTop(idx(x));
  };

  // 落进吊桶那几列的东西直接进桶（桶就挂在崖口正下方）；流进湖里的水汇进湖
  function put(arr, name, j, m) {
    if (inBucket(j)) { S.bucket[name] += m; S.inflow[name] += m; }
    else if (name === 'water' && inPond(j)) { /* 汇进湖里 */ }
    else arr[j] += m;
  }
  const slide = new Float32Array(N);   // 每一列"还在滑"的余量（秒）：滑起来的雪带着旁边的一起走
  function flowSnow(dt) {
    if (S.packed) return 0;
    const s = Math.sin(W.tilt), c = Math.cos(W.tilt);
    for (let k = 0; k < N; k++) slide[k] = Math.max(0, slide[k] - dt);
    const U = k => -(colX(k) * s + solidTop(k) * c);
    // 落进坑里的雪会卡住压实：低于地面的那一截不再流走（试玩后改：不用掐时机松手）
    const free = k => Math.max(0, S.snow[k] - Math.max(0, S.gnd[k] - G0));
    let moved = 0;
    // 步数跟着帧时长走：手机掉到 30 帧时流得一样快
    const its = Math.max(1, Math.min(24, Math.round(dt * 60 * 8)));
    for (let it = 0; it < its; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      const thr = (slide[k] > 0 || slide[j] > 0) && Math.abs(W.tilt) > .25 ? REPOSE_DYN : REPOSE;   // 只有真的倾斜着才会整片泻下去；放平以后照常按静止的坡度停住
      if (d > thr && free(k) > 0) { const m = Math.min(free(k), (d - thr) * RATE); S.snow[k] -= m; put(S.snow, 'snow', j, m); moved += m; if (m > .02) slide[k] = slide[j] = .35; }
      else if (-d > thr && free(j) > 0) { const m = Math.min(free(j), (-d - thr) * RATE); S.snow[j] -= m; put(S.snow, 'snow', k, m); moved += m; if (m > .02) slide[k] = slide[j] = .35; }
    }
    return moved / (its / 3);   // W.flow 的刻度保持和原来一样（鹿等雪停用的是它）
  }
  const wflux = new Float32Array(N), wdir = new Float32Array(N), wdel = new Float32Array(N);
  function flowWater(dt) {
    const s = Math.sin(W.tilt), c = Math.cos(W.tilt);
    // 水会渗过粉雪往下流（真雪也是这样）：雪堆不当堤坝。原来雪堆从顶上化，左半边的水顺着雪堆的左坡流到鹿脚下的球壁边积成一大汪、冻在那里，裂缝里反而不够（业主 2026-12-08：结了冰鹿还是不走）
    const U = k => -(colX(k) * s + (S.gnd[k] - S.ice[k] - S.water[k]) * c);
    // 业主（2026-12-08）：化出来的水在坡上摊成一片、慢慢挪着走，没必要。坡上的水要很快顺坡流走（门槛 .2 → .04、搬得快一点），只在坑里积起来
    // 业主（2026-12-08）：水流去桶里看不见——原来按列顺着扫一遍就能把水从坡顶一口气搬到坡底（一帧之内"瞬移"进桶），坡上从来没有水。
    // 改成每一步先算好再一起搬：水一步最多走一列，真的一路流过去，坡上看得见一道水流
    // 坡上的水顺着坡一路快快地淌下去（不在坡上积成一片）；坑里的水按水面高低慢慢找平
    const Ub = k => -(colX(k) * s + (S.gnd[k] - S.ice[k]) * c);
    // 业主（2026-12-08）：倒水的时候水流得太快。顺坡淌的快慢按时间算（每秒最多搬走这一格水的约 6 成），一帧只走一步
    // 一次最多搬到两格水面一样高（d 的一半）：原来搬过头，两格之间来回晃，水一抖一抖的（业主 2026-12-08：水流一卡一卡）
    const its = Math.max(1, Math.min(3, Math.round(dt * 60))), sdt = dt / its, run = Math.min(.45, 6 * sdt);
    wflux.fill(0); wdir.fill(0);
    for (let it = 0; it < its; it++) {
      wdel.fill(0);
      for (let k = 0; k < N - 1; k++) {
        const j = k + 1, d = U(k) - U(j);
        if (d > .04 && S.water[k] > 0) { const m = Math.min(S.water[k] * .45, (d - .04) * .5, d * .24 * Math.min(1, 30 * sdt) + S.water[k] * run * clamp((Ub(k) - Ub(j)) / 1.2, 0, 1)); wdel[k] -= m; wdel[j] += m; wflux[k] += m; wflux[j] += m; wdir[k] += m; wdir[j] += m; }
        else if (-d > .04 && S.water[j] > 0) { const m = Math.min(S.water[j] * .45, (-d - .04) * .5, -d * .24 * Math.min(1, 30 * sdt) + S.water[j] * run * clamp((Ub(j) - Ub(k)) / 1.2, 0, 1)); wdel[j] -= m; wdel[k] += m; wflux[k] += m; wflux[j] += m; wdir[k] -= m; wdir[j] -= m; }
      }
      for (let k = 0; k < N; k++) {
        if (wdel[k] > 0 && inBucket(k)) { S.bucket.water += wdel[k]; S.inflow.water += wdel[k]; }
        else S.water[k] = Math.max(0, S.water[k] + wdel[k]);
      }
    }
    for (let k = 0; k < N; k++) { if (inPond(k)) S.water[k] = 0; S.flux[k] = approach(S.flux[k], Math.min(1, wflux[k] / Math.max(dt, 1e-3) / 6) * Math.sign(wdir[k] || 1), 6, dt); }
  }
  function blockedAt(x) {
    const k = idx(x);
    if (S.pond && x >= S.pond.x0 && x <= S.pond.x1) return S.pond.ice >= 1 ? '' : 'pond';
    if (S.crack && x >= S.crack.x0 - 2 && x <= S.crack.x1 + 2) return treeBridge() ? '' : 'crack';
    if (S.gorge && x >= S.gorge.x0 - 2 && x <= S.gorge.x1 + 2) return bridgeDown() ? '' : 'gorge';
    if (S.water[k] > 2.5 && !crust(k)) return 'water';
    if (walkTop(k) > G0 + 6) return 'hole';
    if (S.snow[k] > POWDER && S.gnd[k] <= G0 + 1) return 'powder';
    return '';
  }

  function update(dt, bounds) {
    time += dt;
    L.tx = clamp(L.tx, bounds.x0, bounds.x1); L.ty = clamp(L.ty, bounds.y0, bounds.y1);
    { const k = lampRate(L, 9); L.x = approach(L.x, L.tx, k, dt); L.y = approach(L.y, L.ty, k, dt); }
    const dd = Math.hypot(L.x - C.x, L.y - C.y);
    if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    if (!W.L0 && dt > 0) W.L0 = { x: L.x, y: L.y };   // 这一段开头灯在哪：自动重来时放回这里
    if (!W.holding) W.tiltT = approach(W.tiltT, 0, 1.6, dt);        // 摇篮慢慢摆回水平
    const t0 = W.tilt; W.tilt = approach(W.tilt, W.tiltT, 7, dt); W.tiltVel = (W.tilt - t0) / Math.max(dt, 1e-4);
    const sky = skyOf(L); W.sky = sky;
    const T0 = W.T; W.T = approach(W.T, tempOf(sky.d), tempOf(sky.d) < W.T ? 1.9 : 1.3, dt);   // 变冷快一点（变暖不变）
    if (T0 <= .3 && W.T > .3) log.state('球里变暖'); if (T0 >= -.3 && W.T < -.3) log.state('球里变冷');
    S.inflow.water = S.inflow.snow = 0; S.melt.fill(0);
    if (W.stageDone || W.done) { W.flow = approach(W.flow, 0, 4, dt); return; }

    // 走进死局 → 画面暗下去，这一段回到开头（灯和倾斜也回原位），再亮起来
    if (W.refill > 0) {
      const r0 = W.refill; W.refill -= dt;
      if (r0 > 1.2 && W.refill <= 1.2) {
        const keep = W.refill, L0 = W.L0;
        Object.assign(S, stage(S.i)); deer.x = S.start; deer.why = ''; W.tilt = W.tiltT = 0; deadT = 0;
        if (L0) { L.x = L.tx = L0.x; L.y = L.ty = L0.y; }
        W.refill = keep; log.attempt('这一段回到开头（灯也回到原位）');
      }
      return;
    }

    const cs = Math.cos(-W.tilt), sn = Math.sin(-W.tilt);
    const ldir = [sky.dir[0] * cs - sky.dir[1] * sn, sky.dir[0] * sn + sky.dir[1] * cs];
    const warm = W.T > .3, cold = W.T < -.3, up = sky.up; let snowMelting = false;
    // 化与冻：和第 3 关一样
    for (let k = 0; k < N; k++) {
      if (S.snow[k] > .2 && warm && up && litAt(colX(k), solidTop(k) - 1, ldir, surf, [], inPoly)) { const m = Math.min(S.snow[k], dt * Math.max(MELT, S.snow[k] / 2.5)); S.snow[k] -= m; S.water[k] += m; S.melt[k] += m; snowMelting = true; once('melt', '雪被晒化成水'); }
      if (warm && S.ice[k] > 0) { const f = Math.min(S.ice[k], dt * Math.max(THAW, S.ice[k] / 3)); S.ice[k] -= f; S.water[k] += f; S.melt[k] += f; once('thaw', '冰在化'); }
      if (cold && S.water[k] > 0) { const f = Math.min(S.water[k], dt * Math.max(FREEZE, S.water[k] / 2.5)); S.water[k] -= f; S.ice[k] += f; if (f > .05) once('freeze', '水结冰'); }
    }
    const moved = flowSnow(dt); flowWater(dt);
    // 停住不流的一薄层水慢慢渗进地里（业主 2026-12-08：化开的雪在地上摊成一整片蓝色的薄水，像个泳池，很怪）。
    // 坑、洼、裂缝里积起来的水有深度，不渗；正在流的水也不渗（流向吊桶的那一道不会半路没了）
    // 平地（S.dry 标出的几段）上停住的水，不管多厚都慢慢渗掉：雪化成的水比裂缝装得下的多，多出来的在平地上积成一大片，很怪
    for (let k = 0; k < N; k++) if (S.water[k] > 0 && Math.abs(S.flux[k]) < .05 && (S.water[k] < 2 || dryAt(colX(k)))) S.water[k] = Math.max(0, S.water[k] - dt * (S.water[k] < 2 ? .8 : 1.6));
    if (S.drain) for (let k = 0; k < N; k++) if (S.water[k] > 0 && S.drain.some(([a, b]) => colX(k) >= a && colX(k) <= b)) S.water[k] = Math.max(0, S.water[k] - dt * (3 + S.water[k] * 3));   // 流到球壁根下的水渗走
    if (S.drain) for (let k = 0; k < N; k++) if (S.water[k] > 0) S.water[k] = Math.max(0, S.water[k] - dt * (.8 + S.water[k] * .25));   // 这一段地上存不住水：一边淌一边渗走（倒进裂缝的水也渗掉，灌不满）
    W.flow = approach(W.flow, Math.min(1, moved * 2.5), 6, dt);
    if (Math.abs(W.tilt - lastTiltLog) > .2) { lastTiltLog = W.tilt; log.state('球倾斜'); }
    if (S.pond) { const a = S.pond.ice; if (cold) S.pond.ice = Math.min(1, a + dt / 1.2); if (warm) S.pond.ice = Math.max(0, a - dt / 1.2); if (a < 1 && S.pond.ice >= 1) { log.state('湖面结冰'); fx.freezeDone(); } if (a >= 1 && S.pond.ice < 1) log.state('湖面化了'); }
    if (S.fill) {
      let full = true; for (let k = 0; k < N; k++) if (inCols(colX(k), S.fill.x0, S.fill.x1) && solidTop(k) > G0 + 6) full = false;
      if (full !== lastFill) { lastFill = full; log.state(full ? '裂缝被填平' : '裂缝又空了'); }
      let ice = 0, wat = 0; for (let k = 0; k < N; k++) if (inCols(colX(k), S.fill.x0, S.fill.x1)) { ice += S.ice[k]; wat += S.water[k]; }
      if (ice > 40 && wat < 5 && !S.fillIce) { S.fillIce = true; log.state('裂缝里的水冻住了'); fx.freezeDone(); }
    }
    if (S.bucket) updBucket(dt, warm, cold, up, ldir);
    if (S.ball) updBall(dt, warm, up, ldir);
    checkDead(dt, snowMelting);

    // 鹿
    deer.moving = false;
    if (!sky.up) { if (deer.why !== 'dark') { deer.why = 'dark'; log.attempt('天黑，鹿停下'); } return; }
    // 球还斜着、雪还在流：鹿站稳了等，不踩着正在流走的雪往前蹭。球摆回水平、雪停了，再等一小会儿才走（先倒雪，再顺顺当当走完）
    const settled = Math.abs(W.tilt) < .12 && W.flow < .08;
    deer.calm = settled ? (deer.calm || 0) + dt : 0;
    if (deer.calm < .45) return;
    // 业主（2026-12-08）：雪化完了鹿才动（化到一半就往前走，看着像没等）
    if (snowMelting && !S.packed) { deer.resume = 0; return; }
    const ahead = deer.x + 6, b = blockedAt(ahead);
    const step = Math.abs(walkY(ahead) - walkY(deer.x + 3));
    // 业主（2026-12-08）：雪一列一列化掉时，鹿挪一步、停一下、再挪一步，看着一卡一卡的。
    // 停下以后，要前面一小段路（约 30）都通了，再等一拍才起步，一口气走过去
    if (!b && step < 9 && deer.x < S.goal && deer.why && deer.why !== 'dark') {
      let clear = true; for (let d = 10; d <= 34; d += 4) if (deer.x + d < S.goal && blockedAt(deer.x + d)) clear = false;
      deer.resume = clear ? (deer.resume || 0) + dt : 0;
      if (deer.resume < .5) return;
    }
    deer.resume = 0;
    if (!b && step < 9 && deer.x < S.goal) { deer.x += 30 * dt; deer.walk += dt * 9; deer.face = 1; deer.moving = true; if (deer.why) deer.why = ''; }
    else if (deer.x < S.goal) { const why = b || 'steep'; if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ powder: '粉雪太深', pond: '湖是水', crack: '裂缝', hole: '裂缝', gorge: '深谷，桥还竖着', water: '前面是水', steep: '太陡' })[why]); } }
    if (deer.x >= S.goal) { W.stageDone = true; log.state('第 4 关第 ' + (S.i + 1) + ' 段完成'); }
  }

  // ② 吊桶 + 吊桥：桶越重，对岸的桥越往这边立起来；重到够了，桥翻过去"咚"地落下
  function updBucket(dt, warm, cold, up, ldir) {
    const B = S.bucket, Br = S.bridge, p = clamp(load() / S.need, 0, 1);
    const mx = (B.x0 + B.x1) / 2, by = G0 + 16 + 34 * B.drop;
    if (warm && up && B.snow > 0 && litAt(mx, by - 2, ldir, surf, [], inPoly)) { const m = Math.min(B.snow, dt * MELT); B.snow -= m; B.water += m; }
    if (cold && B.water > 0) { const f = Math.min(B.water, dt * FREEZE); B.water -= f; B.ice += f; }
    if (warm && B.ice > 0) { const f = Math.min(B.ice, dt * THAW); B.ice -= f; B.water += f; }
    const d0 = B.drop; B.drop = approach(B.drop, Br.down ? 1 : p, 3, dt);
    B.creak = Math.abs(B.drop - d0) > .0005 ? .4 : Math.max(0, B.creak - dt);
    if (!Br.down) {
      Br.a = approach(Br.a, Math.PI / 2 + .45 * (1 - p), 3, dt);
      if (p > .05) once('bucket', '吊桶变重，桥开始往这边立起来');
      if (p >= 1) { Br.down = true; Br.av = 0; log.state('桥翻过去，往下落'); }
    } else if (Br.a > 0) {
      Br.av += dt * 5.5; Br.a = Math.max(0, Br.a - Br.av * dt);
      if (Br.a <= 0) { log.state('吊桥落下，搭在崖口'); fx.bridgeDown && fx.bridgeDown(); }
    }
  }

  // ③ 雪球
  function updBall(dt, warm, up, ldir) {
    const B = S.ball;
    if (B.sink > 0) { B.sink -= dt; if (B.sink <= 0) { B.x = B.home; B.v = 0; B.r = 8; B.big = false; B.cap = 8 + GROW; B.rest = 0; B.back = false; } }
    else {
      const k = idx(B.x), slope = (surf(B.x + 3) - surf(B.x - 3)) / 6;
      const onIce = S.pond && B.x > S.pond.x0 && B.x < S.pond.x1 && S.pond.ice >= 1;
      const onWater = S.pond && B.x > S.pond.x0 + 6 && B.x < S.pond.x1 - 6 && S.pond.ice < 1;
      B.v += 300 * (Math.sin(W.tilt) + Math.cos(W.tilt) * slope * .9) * dt;
      const damp = onIce ? .05 : S.snow[k] > 1 ? .9 : .5;
      B.v *= Math.exp(-damp * dt);
      // 停稳之后再滚起来，算新的一趟：这一趟最多再长 GROW
      if (Math.abs(B.v) < 6) B.rest += dt; else { if (B.rest > .35) B.cap = Math.min(14, B.r + GROW); B.rest = 0; }
      // 滚回粉雪上（往左滚过雪带）再往右滚，也算新的一趟：雪球在坑里、冰面上常常停不稳（以前只认"停稳再滚"，试玩时滚了三趟还是长不大）
      if (B.v < -8 && B.x < 150) B.back = true;
      else if (B.v > 8 && B.back) { B.back = false; B.cap = Math.min(14, B.r + GROW); }
      B.x += B.v * dt; B.roll += B.v * dt / Math.max(4, B.r);
      if (S.snow[k] > 1 && Math.abs(B.v) > 8 && B.r < B.cap) { const m = Math.min(S.snow[k] - .5, Math.abs(B.v) * dt * .06); S.snow[k] -= m; B.r = Math.min(B.cap, B.r + m * .8); if (B.r > 11 && !B.big) { B.big = true; log.state('雪球滚大了'); } }
      // 雪球也是雪：暖 + 晒到会慢慢化小
      B.melting = false;
      if (warm && up && litAt(B.x, surf(B.x) - B.r * 2, ldir, surf, [], inPoly)) { B.melting = true; B.r -= dt * 1.2; S.water[k] += dt * 5; S.melt[k] += dt * 2; if (B.r < 4) { B.sink = 1.6; B.big = false; log.attempt('雪球晒化了'); return; } }
      if (onWater) { B.sink = 1.6; log.attempt('雪球沉进水里'); fx.splash(B.x); }
      const T_ = S.tree;
      if (T_ && !T_.down && B.x + B.r > T_.x - 3 && B.v > 0) {
        if (B.r >= 11 && B.v > 60) { T_.down = true; log.state('雪球撞倒枯树，树横在裂缝上'); fx.treeFall(); }
        else { if (B.v > 20) { log.attempt(B.r < 11 ? '雪球太小，弹回来' : '雪球太慢，弹回来'); fx.bump(); } B.v = -B.v * .35; B.x = T_.x - 3 - B.r; }
      }
      if (S.crack && B.x > S.crack.x0 && B.x < S.crack.x1 && !treeBridge()) { B.sink = 1.2; log.attempt('雪球掉进裂缝'); }
      B.x = clamp(B.x, X0 + B.r, X0 + (N - 1) * DX - B.r);
    }
    if (S.tree && S.tree.down) S.tree.fall = Math.min(1, S.tree.fall + dt * 1.4);
  }

  // 死局：路上的雪被晒光、雪球又不够大 → 这一段回到开头。①②怎么弄都不会丢材料，没有死局
  function checkDead(dt, melting) {
    let dead = false;
    if (S.ball && S.tree && !S.tree.down) {
      let left = 0; for (let k = 0; k < N; k++) left += S.snow[k];
      dead = left < 3 && S.ball.r < 11 && !melting;   // 同第 2 段：等雪不再化了再重来，让玩家看清发生了什么
    }
    // ①：雪被晒化流走，剩下的雪（连同已经在裂缝里的）不够填平裂缝了
    let why = '路上的雪没了，雪球长不大';
    if (S.fillNeed) {
      let have = 0; for (let k = 0; k < N; k++) have += S.snow[k] + (inCols(colX(k), S.fill.x0, S.fill.x1) ? S.water[k] + S.ice[k] : 0);
      // 业主（2026-12-08）：等雪不再化、水都流走了再重来，不然玩家还没看明白发生了什么
      let wet = 0; for (let k = 0; k < N; k++) wet += S.water[k];
      if (have < S.fillNeed && !melting && wet < .5) { dead = true; why = '雪化成水流走了，剩下的不够填平裂缝'; }
    }
    deadT = dead ? deadT + dt : 0;
    if (deadT > 1.5) { deadT = 0; W.refill = 2.4; log.attempt(why); fx.refill(); }
  }

  function tips() {   // 业主 2026-12-07 定稿：短、只说怎么做
    if (S.i === 0) return ['按住底座左右拖，球会倾斜', '往右拖住，等雪堆流进裂缝', '别让灯把雪晒化：化成的水会流走'];
    if (S.i === 1) return ['桥被崖口下的木桶拉着，桶越重，桥越往这边倒', '雪堆倒进去还不够，左边洼地里还冻着一汪冰', '冰倒不出来：先用灯把它晒化，再往右斜，水就流进桶里'];
    return ['雪球要滚大、滚快，才撞得倒枯树', '先把灯拿远，让湖结冰', '往右冲一次，再往左拖回来，多滚几次'];
  }
  // 跳过这一段（提示都看完还过不去）：直接接上本来过关以后的转场
  const skip = { can: () => !W.stageDone, go() { W.stageDone = true; log.state('跳过这一段'); } };

  return {
    L, W, deer, get S() { return S; }, update, setStage, tips, skip, surf, walkY, idx, load,
    hold(v) { W.holding = true; W.tiltT = clamp(v, -MAXTILT, MAXTILT); }, release() { W.holding = false; },
  };
}
