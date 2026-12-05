// 第 4 关 · 倾斜（雪景球）
// 新规则：拖动木座 → 球倾斜 → 球里的“重力”跟着转；干的粉雪会顺着坡流动、堆积。
// 沿用第 3 关：灯 = 日月；近 = 暖、远 = 冷。
//   暖 + 晒到 → 粉雪变湿、变黏（不再流动）；冷 → 湿雪变回粉雪。（试玩后去掉了“久暖就化”：它只制造手速压力）
//   小鹿：深的粉雪（堆得比地面高出一截）陷脚走不了；湿雪踩得住；有冰才能过湖；天黑不走。
// 三段：①把雪倒进裂缝（倒过头会把路堵住）②只让一堆雪变黏，另一堆倒进裂缝 ③雪球：滚大、过冰、撞倒枯树搭桥
import { W, H, clamp, dist, approach, glow, poly, circle, drawLantern, drawDeer } from './kit.js';
import { C, R, BASE_Y, skyOf, tempOf, clipInside, drawSky, drawGlass, drawBase, litAt, inPoly } from './globe.js';

const G0 = 530, X0 = 42, DX = 4, N = 77;            // 列：x = 42 … 346
const colX = i => X0 + i * DX;
const MAXTILT = .72, REPOSE = 2.3;            // 粉雪的休止角约 30°

function stage(i) {
  const gnd = new Array(N).fill(G0), snow = new Array(N).fill(0), wet = new Array(N).fill(0), wt = new Array(N).fill(0);
  const S = { gnd, snow, wet, wt, rocks: [], pond: null, start: 50, goal: 330, ball: null, tree: null, crack: null };
  const each = (a, b, f) => { for (let k = 0; k < N; k++) { const x = colX(k); if (x >= a && x <= b) f(k, x); } };
  if (i === 0) {
    each(162, 194, k => gnd[k] = 555);
    each(44, 156, (k, x) => snow[k] = Math.max(0, 30 * (1 - Math.abs(x - 100) / 56)));
  } else if (i === 1) {
    S.start = 48;
    each(120, 140, k => gnd[k] = 550);
    each(300, 346, k => gnd[k] = 494);
    each(150, 214, (k, x) => snow[k] = Math.max(0, 20 * (1 - Math.abs(x - 182) / 32)));
    each(232, 298, (k, x) => snow[k] = 36 * (x - 232) / 66 + 1);
    S.rocks = [[[146, 470], [228, 470], [228, 530], [222, 530], [222, 478], [146, 478]]];
  } else {
    S.start = 46; S.goal = 336;
    each(52, 68, (k, x) => gnd[k] = G0 + 3 * (1 - Math.abs(x - 60) / 8));
    each(96, 150, k => snow[k] = 6);
    S.pond = { x0: 160, x1: 230, ice: 0 };
    each(160, 230, k => gnd[k] = 534);
    S.crack = { x0: 272, x1: 310 };
    each(272, 310, k => gnd[k] = 580);
    S.tree = { x: 262, fall: 0, down: false };
    S.ball = { x: 60, v: 0, r: 8, sink: 0, home: 60 };
  }
  return S;
}

export function level4({ audio, log, done }) {
  let si = 0, S = stage(0);
  const L = { x: 195, y: 212, tx: 195, ty: 212 };
  let T = 0, tilt = 0, tiltT = 0, drag = null, cut = 0, pulse = 0, glintX = 0, glintA = 0;
  const deer = { x: 50, walk: 0, face: 1, why: '', fade: 1 };
  let lastTiltLog = 0, lastFill = false;
  let everTilted = false, stT = 0, ghost = 0, collapseT = 0, refill = 0, puff = 0;
  function reset(i) { si = i; S = stage(i); deer.x = S.start; deer.why = ''; tilt = tiltT = 0; stT = 0; collapseT = 0; log.state('第 ' + (i + 1) + ' 段开始'); }
  reset(0);

  const idx = x => clamp(Math.round((x - X0) / DX), 0, N - 1);
  const surf = x => { const k = idx(x); return S.gnd[k] - S.snow[k]; };
  const treeBridge = () => S.tree && S.tree.down && S.tree.fall >= 1;
  const walk = x => S.crack && treeBridge() && x >= S.crack.x0 - 4 && x <= S.crack.x1 + 4 ? G0 - 3 : surf(x);

  function down(x, y) {
    if (y > BASE_Y - 6) { drag = { x, t0: tiltT }; return; }
    L.tx = x; L.ty = y - 40;
  }
  function move(x, y, d) {
    if (!d) return;
    if (drag) { tiltT = clamp(drag.t0 + (x - drag.x) / 150, -MAXTILT, MAXTILT); if (Math.abs(tiltT) > .08) { everTilted = true; ghost = 0; } return; }
    L.tx = x; L.ty = y - 40;
  }
  function up() { if (drag) { log.attempt('倾斜到 ' + Math.round(tilt * 57) + '°'); drag = null; } }

  // 粉雪流动（本地坐标里的“重力”方向随倾斜改变）
  function flow(dt) {
    const s = Math.sin(tilt), c = Math.cos(tilt);
    const U = k => -(colX(k) * s + (S.gnd[k] - S.snow[k]) * c);   // 势能：越大越“高”
    for (let it = 0; it < 3; it++) {
      for (let k = 0; k < N - 1; k++) {
        const j = k + 1, d = U(k) - U(j);
        if (d > REPOSE && S.snow[k] > 0 && S.wet[k] < .5) { const m = Math.min(S.snow[k], (d - REPOSE) * .22); S.snow[k] -= m; S.snow[j] += m; }
        else if (-d > REPOSE && S.snow[j] > 0 && S.wet[j] < .5) { const m = Math.min(S.snow[j], (-d - REPOSE) * .22); S.snow[j] -= m; S.snow[k] += m; }
      }
    }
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

  function update(dt, t) {
    L.tx = clamp(L.tx, 12, W - 12); L.ty = clamp(L.ty, 40, BASE_Y - 30);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
    const dd = dist(L.x, L.y, C.x, C.y); if (dd < R + 20) { L.x = C.x + (L.x - C.x) / dd * (R + 20); L.y = C.y + (L.y - C.y) / dd * (R + 20); }
    tilt = approach(tilt, tiltT, 6, dt);
    const sky = skyOf(L);
    const T0 = T; T = approach(T, tempOf(sky.d), 1.3, dt);
    if (T0 <= .3 && T > .3) log.state('球里变暖'); if (T0 >= -.3 && T < -.3) log.state('球里变冷');
    pulse = Math.max(0, pulse - dt); glintA = Math.max(0, glintA - dt * .5);
    if (cut > 0) { cut -= dt; if (cut <= 0) { if (si < 2) reset(si + 1); else done(); } return; }
    stT += dt; puff += dt;
    // 还没人发现木座能拖：几秒后出现一只半透明的手，示范拖动木座
    if (!everTilted && si === 0 && stT > 6 && ghost <= 0) ghost = 3.2;
    ghost = Math.max(0, ghost - dt);
    // 雪坡塌了（4-2 倒错了方向，或者化光了）→ 球里下一阵雪，这一段复原，不必找重来按钮
    if (refill > 0) { refill -= dt; if (refill <= 0) { reset(si); log.attempt('雪坡塌了，下雪复原'); } }
    else if (si === 1) {
      let ramp = 0; for (let k = 0; k < N; k++) { const x = colX(k); if (x >= 280 && x <= 298) ramp += S.snow[k]; }
      collapseT = ramp < 120 ? collapseT + dt : 0;
      if (collapseT > 1.2) { refill = 2.4; audio.silk && audio.silk(); }
    }

    // 本地坐标下的光方向
    const cs = Math.cos(-tilt), sn = Math.sin(-tilt);
    const ldir = [sky.dir[0] * cs - sky.dir[1] * sn, sky.dir[0] * sn + sky.dir[1] * cs];
    const up = sky.up;
    const warm = T > .3, cold = T < -.3;
    let wetChanged = false;
    for (let k = 0; k < N; k++) {
      if (S.snow[k] <= .5) { S.wet[k] = 0; continue; }
      const x = colX(k), y = S.gnd[k] - S.snow[k] - 1;
      const lit = up && litAt(x, y, ldir, surf, S.rocks, inPoly);
      const w0 = S.wet[k];
      // 暖 + 晒到 → 变湿变黏；只有冷才会让它变回粉雪。这一关不再化雪：不考验手速，只考验想没想到
      if (warm && lit) S.wet[k] = Math.min(1, S.wet[k] + dt / .9);
      else if (cold) S.wet[k] = Math.max(0, S.wet[k] - dt / 2);
      if ((w0 < .5) !== (S.wet[k] < .5)) wetChanged = true;
    }
    if (wetChanged && t - (S.wetLogT || -9) > 1.5) { S.wetLogT = t; log.state(warm ? '一部分雪变湿变黏' : '湿雪变回粉雪'); }
    flow(dt);
    if (Math.abs(tilt - lastTiltLog) > .2) { lastTiltLog = tilt; log.state('球倾斜'); }
    if (S.pond) { const a = S.pond.ice; if (cold) S.pond.ice = Math.min(1, a + dt / 1.6); if (warm) S.pond.ice = Math.max(0, a - dt / 1.2); if (a < 1 && S.pond.ice >= 1) log.state('湖面结冰'); if (a >= 1 && S.pond.ice < 1) log.state('湖面化了'); }
    // 裂缝填满了吗
    const crev = S.gnd.findIndex(v => v > 560);
    if (crev >= 0) { let full = true; for (let k = 0; k < N; k++) if (S.gnd[k] > 560 && S.gnd[k] - S.snow[k] > G0 + 6) full = false; if (full !== lastFill) { lastFill = full; if (!S.crack) log.state(full ? '裂缝被雪填平' : '裂缝又空了'); } }

    // 雪球
    const B = S.ball;
    if (B) {
      if (B.sink > 0) { B.sink -= dt; if (B.sink <= 0) { B.x = B.home; B.v = 0; B.r = 8; } }
      else {
        const k = idx(B.x), slope = (surf(B.x + 3) - surf(B.x - 3)) / 6;
        const onIce = S.pond && B.x > S.pond.x0 && B.x < S.pond.x1 && S.pond.ice >= 1;
        const onWater = S.pond && B.x > S.pond.x0 + 6 && B.x < S.pond.x1 - 6 && S.pond.ice < 1;
        B.v += 300 * (Math.sin(tilt) + Math.cos(tilt) * slope * .9) * dt;
        const damp = S.wet[k] > .5 ? 7 : onIce ? .05 : S.snow[k] > 1 ? .9 : .5;
        B.v *= Math.exp(-damp * dt);
        B.x += B.v * dt;
        if (S.snow[k] > 1 && S.wet[k] < .5 && Math.abs(B.v) > 8 && B.r < 14) { const m = Math.min(S.snow[k] - .5, Math.abs(B.v) * dt * .06); S.snow[k] -= m; B.r = Math.min(14, B.r + m * .8); if (B.r > 11 && !B.big) { B.big = true; log.state('雪球滚大了'); } }
        if (onWater) { B.sink = 1.6; B.big = false; log.attempt('雪球沉进水里'); audio.step(.4); }
        const T_ = S.tree;
        if (T_ && !T_.down && B.x + B.r > T_.x - 3 && B.v > 0) {
          if (B.r >= 11 && B.v > 60) { T_.down = true; log.state('雪球撞倒枯树，树横在裂缝上'); audio.wick(.8); audio.step(1); }
          else { if (B.v > 20) { log.attempt(B.r < 11 ? '雪球太小，弹回来' : '雪球太慢，弹回来'); audio.step(.3); } B.v = -B.v * .35; B.x = T_.x - 3 - B.r; }
        }
        if (S.crack && B.x > S.crack.x0 && B.x < S.crack.x1 && !treeBridge()) { B.sink = 1.2; log.attempt('雪球掉进裂缝'); }
        B.x = clamp(B.x, X0 + B.r, X0 + (N - 1) * DX - B.r);
      }
      if (S.tree && S.tree.down) S.tree.fall = Math.min(1, S.tree.fall + dt * 1.4);
    }

    // 鹿
    if (!up) { if (deer.why !== 'dark') { deer.why = 'dark'; log.attempt('天黑，鹿停下'); } return; }
    const ahead = deer.x + 6, b = blockedAt(ahead);
    const step = Math.abs(walk(ahead) - walk(deer.x));
    if (!b && step < 9 && deer.x < S.goal) { deer.x += 30 * dt; deer.walk += dt * 9; deer.face = 1; if (deer.why) deer.why = ''; }
    else if (deer.x < S.goal) { const why = b || 'steep'; if (deer.why !== why) { deer.why = why; log.attempt('鹿停下：' + ({ powder: '粉雪太深', pond: '湖是水', crack: '裂缝', hole: '裂缝', steep: '太陡' })[why]); } }
    if (deer.x >= S.goal) { log.state('第 ' + (si + 1) + ' 段完成'); audio.swell(); audio.pluck(4 + si, .7); cut = 1.4; }
  }

  function tips() {
    if (si === 0) return ['拖动球下面的木座，雪景球会倾斜，干的粉雪会往低处流。鹿被太深的粉雪挡住了。', '按住木座往右拖，把鹿前面的雪堆倒进右边的裂缝；裂缝填平、雪堆变矮后，把球扶正。倒得太猛，雪会堆到终点前面。'];
    if (si === 1) return ['这次要往左倒，把中间的雪堆倒进左边的裂缝——可右边通往高台的雪坡也会被一起倒掉。有没有办法让雪坡“粘住”？', '晒暖的雪会变湿、变黏，倾斜也不会流。把灯贴近球的正上方（靠近 = 暖），等右边的雪坡变成灰蓝色。中间的雪堆有石檐挡着，晒不到。', '雪坡变灰蓝后，灯留在原处别动，按住木座往左拖。'];
    return ['雪球在左边的浅坑里，滚过粉雪会变大，够大、够快才能撞倒枯树，让树横在裂缝上。', '湖是水的话雪球会沉下去。先把灯拿远让湖结冰，再把球往右倾斜，让雪球冲出去。'];
  }
  function onTip() { if (si === 0 && !everTilted) ghost = 3.2; }

  function hint(n) {
    pulse = 1; glintA = 1;
    if (!everTilted) ghost = 3.2;
    glintX = deer.why === 'powder' || deer.why === 'hole' ? deer.x + 30 : deer.why === 'crack' ? (S.ball ? S.ball.x : 290) : deer.x + 20;
  }

  function draw(g, t) {
    g.fillStyle = '#0d121a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#16120e'; g.fillRect(0, BASE_Y + 40, W, H);
    const sky = skyOf(L);
    g.save(); clipInside(g);
    drawSky(g, T, sky, 0, pulse);
    g.translate(C.x, C.y); g.rotate(tilt); g.translate(-C.x, -C.y);
    const shade = (sky.up ? 1 : .35) * (.6 + .4 * clamp((T + 1) / 2, 0, 1));
    // 地面
    g.fillStyle = `rgb(${110 * shade | 0},${100 * shade | 0},${95 * shade | 0})`;
    g.beginPath(); g.moveTo(colX(0) - 40, 900); for (let k = 0; k < N; k++) g.lineTo(colX(k), S.gnd[k]); g.lineTo(colX(N - 1) + 40, S.gnd[N - 1]); g.lineTo(colX(N - 1) + 40, 900); g.fill();
    if (S.pond) { g.fillStyle = S.pond.ice >= 1 ? '#bfe3f5' : '#3e6c98'; g.fillRect(S.pond.x0, 532, S.pond.x1 - S.pond.x0, 6); if (S.pond.ice > 0 && S.pond.ice < 1) { g.fillStyle = `rgba(220,240,255,${S.pond.ice})`; g.fillRect(S.pond.x0, 532, (S.pond.x1 - S.pond.x0) * S.pond.ice, 2); } }
    // 雪：粉雪白，湿雪偏灰蓝、发亮
    for (let k = 0; k < N; k++) {
      if (S.snow[k] < .3) continue;
      const x = colX(k), y = S.gnd[k] - S.snow[k], w = S.wet[k];
      // 粉雪：蓬松的白；湿雪：明显发暗的灰蓝、表面一条亮边、偶尔有水珠闪光（一眼看出“不一样了”）
      const mix = (a, b) => (a + (b - a) * w) | 0;
      g.fillStyle = `rgb(${mix(240 * shade + 15, 120 * shade + 30)},${mix(244 * shade + 11, 145 * shade + 30)},${mix(250 * shade + 5, 185 * shade + 30)})`;
      g.fillRect(x - DX / 2, y, DX + .6, S.snow[k]);
      if (w > .5) {
        g.fillStyle = `rgba(225,240,255,${.55 + .3 * Math.sin(t * 2 + k * .7)})`; g.fillRect(x - DX / 2, y, DX + .6, 1.6);
        if ((k * 7 + Math.floor(t * 2)) % 9 === 0) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x - 1, y + 2, 2, 2); }
      } else if (w < .05 && k % 3 === 0) { g.fillStyle = `rgba(255,255,255,${.5 * shade})`; g.fillRect(x - 1, y - .8, 2, 1); }
    }
    S.rocks.forEach(r => poly(g, r, `rgb(${90 * shade | 0},${84 * shade | 0},${80 * shade | 0})`));
    if (S.tree) {
      const T_ = S.tree, a = T_.fall * Math.PI / 2;
      g.save(); g.translate(T_.x, G0); g.rotate(a);
      g.strokeStyle = '#5b4632'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -56); g.moveTo(0, -30); g.lineTo(-10, -42); g.moveTo(0, -38); g.lineTo(9, -48); g.stroke();
      g.restore();
    }
    if (S.ball && S.ball.sink <= 0) { const B = S.ball; circle(g, B.x, surf(B.x) - B.r, B.r, '#f2f6fb', 'rgba(150,170,200,.6)'); }
    if (glintA > 0) glow(g, glintX, surf(glintX) - 10, 26, 'rgba(255,255,255,A)', glintA * .4);
    drawDeer(g, deer.x, walk(deer.x), .62, '#5a3d2a', deer.face, deer.walk);
    // 鹿被深粉雪挡住：前蹄刨雪，扬起雪粉
    if (deer.why === 'powder') { const p = (puff % .9) / .9, px = deer.x + 9; for (let i = 0; i < 4; i++) circle(g, px + i * 3 - 3 + p * 6, surf(px) - 3 - p * (8 + i * 3), 1.4, `rgba(255,255,255,${(1 - p) * .9})`); }
    // 终点
    glow(g, S.goal + 6, surf(S.goal + 6) - 14, 18, 'rgba(255,230,170,A)', .3);
    if (!sky.up) { g.setTransform(g.getTransform()); }
    g.restore();
    if (!sky.up) { g.save(); clipInside(g); g.fillStyle = 'rgba(2,4,10,.5)'; g.fillRect(C.x - R, C.y - R, 2 * R, 2 * R); g.restore(); }
    drawGlass(g, T, t);
    drawBase(g, tilt);
    // 木座上的握把和左右箭头：可以拖（没拖过之前一直呼吸）
    const breathe = everTilted ? .45 : .55 + .4 * Math.sin(t * 3);
    g.globalAlpha = breathe;
    g.strokeStyle = '#e0bb6a'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(C.x - 34, BASE_Y + 34); g.lineTo(C.x + 34, BASE_Y + 34); g.stroke();
    const ax = everTilted ? 0 : 4 * Math.sin(t * 3);
    [[-1, C.x - 52 - ax], [1, C.x + 52 + ax]].forEach(([s, x]) => { g.beginPath(); g.moveTo(x - 6 * s, BASE_Y + 27); g.lineTo(x, BASE_Y + 34); g.lineTo(x - 6 * s, BASE_Y + 41); g.stroke(); });
    g.globalAlpha = 1;
    // 示范的手：按住木座，往右拖
    if (ghost > 0) {
      const p = clamp((3.2 - ghost) / 2.4, 0, 1), e = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      const hx = C.x - 30 + 90 * e, hy = BASE_Y + 40, a = Math.min(1, ghost * 2, (3.2 - ghost) * 3) * .75;
      g.globalAlpha = a; g.fillStyle = '#f2ece2'; g.strokeStyle = 'rgba(40,30,20,.5)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(hx + 4, hy + 26, 13, 16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(hx - 4, hy - 6, 9, 30, 4.5) : g.rect(hx - 4, hy - 6, 9, 30); g.fill(); g.stroke();
      if (p > .05 && p < 1) { glow(g, hx, hy - 4, 14, 'rgba(255,230,170,A)', .6); }
      g.globalAlpha = 1;
    }
    // 下雪复原
    if (refill > 0) { g.save(); clipInside(g); for (let i = 0; i < 70; i++) { const fx = C.x - R + ((i * 53.7) % (2 * R)), fy = C.y - R + ((i * 97 + t * 60 * (1 + i % 3 * .3)) % (2 * R)); circle(g, fx, fy, 1.6, `rgba(255,255,255,${Math.min(1, refill)})`); } g.restore(); }
    drawLantern(g, L.x, L.y, t, 1, T > 0 ? '255,190,110' : '200,220,255');
    [0, 1, 2].forEach(i => circle(g, W / 2 + (i - 1) * 10, 44, 2, i <= si ? '#c9a45a' : '#3a4250'));
  }

  const dbg = { lamp(x, y) { L.tx = L.x = x; L.ty = L.y = y; }, get deer() { return deer; }, get T() { return T; }, get S() { return typeof S !== 'undefined' ? S : null; }, tilt(v) { if (typeof tiltT !== 'undefined') tiltT = v; } };
  return { dbg, update, draw, down, move, up, hint, tips, onTip, get operable() { return cut <= 0; } };
}
