// 玻璃球 · 重新设计的四段（灰盒原型，入口 ?gb&l4b；不进正式流程，也不改原来的灰盒和正式版本）
// 业主（2026-12-08）：不要"每段学一个新操作、学完就过"。第 1 段用一个巧妙的场景把操作一次学完，
// 第 2–4 段是互相搭配、但不太难的机关。整个球只有一套物理——
//   雪：干粉，球一斜就滑；暖 + 晒到 → 化成水          水：往低处流（跟着倾斜转的"重力"）；冷 → 结冰
//   冰：不动，能踩；暖 → 化回水                       摇一摇：沉着的粉雪被搅起来，慢慢铺匀（总量不变）
//   灯落到地平线下只是天黑，鹿停下歇着（不再有月光夜路）。材料不够、走进死局 → 画面暗一下，这一段自动重来（不凭空下雪）。
// ① 一场雪的来回：坑是空的 → 摇出雪 → 雪落在左边的浅盘里，往右斜倒进坑 → 坑里粉雪太松，晒化 → 拿远结冰 → 过
// ② 吊篮升降台：开局篮里积满旧雪、台子空着停在高处 → 晒化篮里的雪卸重，台子降下来，鹿站上去 → 摇雪，篮子接满变重，把鹿吊上高台
// ③ 浮木：山顶的雪化成水会往两边流，一边进坑、一边流下悬崖 → 先把球斜向坑那边；木板浮起来鹿试踩会沉 → 冻住
// ④ 雪球撞枯树（旧段，换成同一套物理）：先冻住湖，雪球滚过雪变大、在冰上冲得快，撞倒枯树搭桥。没冻就斜，湖水会洒出去
import { W, H, clamp, approach, glow, circle, drawLantern, drawDeer, dist } from './kit.js';
import { C, R, BASE_Y, skyOf, tempOf, clipInside, drawSky, drawGlass, drawBase, litAt, inPoly } from './globe.js';

const G0 = 530, X0 = 42, DX = 4, N = 77, MAXTILT = .72, REPOSE = 2.3;
const colX = k => X0 + k * DX;
const idx = x => clamp(Math.round((x - X0) / DX), 0, N - 1);
const LIFT = { x0: 230, x1: 274, top: 60 };
const SEQ = ['cycle', 'lift', 'float', 'tree'];
const POWDER = 20;        // 地上的粉雪比这厚，鹿就陷脚不走

function stage(kind) {
  const gnd = new Array(N).fill(G0), snow = new Array(N).fill(0), water = new Array(N).fill(0), ice = new Array(N).fill(0);
  const each = (a, b, f) => { for (let k = 0; k < N; k++) { const x = colX(k); if (x >= a && x <= b) f(k, x); } };
  const S = { kind, gnd, snow, water, ice, start: 48, goal: 326, pit: null, lift: null, basket: null, ball: null, tree: null, crack: null, drain: null, light: 0 };
  if (kind === 'cycle') {
    // 左边一只浅盘（盘沿只高一点），右边一个干坑。一开始一片雪也没有
    each(42, 46, k => gnd[k] = 498);
    each(50, 142, k => gnd[k] = 506);
    each(146, 146, k => gnd[k] = 497);   // 盘沿比盘底高一截：一场雪的厚度漫不过去，雪化成水也漫不过去，要斜过来才倒得出去
    each(150, 170, (k, x) => gnd[k] = 508 + (x - 150) * 22 / 20);
    S.pit = { x0: 174, x1: 214, floor: 552, rim: G0, plank: false };
    each(174, 214, k => gnd[k] = 552);
    each(218, 286, (k, x) => gnd[k] = G0 + (x - 218) * .12);   // 坑右边的地往外斜：这边的雪化了，水往右流走，不进坑
    each(290, 290, k => gnd[k] = 526);
    each(294, 346, k => { gnd[k] = 580; snow[k] = 36; });      // 球里所有的雪一开始都沉在右边角落的深槽里：倒不出来，只有摇才搅得起来
    S.start = 154; S.goal = 276; S.light = 5;
  } else if (kind === 'lift') {
    // 业主（2026-12-08）：吊篮也要用到灯。开局篮里积满旧雪，台子空着停在高处 → 先晒化卸重让台子降下来，鹿站上去，再摇雪加重
    S.lift = { h: LIFT.top, jig: 0 };
    S.basket = { x: 128, pow: 0, ice: 1, drip: 0, twitched: true };   // 篮里是冻成一坨的旧雪：摇不出来，只能晒化
    each(278, 346, k => gnd[k] = G0 - LIFT.top);
    // 业主（2026-12-08）：这一段不再暗示「摇」，也不能没摇就下雪。雪收在左边带棚顶的雪仓里：棚顶和侧墙挡着灯，晒不化；
    // 摇的时候雪被搅出来落满各处（也落进篮子）。先摇再化冰 → 撒在外面的雪跟着化掉，不够装满篮子 → 这一段自动重来
    each(42, 50, k => gnd[k] = 495);
    each(54, 106, k => { gnd[k] = 564; snow[k] = 32; });
    S.roofs = [[[10, 488], [126, 488], [126, 495], [10, 495]], [[108, 495], [112, 495], [112, 532], [108, 532]]];
    S.start = 120;
  } else if (kind === 'float') {
    // 左边是悬崖缝（水流进去就没了），中间一座小山顶上有雪，右边是带木板的坑
    S.drain = { x1: 54 };
    each(42, 54, k => gnd[k] = 660);
    each(58, 62, (k, x) => gnd[k] = 490 + (66 - x) * 5);
    each(66, 142, k => gnd[k] = 490);                                  // 山顶是一块平台：雪堆在上面不会自己滑
    each(146, 150, (k, x) => gnd[k] = 490 + (x - 142) * 3.5);
    each(66, 142, (k, x) => snow[k] = Math.min(24, (x - 63) * .55, (145 - x) * .55));
    S.pit = { x0: 190, x1: 222, floor: 556, rim: G0, plank: true, need: 17 };
    each(190, 222, k => gnd[k] = 556);
    S.plank = { y: 554, tip: 0, sink: 0 };
    each(226, 346, k => gnd[k] = 524);   // 坑右岸高一点：往右斜时坑里的水不会马上洒出去
    S.start = 160;
  } else if (kind === 'tree') {
    each(52, 68, (k, x) => gnd[k] = G0 + 3 * (1 - Math.abs(x - 60) / 8));
    each(92, 150, k => snow[k] = 6);
    S.pit = { x0: 162, x1: 230, floor: 546, rim: G0, plank: false, pond: true };
    each(162, 230, k => { gnd[k] = 546; water[k] = 12; });
    S.crack = { x0: 272, x1: 310 };
    each(272, 310, k => gnd[k] = 590);
    S.tree = { x: 262, fall: 0, down: false };
    S.ball = { x: 60, v: 0, r: 8, gone: 0, home: 60, spin: 0 };
    S.start = 46; S.goal = 336;
  }
  return S;
}

export function level4b({ audio, log, done }) {
  let si = 0, S = stage(SEQ[0]);
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  let T = 0, tilt = 0, tiltT = 0, drag = null, cut = 0, pulse = 0;
  const deer = { x: 48, walk: 0, face: 1, why: '', wait: 0, act: null, cool: 0, look: 0, hop: 0, shake: 0 };
  let stT = 0, everTilted = false, stormN = 0, storm = 0, flurry = 0, puff = 0, refill = 0, deadT = 0;
  let help = { kind: '', a: 0 };
  let sh = { dir: 0, ext: 0, prev: 0, flips: [] };
  const flakes = [];
  function reset(i, why) {
    si = i; S = stage(SEQ[i]); deer.x = S.start; deer.why = ''; deer.wait = 0; deer.act = null; deer.cool = 0; deer.look = 0; deer.hop = 0; deer.shake = 0;
    tilt = tiltT = 0; stT = 0; storm = 0; flurry = 0; refill = 0; deadT = 0; flakes.length = 0; help.a = 0;
    log.state(why || ('第 ' + (i + 1) + ' 段开始'));
  }
  reset(0);

  const solidTop = k => S.gnd[k] - S.ice[k] - S.snow[k];
  const surf = x => solidTop(idx(x));
  const inCols = (x, a, b) => x >= a && x <= b;
  const inLift = x => S.lift && inCols(x, LIFT.x0 - 2, LIFT.x1 + 2);
  const inPit = x => S.pit && inCols(x, S.pit.x0 - 2, S.pit.x1 + 2);
  const bridged = () => S.tree && S.tree.down && S.tree.fall >= 1;
  function pitAvg() {
    const P = S.pit; let a = 0, s = 0, w = 0, n = 0;
    for (let k = 0; k < N; k++) if (inCols(colX(k), P.x0, P.x1)) { a += S.ice[k]; s += S.snow[k]; w += S.water[k]; n++; }
    return { ice: a / n, snow: s / n, water: w / n, level: (a + s + w) / n, top: P.floor - (a + s + w) / n };
  }
  const walkY = x => {
    if (S.plank && inPit(x)) return S.plank.y + S.plank.sink - 2;
    if (S.crack && bridged() && inCols(x, S.crack.x0 - 4, S.crack.x1 + 4)) return G0 - 3;
    return surf(x);
  };

  function down(x, y) {
    if (y > BASE_Y - 6) { drag = { x, t0: tiltT }; return; }
    L.tx = x; L.ty = y - 40;
  }
  function move(x, y, d) {
    if (!d) return;
    if (drag) {
      const nt = clamp(drag.t0 + (x - drag.x) / 150, -MAXTILT, MAXTILT);
      if (Math.abs(nt) > .08) everTilted = true;
      // 摇：拖动方向折返，而且这一下离上一个拐点够远（> 0.18 弧度，约 10°）
      const dv = nt - tiltT, dir = Math.sign(dv);
      if (dir && Math.abs(dv) > .002) {
        if (sh.dir && dir !== sh.dir) { if (Math.abs(sh.ext - sh.prev) > .18) { sh.flips.push(performance.now() / 1000); flurry = Math.min(1, flurry + .35); } sh.prev = sh.ext; }
        sh.dir = dir;
      }
      sh.ext = nt; tiltT = nt;
      const now = performance.now() / 1000;
      sh.flips = sh.flips.filter(f => now - f < 1.8);
      if (sh.flips.length >= 3 && storm <= 0) startStorm();
      return;
    }
    L.tx = x; L.ty = y - 40;
  }
  function up() { if (drag) { log.attempt('倾斜到 ' + Math.round(tilt * 57) + '°'); drag = null; } }
  // 摇：真的雪景球不会变出新雪，只是把沉着的粉雪搅起来，再均匀落回每个地方（冰和水搅不动）。摇再多次，雪也不会变多
  const BCOLS = 9, BCAP = 50;   // 竹篮口相当于 9 列宽；装满要 50
  // 业主（2026-12-08）：不能一摇就整片消失再重新堆起来。改成每个地方的雪慢慢向平均厚度靠拢：堆得多的地方（深槽）被搅薄，
  // 少的地方落厚，已经铺匀的雪留在原地不动，只是不会再变高
  function startStorm() {
    storm = 2.6; stormN++; sh.flips = []; log.state('摇一摇：粉雪被搅起来，均匀落下'); audio.silk && audio.silk();
  }

  function flowSnow() {
    const s = Math.sin(tilt), c = Math.cos(tilt);
    const U = k => -(colX(k) * s + solidTop(k) * c);
    for (let it = 0; it < 3; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      if (d > REPOSE && S.snow[k] > 0) { const m = Math.min(S.snow[k], (d - REPOSE) * .2); S.snow[k] -= m; S.snow[j] += m; }
      else if (-d > REPOSE && S.snow[j] > 0) { const m = Math.min(S.snow[j], (-d - REPOSE) * .2); S.snow[j] -= m; S.snow[k] += m; }
    }
  }
  function flowWater() {
    const s = Math.sin(tilt), c = Math.cos(tilt);
    const U = k => -(colX(k) * s + (solidTop(k) - S.water[k]) * c);
    for (let it = 0; it < 4; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      if (d > .2 && S.water[k] > 0) { const m = Math.min(S.water[k], d * .24); S.water[k] -= m; S.water[j] += m; }
      else if (-d > .2 && S.water[j] > 0) { const m = Math.min(S.water[j], -d * .24); S.water[j] -= m; S.water[k] += m; }
    }
    if (S.drain) for (let k = 0; k < N; k++) if (colX(k) <= S.drain.x1) { S.water[k] = 0; S.snow[k] = 0; S.ice[k] = 0; }   // 流下悬崖的就没了
  }
  const total = a => a.reduce((s, v) => s + v, 0);

  function update(dt, t) {
    L.tx = clamp(L.tx, 12, W - 12); L.ty = clamp(L.ty, 40, BASE_Y - 30);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    const dd = dist(L.x, L.y, C.x, C.y); if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    tilt = approach(tilt, tiltT, 6, dt);
    const sky = skyOf(L);
    const T0 = T; T = approach(T, tempOf(sky.d), 1.3, dt);
    if (T0 <= .3 && T > .3) log.state('球里变暖'); if (T0 >= -.3 && T < -.3) log.state('球里变冷');
    pulse = Math.max(0, pulse - dt); flurry = Math.max(0, flurry - dt * .5); puff += dt;
    if (cut > 0) { cut -= dt; if (cut <= 0) { if (si < SEQ.length - 1) reset(si + 1); else done(); } return; }
    if (refill > 0) { const r0 = refill; refill -= dt; if (r0 > 1.2 && refill <= 1.2) { const keep = refill; reset(si, '这一段自动重来'); refill = keep; } return; }   // 暗下去 → 换回开头 → 亮起来，不下雪
    stT += dt;
    const warm = T > .3, cold = T < -.3, up = sky.up;

    // 下雪：开场的小雪、摇出来的大雪。雪量均匀加到每一列，篮子另算
    let fall = 0;
    if (S.light > 0) { S.light -= dt; if (S.light <= 0) log.state('小雪停了'); }
    // 开场小雪只是零星几片，不积
    if (storm > 0) {
      storm -= dt;
      let pool = 0, cols = 0; for (let k = 0; k < N; k++) if (!inLift(colX(k))) { pool += S.snow[k]; cols++; }
      if (S.basket) { pool += S.basket.pow * BCAP; cols += BCOLS; }
      const avg = pool / cols, f = 1 - Math.exp(-dt * 1.2);
      for (let k = 0; k < N; k++) if (!inLift(colX(k))) S.snow[k] += (avg - S.snow[k]) * f;
      if (S.basket) S.basket.pow += (avg * BCOLS / BCAP - S.basket.pow) * f;
    }
    if (fall) for (let k = 0; k < N; k++) if (!inLift(colX(k))) S.snow[k] += dt * fall;
    if (S.basket && S.basket.pow + S.basket.ice > 1) { const over = S.basket.pow + S.basket.ice - 1; S.basket.pow -= over; S.snow[idx(S.basket.x)] += over * BCAP; }   // 篮子满了，多的落到地上

    const cs = Math.cos(-tilt), sn = Math.sin(-tilt);
    const ldir = [sky.dir[0] * cs - sky.dir[1] * sn, sky.dir[0] * sn + sky.dir[1] * cs];
    if (S.lift) for (let k = 0; k < N; k++) if (inCols(colX(k), LIFT.x0, LIFT.x1)) S.gnd[k] = G0 - S.lift.h;
    // 化与冻
    for (let k = 0; k < N; k++) {
      if (S.snow[k] > .2 && warm && up && litAt(colX(k), solidTop(k) - 1, ldir, surf, S.roofs || [], inPoly)) { const m = Math.min(S.snow[k], dt * 9); S.snow[k] -= m; S.water[k] += m; }
      if (cold && S.water[k] > 0) { const f = Math.min(S.water[k], dt * 14); S.water[k] -= f; S.ice[k] += f; }
      if (warm && S.ice[k] > 0) { const f = Math.min(S.ice[k], dt * 9); S.ice[k] -= f; S.water[k] += f; }
    }
    flowSnow(); flowWater();
    for (let k = 0; k < N; k++) if (S.water[k] > 0 && !inPit(colX(k))) S.water[k] = Math.max(0, S.water[k] - dt * 1.2);   // 平地上的薄水渗进土里（坑和湖里的不渗）

    if (S.kind === 'lift') updLift(dt, warm, ldir, up);
    if (S.plank) updPlank(dt);
    if (S.ball) updBall(dt, warm, ldir, up);
    if (S.pit && S.kind !== 'float') { const A = pitAvg(), fz = A.ice > 6 && A.water < 1.5 && A.snow < 2 && A.top < S.pit.rim + 9; if (fz && !S.pit.fz) log.state(S.pit.pond ? '湖面冻住了' : '坑里的水冻住了'); S.pit.fz = fz; }
    checkDead(dt);
    updHelp(dt);

    // 鹿
    if (deer.act) { actDeer(dt); return; }
    if (!up) { if (deer.why !== 'dark') { deer.why = 'dark'; log.attempt('天黑，鹿停下歇着'); } return; }
    const ahead = deer.x + 6, k = idx(ahead);
    let b = '';
    if (inPit(ahead)) b = pitBlock();
    else if (S.crack && inCols(ahead, S.crack.x0 - 2, S.crack.x1 + 2) && !bridged()) b = 'hole';
    else if (S.water[k] > 3) b = 'water';
    else if (S.snow[k] > POWDER) b = 'powder';
    const step = Math.abs(walkY(ahead) - walkY(deer.x + 3));   // 前蹄落脚的地方和前面比
    if (!b && step < 9 && deer.x < S.goal) { deer.x += 30 * dt; deer.walk += dt * 9; deer.face = 1; deer.why = ''; deer.wait = 0; }
    else if (deer.x < S.goal) {
      const why = b || 'steep'; deer.wait += dt;
      if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ powder: '粉雪太深', water: '前面是水', steep: '太高，上不去', hole: '前面是坑', float: '木板浮着', snowpit: '坑里是松软的粉雪' })[why]); }
      if (why === 'float') floatTry(dt);
    }
    if (deer.x >= S.goal) { log.state('第 ' + (si + 1) + ' 段完成'); audio.swell && audio.swell(); audio.pluck && audio.pluck(4 + si, .7); cut = 1.4; }
  }
  function pitBlock() {
    const A = pitAvg(), top = S.plank ? S.plank.y : A.top;
    if (top > S.pit.rim + 6) return 'hole';   // 坑面离坑口太远就不下去（下去了也上不来）
    if (A.water > 1.5) return S.plank ? 'float' : 'water';
    if (A.snow > 2) return 'snowpit';
    return '';
  }

  // 死局：材料不够了、湖水洒光了 → 这一段自动重来
  function checkDead(dt) {
    let dead = false;
    if (S.kind === 'float') {
      const A = pitAvg(); let outW = 0, outS = 0;
      for (let k = 0; k < N; k++) if (!inPit(colX(k))) { outW += S.water[k] + S.ice[k]; outS += S.snow[k]; }
      let n = 0; for (let k = 0; k < N; k++) if (inCols(colX(k), S.pit.x0, S.pit.x1)) n++;
      dead = A.level + (outS + outW) / n < S.pit.need && storm <= 0;   // 外面剩下的全倒进来也填不满：已经是死局
    } else if (S.kind === 'tree' && !S.tree.down) {
      const A = pitAvg();
      dead = (A.level < 4 && storm <= 0) || (total(S.snow) < 3 && (S.ball.gone > 0 || S.ball.r < 11) && storm <= 0);
    }
    if (S.kind === 'lift' && S.lift.h < LIFT.top) {
      // 吊篮：剩下的粉雪全搅起来也装不满篮子了（撒在外面被晒化了）→ 死局，这一段自动重来
      let cols = 0; for (let k = 0; k < N; k++) if (!inLift(colX(k))) cols++;
      const pool = total(S.snow) + S.basket.pow * BCAP;
      if (pool * BCOLS / (cols + BCOLS) / BCAP + S.basket.ice + S.basket.pow < .8 && storm <= 0) dead = true;
    }
    deadT = dead ? deadT + dt : 0;
    if (deadT > 2) { refill = 2.4; deadT = 0; log.attempt('材料不够了，这一段自动重来'); }
  }

  // ② 吊篮升降台
  function updLift(dt, warm, ldir, up) {
    const Lf = S.lift, B = S.basket, bTop = 412 + Lf.h;
    const load = () => B.pow + B.ice;
    if (load() > 0 && warm && up && litAt(B.x, bTop + 4, ldir, surf, S.roofs || [], inPoly)) {
      const m = Math.min(load(), dt * .32), mi = Math.min(B.ice, m); B.ice -= mi; B.pow -= m - mi; B.drip = 1; S.water[idx(B.x)] += m * 30;
      if (load() <= .02 && !B.empty) { B.empty = true; log.state('篮里的雪化光了'); }
    } else B.drip = Math.max(0, B.drip - dt * 2);
    if (load() > .3) B.empty = false;
    const on = deer.x >= LIFT.x0 - 4 && deer.x <= LIFT.x1 + 2;
    const net = load() - (on ? .5 : 0), h0 = Lf.h;
    if (net > .25) Lf.h = Math.min(LIFT.top, Lf.h + dt * 20);
    else if (net < .05) Lf.h = Math.max(0, Lf.h - dt * 20);
    if (h0 < LIFT.top && Lf.h >= LIFT.top) { log.state(on ? '升降台载着鹿升上高台' : '升降台空着升上去了'); audio.wick && audio.wick(.5); }
    if (h0 > 0 && Lf.h <= 0) log.state('升降台降回地面');
    if (!B.twitched && load() > .1 && net <= .25) { B.twitched = true; Lf.jig = 1.2; log.state('小雪让台子动了一下'); }
    Lf.jig = Math.max(0, Lf.jig - dt);
  }

  // ③ 浮木：木板浮在坑里最上面那层上；鹿试踩时往下沉
  function updPlank(dt) {
    const P = S.plank, A = pitAvg(), y0 = P.y;
    P.y = approach(P.y, A.top - 2, 3, dt);
    P.tip = Math.max(0, P.tip - dt * .8);
    if (!deer.act || deer.act.t > .7) P.sink = Math.max(0, P.sink - dt * 10);
    const frozen = A.ice > 2 && A.water < 1.5 && A.snow < 2;
    if (P.y < S.pit.rim + 9 && y0 >= S.pit.rim + 9) log.state(A.water > 1.5 ? '水把木板浮起来了' : '木板被垫高了');
    if (frozen && !P.frozen) log.state('坑里的水冻住了，木板固定');
    P.frozen = frozen;
  }
  function floatTry(dt) {
    if (deer.cool > 0) { deer.cool -= dt; return; }
    deer.look += dt;
    if (deer.look < 1.6) return;
    deer.look = 0; deer.act = { t: 0, x0: deer.x }; log.attempt('鹿踩上浮着的木板，木板下沉，跳回岸上');
  }
  function actDeer(dt) {
    const a = deer.act, P = S.plank; a.t += dt;
    if (a.t < .45) { deer.x = a.x0 + 12 * (a.t / .45); deer.walk += dt * 9; }
    else if (a.t < .7) { P.tip = 1; P.sink = Math.min(14, P.sink + dt * 70); if (a.t - dt < .45) audio.step && audio.step(.5); }
    else if (a.t < 1.1) { const p = (a.t - .7) / .4; deer.x = a.x0 + 12 - 26 * p; deer.hop = Math.sin(p * Math.PI) * 14; }
    else if (a.t < 2.4) { deer.hop = 0; deer.shake = 1; }
    else { deer.shake = 0; deer.act = null; deer.cool = 6; deer.x = a.x0 - 14; }
  }

  // ④ 雪球
  function updBall(dt, warm, ldir, up) {
    const B = S.ball, TR = S.tree;
    if (TR && TR.down) TR.fall = Math.min(1, TR.fall + dt * 1.4);
    if (B.gone > 0) { B.gone -= dt; if (B.gone <= 0) { B.x = B.home; B.v = 0; B.r = 8; } return; }
    const k = idx(B.x), slope = (surf(B.x + 3) - surf(B.x - 3)) / 6;
    B.v += 300 * (Math.sin(tilt) + Math.cos(tilt) * slope * .9) * dt;
    const onIce = S.ice[k] > 1 && S.snow[k] < .5;
    B.v *= Math.exp(-(onIce ? .05 : S.snow[k] > 1 ? .9 : .5) * dt);
    B.x += B.v * dt; B.spin += B.v * dt / B.r;
    const dir = Math.sign(B.v); if (dir && dir !== B.dir) { B.dir = dir; B.pass = 0; }   // 换方向就是新的一趟：每趟最多长 2.4（和旧段一样，一趟撞不倒，得滚回去再来）
    if (S.snow[k] > 1 && Math.abs(B.v) > 8 && B.r < 14 && (B.pass || 0) < 2.4) { const m = Math.min(S.snow[k] - .5, Math.abs(B.v) * dt * .06, (2.4 - (B.pass || 0)) / .8); S.snow[k] -= m; B.pass = (B.pass || 0) + m * .8; B.r = Math.min(14, B.r + m * .8); if (B.r > 11 && !B.big) { B.big = true; log.state('雪球滚大了'); } }
    if (warm && up && litAt(B.x, surf(B.x) - B.r * 2, ldir, surf, S.roofs || [], inPoly)) { B.r -= dt * 1.2; S.water[k] += dt * 5; if (B.r < 4) { B.gone = 2.5; B.big = false; log.attempt('雪球晒化了'); return; } }
    if (S.pit && S.pit.pond && inCols(B.x, S.pit.x0 + 4, S.pit.x1 - 4) && pitAvg().water > 1.5) { B.gone = 2; B.big = false; log.attempt('雪球沉进湖水里'); audio.step && audio.step(.4); return; }
    if (TR && !TR.down && B.x + B.r > TR.x - 3 && B.v > 0) {
      if (B.r >= 11 && B.v > 60) { TR.down = true; log.state('雪球撞倒枯树，树横在裂缝上'); audio.wick && audio.wick(.8); audio.step && audio.step(1); }
      else { if (B.v > 20) log.attempt(B.r < 11 ? '雪球太小，弹回来' : '雪球太慢，弹回来'); B.v = -B.v * .35; B.x = TR.x - 3 - B.r; }
    }
    if (S.crack && inCols(B.x, S.crack.x0, S.crack.x1) && !bridged()) { B.gone = 2; log.attempt('雪球掉进裂缝'); return; }
    B.x = clamp(B.x, X0 + B.r, X0 + (N - 1) * DX - B.r);
  }

  // 屏幕上的操作提示（只在第 1 段：这一段负责把操作教会）
  function updHelp(dt) {
    let want = '';
    if (S.kind === 'cycle' && deer.why === 'hole') {
      let dish = 0; for (let k = 0; k < N; k++) if (inCols(colX(k), 50, 142)) dish += S.snow[k];
      if (stormN === 0 && (deer.wait > 5 || stT > 14)) want = 'shake';
      else if (storm <= 0 && dish > 40 && deer.wait > 7 && Math.abs(tilt) < .2) want = 'tilt';
    }
    if (S.kind === 'cycle' && storm <= 0) {
      if (deer.why === 'snowpit' && deer.wait > 6 && T < .3) want = 'melt';
      if (deer.why === 'water' && deer.wait > 6 && T > -.3) want = 'freeze';
    }
    if (want) { if (help.kind !== want) { help.kind = want; help.a = 0; } help.a = Math.min(1, help.a + dt * 1.5); }
    else help.a = Math.max(0, help.a - dt * 2);
  }

  function tips() {
    switch (S.kind) {
      case 'cycle': return ['坑是空的，鹿过不去；雪都沉在右边的深槽里，摇一摇能把它搅起来', '雪落在左边的浅盘里，把球往右斜，倒进坑里', '坑里的粉雪太松，鹿会陷进去：灯贴近把雪晒化，再拿远，让水结冰'];
      case 'lift': return ['台子停在高处下不来，是因为篮子里冻着一坨旧雪，太重', '灯贴近竹篮，把雪晒化，水会从篮缝漏走，台子就降下来了', '鹿站上台子以后，快速左右摇几下，让篮子重新接满雪'];
      case 'float': return ['木板要浮到坑口才踩得到，坑里要有很多水', '山顶的雪化了，水会往两边流；先把球往右斜，再把灯贴近', '木板浮着会晃，灯拿远，让水冻住'];
      default: return ['雪球滚过雪会变大，够大、够快才撞得倒枯树', '湖是水的话雪球会沉；先把灯拿远让湖结冰，再倾斜', '往右冲一次，再往左拖回来，多滚几次'];
    }
  }
  function hint() { pulse = 1; }

  function drawFlakes(g, t) {
    const want = (S.light > 0 ? 18 : 0) + (storm > 0 ? 160 : 0) + Math.round(flurry * 14);
    while (flakes.length < want) flakes.push({ x: C.x - R + Math.random() * 2 * R, y: C.y - R - Math.random() * 40, v: 30 + Math.random() * 40, r: .9 + Math.random() * 1.3 });
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i]; f.y += f.v / 60; f.x += Math.sin(t * 2 + i) * .25;
      if (f.y > surf(f.x) || f.y > C.y + R) { if (flakes.length > want) { flakes.splice(i, 1); continue; } f.y = C.y - R - Math.random() * 20; f.x = C.x - R + Math.random() * 2 * R; }
      circle(g, f.x, f.y, f.r, 'rgba(255,255,255,.9)');
    }
  }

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
    for (let k = 0; k < N; k++) { const x = colX(k); g.lineTo(x, S.lift && inCols(x, LIFT.x0, LIFT.x1) ? 640 : S.gnd[k]); }
    g.lineTo(colX(N - 1) + 40, S.gnd[N - 1]); g.lineTo(colX(N - 1) + 40, 900); g.fill();
    for (let k = 0; k < N; k++) {
      const x = colX(k); let y = S.gnd[k];
      if (S.ice[k] > .2) { g.fillStyle = 'rgba(190,228,248,.95)'; g.fillRect(x - DX / 2, y - S.ice[k], DX + .6, S.ice[k]); y -= S.ice[k]; }
      if (S.snow[k] > .2) { g.fillStyle = rgb(244, 247, 252); g.fillRect(x - DX / 2, y - S.snow[k], DX + .6, S.snow[k]); y -= S.snow[k]; }
      if (S.water[k] > .2) { g.fillStyle = 'rgba(70,120,175,.85)'; g.fillRect(x - DX / 2, y - S.water[k], DX + .6, S.water[k]); }
    }
    if (S.roofs) S.roofs.forEach(r => { g.fillStyle = '#6b5236'; g.beginPath(); r.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); });
    if (S.lift) drawLift(g, t, rgb);
    if (S.plank) {
      const P = S.plank, floating = pitAvg().water > 1.5 && !P.frozen;
      const wob = P.tip * Math.sin(t * 18) * .12 + (floating ? Math.sin(t * 2.2) * .03 : 0);
      g.save(); g.translate((S.pit.x0 + S.pit.x1) / 2, P.y + P.sink); g.rotate(wob + P.tip * .18);
      const w = S.pit.x1 - S.pit.x0 - 4;
      g.fillStyle = '#8a6440'; g.fillRect(-w / 2, -4, w, 5); g.strokeStyle = '#5b4632'; g.lineWidth = 1; g.strokeRect(-w / 2, -4, w, 5);
      g.restore();
    }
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
    const dy = deer.hop, sx = deer.shake ? Math.sin(t * 40) * 1.2 : 0;
    const lookDown = deer.why === 'float' && deer.look > 0 && deer.look < 1.6;
    g.save(); g.translate(deer.x + sx, walkY(deer.x) - dy); if (lookDown) g.rotate(.18);
    drawDeer(g, 0, 0, .62, '#5a3d2a', deer.face, deer.walk); g.restore();
    if (deer.shake) for (let i = 0; i < 4; i++) circle(g, deer.x + 6 + i * 2, walkY(deer.x) - 2 - ((t * 30 + i * 5) % 8), 1.2, 'rgba(120,170,220,.9)');
    if (deer.why === 'powder' || deer.why === 'snowpit') { const p = (puff % .9) / .9, px = deer.x + 9; for (let i = 0; i < 4; i++) circle(g, px + i * 3 - 3 + p * 6, surf(px) - 3 - p * (8 + i * 3), 1.4, `rgba(255,255,255,${(1 - p) * .9})`); }
    glow(g, S.goal + 6, surf(S.goal + 6) - 14, 18, 'rgba(255,230,170,A)', .3);
    drawFlakes(g, t);
    g.restore();
    if (!sky.up) { g.save(); clipInside(g); g.fillStyle = 'rgba(2,4,10,.5)'; g.fillRect(C.x - R, C.y - R, 2 * R, 2 * R); g.restore(); }
    drawGlass(g, T, t);
    drawBase(g, tilt);
    if (refill > 0) { g.fillStyle = `rgba(6,8,12,${1 - Math.abs(refill - 1.2) / 1.2})`; g.fillRect(0, 0, W, H); }
    const breathe = everTilted ? .45 : .55 + .4 * Math.sin(t * 3);
    g.globalAlpha = breathe; g.strokeStyle = '#e0bb6a'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(C.x - 34, BASE_Y + 34); g.lineTo(C.x + 34, BASE_Y + 34); g.stroke();
    [[-1, C.x - 52], [1, C.x + 52]].forEach(([s, x]) => { g.beginPath(); g.moveTo(x - 6 * s, BASE_Y + 27); g.lineTo(x, BASE_Y + 34); g.lineTo(x - 6 * s, BASE_Y + 41); g.stroke(); });
    g.globalAlpha = 1;
    if (help.a > 0) {
      const shk = help.kind === 'shake', lamp = help.kind === 'melt' || help.kind === 'freeze';
      if (!lamp) {
      const hx = shk ? C.x + Math.sin(t * 11) * 38 : C.x - 20 + ((t * .6) % 1) * 80, hy = BASE_Y + 40;
      g.globalAlpha = help.a * .75; g.fillStyle = '#f2ece2'; g.strokeStyle = 'rgba(40,30,20,.5)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(hx + 4, hy + 26, 13, 16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(hx - 4, hy - 6, 9, 30, 4.5) : g.rect(hx - 4, hy - 6, 9, 30); g.fill(); g.stroke();
      }
      g.globalAlpha = help.a; g.font = '16px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; g.textAlign = 'center';
      g.fillStyle = '#f4e6cc'; g.fillText(({ shake: '按住木座，快速左右摇几下', tilt: '按住木座往右拖，把球斜过来', melt: '把灯贴近，晒化坑里的雪', freeze: '把灯拿远，让坑里的水结冰' })[help.kind], W / 2, 250);
      g.globalAlpha = 1;
    }
    drawLantern(g, L.x, L.y, t, 1, T > 0 ? '255,190,110' : '200,220,255');
    SEQ.forEach((_, i) => circle(g, W / 2 + (i - 1.5) * 10, 44, 2, i <= si ? '#c9a45a' : '#3a4250'));
  }

  function drawLift(g, t, rgb) {
    const Lf = S.lift, B = S.basket;
    const jig = Lf.jig > 0 ? Math.sin(t * 30) * 1.6 * Lf.jig : 0;
    const py = G0 - Lf.h - jig, bTop = 412 + Lf.h + jig, mid = (LIFT.x0 + LIFT.x1) / 2;
    g.fillStyle = '#5b4632'; g.fillRect(290, 348, 5, 122); g.fillRect(112, 344, 183, 5);
    g.strokeStyle = '#c8b48a'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(LIFT.x0 + 4, py); g.lineTo(mid, 360); g.lineTo(LIFT.x1 - 4, py);
    g.moveTo(mid, 360); g.lineTo(mid, 352); g.lineTo(B.x, 352); g.lineTo(B.x, bTop); g.stroke();
    circle(g, mid, 352, 5, '#3a3a40', '#9a9aa4'); circle(g, B.x, 352, 5, '#3a3a40', '#9a9aa4');
    g.fillStyle = '#8a6440'; g.fillRect(LIFT.x0 - 2, py, LIFT.x1 - LIFT.x0 + 4, 6);
    g.strokeStyle = '#5b4632'; g.strokeRect(LIFT.x0 - 2, py, LIFT.x1 - LIFT.x0 + 4, 6);
    const bw = 36, bh = 26, bx = B.x - bw / 2;
    if (B.ice > .01) { const h = B.ice * (bh - 4); g.fillStyle = 'rgba(190,228,248,.95)'; g.fillRect(bx + 2, bTop + bh - 2 - h, bw - 4, h); }
    if (B.pow > .01) { const h0 = B.ice * (bh - 4), h = B.pow * (bh - 4); g.fillStyle = rgb(244, 247, 252); g.fillRect(bx + 2, bTop + bh - 2 - h0 - h, bw - 4, h); }
    g.strokeStyle = '#b08a52'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(bx, bTop); g.lineTo(bx + 3, bTop + bh); g.lineTo(bx + bw - 3, bTop + bh); g.lineTo(bx + bw, bTop); g.stroke();
    g.lineWidth = .8; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(bx + i * bw / 6, bTop + 2); g.lineTo(bx + i * bw / 6, bTop + bh); g.stroke(); }
    for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(bx + 1, bTop + j * bh / 4); g.lineTo(bx + bw - 1, bTop + j * bh / 4); g.stroke(); }
    g.beginPath(); g.moveTo(bx, bTop); g.lineTo(B.x, bTop - 8); g.lineTo(bx + bw, bTop); g.stroke();
    if (B.drip > 0) for (let i = 0; i < 5; i++) { const p = ((t * 1.6 + i * .2) % 1); circle(g, bx + 6 + i * 6, bTop + bh + p * (G0 - bTop - bh), 1.3, `rgba(110,165,220,${B.drip * (1 - p * .6)})`); }
  }

  const dbg = {
    lamp(x, y) { L.tx = L.x = x; L.ty = L.y = y; }, tilt(v) { tiltT = v; }, storm: startStorm,
    seg(i) { reset(i); }, get deer() { return deer; }, get S() { return S; }, get T() { return T; }, pit: () => S.pit && pitAvg(),
  };
  return { dbg, update, draw, down, move, up, hint, tips, get operable() { return cut <= 0 && refill <= 0; } };
}
