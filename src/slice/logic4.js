// 垂直切片 · 第 4 关的规则（纯逻辑）。三段：①雪倒进裂缝 ②只让雪坡变黏，再倒 ③雪球撞倒枯树
// 摇篮底座：按住拖动就倾斜，松手会慢慢摆回水平（像真的摇篮）。
// 暖 + 晒到 → 粉雪变湿变黏（不流）；冷 → 变回粉雪。不化雪（试玩后去掉了手速压力）。
import { C, R, skyOf, tempOf, litAt, inPoly, clamp, approach } from './geom.js';

export const G0 = 530, X0 = 42, DX = 4, N = 77;
export const colX = i => X0 + i * DX;
export const MAXTILT = .8;
const REPOSE = 2.3;       // 粉雪起滑的坡度（静止时能堆这么陡）
const REPOSE_DYN = 1.7;    // 一旦滑起来，要滑到这么缓才停：像细沙一样"哗"一下整片泻下去，不是一点一点挪（试玩反馈：像稀泥）
const RATE = .2;         // 每一步搬走超出部分的比例（< .5 才稳定）
const GROW = 2.4;   // 雪球每滚一趟最多长这么多：一趟不够撞倒树（要 11），得滚回去再滚一次（试玩反馈：一次就撞倒太简单）

export function stage(i) {
  const gnd = new Array(N).fill(G0), snow = new Array(N).fill(0), wet = new Array(N).fill(0);
  const S = { i, gnd, snow, wet, rocks: [], shade: null, pond: null, start: 60, goal: 330, ball: null, tree: null, crack: null };
  const each = (a, b, f) => { for (let k = 0; k < N; k++) { const x = colX(k); if (x >= a && x <= b) f(k, x); } };
  if (i === 0) {
    S.goal = 290; // 倒多了的雪会堆在右边的球壁下，终点停在它前面
    each(162, 194, k => gnd[k] = 555);
    each(44, 156, (k, x) => snow[k] = Math.max(0, 30 * (1 - Math.abs(x - 100) / 56)));
  } else if (i === 1) {
    S.start = 60;
    each(120, 140, k => gnd[k] = 550);
    each(300, 346, k => gnd[k] = 494);
    each(150, 214, (k, x) => snow[k] = Math.max(0, 20 * (1 - Math.abs(x - 182) / 32)));
    each(232, 298, (k, x) => snow[k] = 36 * (x - 232) / 66 + 1);
    // 石檐：业主（朋友试玩）——原来只盖到 146，檐下的雪看着也像被晒着，想不到"檐下的雪不会黏、能倒下来"；
    //   而且檐的左头和裂缝之间露着一截，慢慢倒时雪流到那儿被晒黏、卡住，再也倒不进裂缝。檐往左一直伸到裂缝边上，也厚一点
    S.rocks = [[[116, 466], [228, 466], [228, 530], [222, 530], [222, 478], [116, 478]]];
    S.shade = [116, 228];   // 檐底下：怎么照都是阴影，雪不会黏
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
    S.packed = true;
    S.ball = { x: 74, v: 0, r: 8, sink: 0, home: 74, roll: 0, cap: 8 + GROW, rest: 0 };
  }
  return S;
}

export function createLogic4({ log, fx }) {
  let S = stage(0);
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  const W = { T: 0, tilt: 0, tiltT: 0, holding: false, flow: 0, sky: null, done: false, stageDone: false, refill: 0 };
  const deer = { x: 50, walk: 0, face: 1, why: '', moving: false, calm: 0 };
  let lastFill = false, collapseT = 0, wetLogT = -9, time = 0, lastTiltLog = 0;

  function setStage(i) { S = stage(i); deer.x = S.start; deer.why = ''; W.tilt = W.tiltT = 0; W.stageDone = false; collapseT = 0; W.refill = 0; log.state('第 4 关第 ' + (i + 1) + ' 段开始'); }
  const idx = x => clamp(Math.round((x - X0) / DX), 0, N - 1);
  const surf = x => { const k = idx(x); return S.gnd[k] - S.snow[k]; };
  const treeBridge = () => S.tree && S.tree.down && S.tree.fall >= 1;
  const walkY = x => S.crack && treeBridge() && x >= S.crack.x0 - 4 && x <= S.crack.x1 + 4 ? G0 - 3 : surf(x);

  const slide = new Float32Array(N);   // 每一列"还在滑"的余量（秒）：滑起来的雪带着旁边的一起走
  function flow(dt) {
    if (S.packed) return 0;   // 第 3 段的薄雪是压实的：不流，只让雪球滚起来粘走
    const s = Math.sin(W.tilt), c = Math.cos(W.tilt);
    for (let k = 0; k < N; k++) slide[k] = Math.max(0, slide[k] - dt);
    const U = k => -(colX(k) * s + (S.gnd[k] - S.snow[k]) * c);
    // 落进坑里的雪会卡住压实：低于地面的那一截不再流走（试玩后改：不用掐时机松手）
    const free = k => Math.max(0, S.snow[k] - Math.max(0, S.gnd[k] - G0));
    let moved = 0;
    // 步数跟着帧时长走：手机掉到 30 帧时流得一样快
    const its = Math.max(1, Math.min(24, Math.round(dt * 60 * 8)));
    for (let it = 0; it < its; it++) for (let k = 0; k < N - 1; k++) {
      const j = k + 1, d = U(k) - U(j);
      const thr = (slide[k] > 0 || slide[j] > 0) && Math.abs(W.tilt) > .25 ? REPOSE_DYN : REPOSE;   // 只有真的倾斜着才会整片泻下去；放平以后照常按静止的坡度停住
      if (d > thr && free(k) > 0 && S.wet[k] < .5) { const m = Math.min(free(k), (d - thr) * RATE); S.snow[k] -= m; S.snow[j] += m; moved += m; if (m > .02) slide[k] = slide[j] = .35; }
      else if (-d > thr && free(j) > 0 && S.wet[j] < .5) { const m = Math.min(free(j), (-d - thr) * RATE); S.snow[j] -= m; S.snow[k] += m; moved += m; if (m > .02) slide[k] = slide[j] = .35; }
    }
    moved /= its / 3;   // W.flow 的刻度保持和原来一样（鹿等雪停用的是它）
    return moved;
  }
  function blockedAt(x) {
    const k = idx(x);
    if (S.pond && x >= S.pond.x0 && x <= S.pond.x1) return S.pond.ice >= 1 ? '' : 'pond';
    if (S.crack && x >= S.crack.x0 - 2 && x <= S.crack.x1 + 2) return treeBridge() ? '' : 'crack';
    const sy = S.gnd[k] - S.snow[k];
    if (S.snow[k] > 2 && sy < G0 - 16 && S.wet[k] < .5 && S.gnd[k] >= G0) return 'powder';
    if (sy > G0 + 6 && S.gnd[k] > G0 + 6) return 'hole';
    return '';
  }

  function update(dt, bounds) {
    time += dt;
    L.tx = clamp(L.tx, bounds.x0, bounds.x1); L.ty = clamp(L.ty, bounds.y0, bounds.y1);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    const dd = Math.hypot(L.x - C.x, L.y - C.y);
    if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    if (!W.holding) W.tiltT = approach(W.tiltT, 0, 1.6, dt);        // 摇篮慢慢摆回水平
    const t0 = W.tilt; W.tilt = approach(W.tilt, W.tiltT, 7, dt); W.tiltVel = (W.tilt - t0) / Math.max(dt, 1e-4);
    const sky = skyOf(L); W.sky = sky;
    const T0 = W.T; W.T = approach(W.T, tempOf(sky.d), tempOf(sky.d) < W.T ? 1.9 : 1.3, dt);   // 变冷快一点（变暖不变）
    if (T0 <= .3 && W.T > .3) log.state('球里变暖'); if (T0 >= -.3 && W.T < -.3) log.state('球里变冷');
    if (W.stageDone || W.done) { W.flow = approach(W.flow, 0, 4, dt); return; }

    // 雪坡塌了（4-2）→ 下一阵雪复原
    if (W.refill > 0) { W.refill -= dt; if (W.refill <= 0) { Object.assign(S, stage(S.i)); deer.x = S.start; deer.why = ''; log.attempt('雪坡塌了，下雪复原'); } return; }
    if (S.i === 1) {
      let ramp = 0; for (let k = 0; k < N; k++) { const x = colX(k); if (x >= 280 && x <= 298) ramp += S.snow[k]; }
      collapseT = ramp < 120 ? collapseT + dt : 0;
      if (collapseT > 1.2) { W.refill = 2.6; fx.refill(); return; }
    }

    const cs = Math.cos(-W.tilt), sn = Math.sin(-W.tilt);
    const ldir = [sky.dir[0] * cs - sky.dir[1] * sn, sky.dir[0] * sn + sky.dir[1] * cs];
    const warm = W.T > .3, cold = W.T < -.3;
    let wetChanged = false;
    for (let k = 0; k < N; k++) {
      if (S.snow[k] <= .5) { S.wet[k] = 0; continue; }
      const x = colX(k), y = S.gnd[k] - S.snow[k] - 1;
      const lit = sky.up && !(S.shade && x >= S.shade[0] && x <= S.shade[1]) && litAt(x, y, ldir, surf, S.rocks, inPoly);
      const w0 = S.wet[k];
      if (warm && lit) S.wet[k] = Math.min(1, S.wet[k] + dt / .9);
      else if (cold) S.wet[k] = Math.max(0, S.wet[k] - dt / 2);
      if ((w0 < .5) !== (S.wet[k] < .5)) wetChanged = true;
    }
    if (wetChanged && time - wetLogT > 1.5) { wetLogT = time; log.state(warm ? '一部分雪变湿变黏' : '湿雪变回粉雪'); fx.wet(warm); }
    const moved = flow(dt);
    W.flow = approach(W.flow, Math.min(1, moved * 2.5), 6, dt);
    if (Math.abs(W.tilt - lastTiltLog) > .2) { lastTiltLog = W.tilt; log.state('球倾斜'); }
    if (S.pond) { const a = S.pond.ice; if (cold) S.pond.ice = Math.min(1, a + dt / 1.2); if (warm) S.pond.ice = Math.max(0, a - dt / 1.2); if (a < 1 && S.pond.ice >= 1) { log.state('湖面结冰'); fx.freezeDone(); } if (a >= 1 && S.pond.ice < 1) log.state('湖面化了'); }
    const crev = S.gnd.findIndex(v => v > 560);
    if (crev >= 0 && !S.crack) { let full = true; for (let k = 0; k < N; k++) if (S.gnd[k] > 560 && S.gnd[k] - S.snow[k] > G0 + 6) full = false; if (full !== lastFill) { lastFill = full; log.state(full ? '裂缝被雪填平' : '裂缝又空了'); } }

    // 雪球
    const B = S.ball;
    if (B) {
      if (B.sink > 0) { B.sink -= dt; if (B.sink <= 0) { B.x = B.home; B.v = 0; B.r = 8; B.big = false; B.cap = 8 + GROW; B.rest = 0; B.back = false; } }
      else {
        const k = idx(B.x), slope = (surf(B.x + 3) - surf(B.x - 3)) / 6;
        const onIce = S.pond && B.x > S.pond.x0 && B.x < S.pond.x1 && S.pond.ice >= 1;
        const onWater = S.pond && B.x > S.pond.x0 + 6 && B.x < S.pond.x1 - 6 && S.pond.ice < 1;
        B.v += 300 * (Math.sin(W.tilt) + Math.cos(W.tilt) * slope * .9) * dt;
        const damp = S.wet[k] > .5 ? 7 : onIce ? .05 : S.snow[k] > 1 ? .9 : .5;
        B.v *= Math.exp(-damp * dt);
        // 停稳之后再滚起来，算新的一趟：这一趟最多再长 GROW
        if (Math.abs(B.v) < 6) B.rest += dt; else { if (B.rest > .35) B.cap = Math.min(14, B.r + GROW); B.rest = 0; }
        // 滚回粉雪上（往左滚过雪带）再往右滚，也算新的一趟：雪球在坑里、冰面上常常停不稳（以前只认"停稳再滚"，试玩时滚了三趟还是长不大）
        if (B.v < -8 && B.x < 150) B.back = true;
        else if (B.v > 8 && B.back) { B.back = false; B.cap = Math.min(14, B.r + GROW); }
        B.x += B.v * dt; B.roll += B.v * dt / Math.max(4, B.r);
        if (S.snow[k] > 1 && S.wet[k] < .5 && Math.abs(B.v) > 8 && B.r < B.cap) { const m = Math.min(S.snow[k] - .5, Math.abs(B.v) * dt * .06); S.snow[k] -= m; B.r = Math.min(B.cap, B.r + m * .8); if (B.r > 11 && !B.big) { B.big = true; log.state('雪球滚大了'); } }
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

    // 鹿
    deer.moving = false;
    if (!sky.up) { if (deer.why !== 'dark') { deer.why = 'dark'; log.attempt('天黑，鹿停下'); } return; }
    // 球还斜着、雪还在流：鹿站稳了等，不踩着正在流走的雪往前蹭。球摆回水平、雪停了，再等一小会儿才走（先倒雪，再顺顺当当走完）
    const settled = Math.abs(W.tilt) < .12 && W.flow < .08;
    deer.calm = settled ? (deer.calm || 0) + dt : 0;
    if (deer.calm < .45) return;
    const ahead = deer.x + 6, b = blockedAt(ahead);
    const step = Math.abs(walkY(ahead) - walkY(deer.x));
    if (!b && step < 9 && deer.x < S.goal) { deer.x += 30 * dt; deer.walk += dt * 9; deer.face = 1; deer.moving = true; if (deer.why) deer.why = ''; }
    else if (deer.x < S.goal) { const why = b || 'steep'; if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ powder: '粉雪太深', pond: '湖是水', crack: '裂缝', hole: '裂缝', steep: '太陡' })[why]); } }
    if (deer.x >= S.goal) { W.stageDone = true; log.state('第 4 关第 ' + (S.i + 1) + ' 段完成'); }
  }

  function tips() {   // 业主 2026-12-07 定稿：短、只说怎么做
    if (S.i === 0) return ['按住底座左右拖，球会倾斜', '往右拖住，等雪堆流进裂缝'];
    if (S.i === 1) return ['晒暖的雪会化一点、黏住不动；冷的雪是干粉，一斜就滑', '先把右边的雪坡晒黏，往左倒的时候它才不会跟着滑', '灯贴近球正上方，等雪坡变灰，再往左拖，檐下没晒到的雪会倒进裂缝'];   // 业主 2026-12-08：很多人卡在"为什么要晒"，第一条先把道理说清楚
    return ['雪球要滚大、滚快，才撞得倒枯树', '先把灯拿远，让湖结冰', '往右冲一次，再往左拖回来，多滚几次'];
  }
  // 跳过这一段（提示都看完还过不去）：直接接上本来过关以后的转场
  const skip = { can: () => !W.stageDone, go() { W.stageDone = true; log.state('跳过这一段'); } };

  return {
    L, W, deer, get S() { return S; }, update, setStage, tips, skip, surf, walkY, idx,
    hold(v) { W.holding = true; W.tiltT = clamp(v, -MAXTILT, MAXTILT); }, release() { W.holding = false; },
  };
}
