// 第 2 关的规则（纯逻辑，设计坐标 390×844；从灰盒 l2.js 移植）
// 皮影戏台：灯在幕后，架子上的东西是彩色半透明的皮影，它们的影子投在幕上。
// 鹿是一个影子，只能走在影子里；被光照到就退回最近的影子，无处可退就散掉、回到起点。
// 灯越低、越偏，影子越长；灯挂在链子上，不能低于一条高度。第 3 段：灯的热让风车转，转盘换一个剪影。
// 多边形就是画面上皮影的轮廓：判定和画面用的是同一组形状。
import { clamp, approach, lampRate } from './geom.js';

export const LAMP_R = 12, SHELF = 620, L_MAXY = 400, L_MINY = 70, HOP = 10, LX0 = 10, LX1 = 380;
export const MILL = { x: 155, y: 462, r: 78 };
const rect = (x0, y0, x1, y1) => [[x0, y1], [x0, y0], [x1, y0], [x1, y1]];

// 一件皮影道具：parts 是挡光的多边形；foot 是它脚下永远暗的一段架子
const prop = (kind, color, parts, foot) => ({ kind, color, parts, foot });

// 环：外圈一周 + 一条缝 + 内圈反向一周，合成一个带洞的多边形（奇偶规则下洞是空的）
function ring(cx, cy, r0, r1, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; out.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
  for (let i = n; i >= 0; i--) { const a = i / n * Math.PI * 2; out.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  return out;
}

// 转盘上的四个剪影：羊（矮）、拿铁环的孩子（环中间漏光）、冷杉（高）、空位（鹿原来站的地方）
export const FIG = [
  { name: '羊', color: '#efe2c4', parts: [[[141, 600], [141, 588], [137, 582], [139, 574], [145, 568], [153, 565], [161, 566], [167, 569], [169, 564], [174, 563], [177, 567], [175, 574], [170, 578], [170, 600], [165, 600], [165, 590], [146, 590], [146, 600]]] },
  { name: '孩子', color: '#d9583c', parts: [[[151, 600], [151, 575], [149, 575], [149, 560], [151, 553], [150, 548], [152, 544], [156, 544], [158, 548], [157, 553], [159, 560], [159, 575], [157, 575], [157, 600]], ring(171, 548, 14, 18)] },
  { name: '冷杉', color: '#3f8a5a', parts: [[[138, 600], [150, 566], [143, 566], [152, 532], [147, 532], [155, 470], [163, 532], [158, 532], [167, 566], [160, 566], [172, 600]]] },
  { name: '空', color: '#000', parts: [] },
];

export const S2 = globalThis.__S2 || { TT: 475, B0: 170, B1: 260, BT: 565, BX: 322, BY: 462, BR: 20 };
const ball = (cx, cy, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * 6.2832) * r, cy + Math.sin(i / n * 6.2832) * r]);
export const STAR = { x: 205, y: 350, r: 20 };
function star(cx, cy, r0, r1) { const o = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r1 : r0; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export function stageDef(i) {
  // 第 1 段「小东西，大影子」：台上只有一只矮盒子和一根细杆，杆顶一颗小星星。灯放得再低，盒子的影子也遮不住整只鹿；
  // 把灯贴到星星正上方，星星的影子放大好几倍，盖满整段路（影子大小看离灯多远，不看东西多大）
  if (i === 0) return {
    start: 45, goal: 340, lamp: [220, 160], globe: [356, SHELF],
    props: [
      prop('box', '#d08a3a', [[[20, 620], [20, 556], [17, 556], [17, 549], [73, 549], [73, 556], [70, 556], [70, 620]]], [20, 70]),
      prop('wand', '#d9b24a', [rect(STAR.x - 1.5, STAR.y + 12, STAR.x + 1.5, 620), star(STAR.x, STAR.y, STAR.r, STAR.r * .45)], null),
    ],
  };
  // 第 2 段「两招接力」：灯在左边低处，罐子和桥的长影子把鹿送到桥下；桥后面那段路只有一根细杆上的小挂球——
  // 把灯贴到挂球上方，它的影子放大，从桥下一直接到终点。只用一招都过不去
  if (i === 1) return {
    start: 40, goal: 340, lamp: [200, 140], globe: [356, SHELF],
    props: [
      prop('crate', '#c9783a', [rect(20, 560, 60, 620)], [20, 60]),
      prop('tin', '#3b72a8', [[[64, 620], [64, S2.TT + 6], [68, S2.TT], [76, S2.TT], [80, S2.TT + 6], [80, 620]]], [64, 80]),
      prop('books', '#b8463a', [rect(S2.B0, S2.BT, S2.B0 + 12, 620)], [S2.B0, S2.B0 + 12]),          // 两摞书搭的桥：桥下站得下整只鹿
      prop('books', '#b8463a', [rect(S2.B1 - 12, S2.BT, S2.B1, 620)], [S2.B1 - 12, S2.B1]),
      prop('plank', '#d4a33c', [rect(S2.B0 - 2, S2.BT - 7, S2.B1 + 2, S2.BT)], null),
      prop('bauble', '#8a4f9a', [rect(S2.BX - 1.5, S2.BY + S2.BR, S2.BX + 1.5, 620), ball(S2.BX, S2.BY, S2.BR), rect(S2.BX - 3.5, S2.BY - S2.BR - 4, S2.BX + 3.5, S2.BY - S2.BR + 1)], null),
    ],
  };
  return {
    start: 40, goal: 345, lamp: [300, 150], globe: [360, SHELF], carousel: true,
    props: [
      prop('crate', '#c9783a', [rect(20, 560, 60, 620)], [20, 60]),
      prop('drawer', '#a8673a', [rect(64, 540, 124, 620)], [64, 124]),   // 小柜子：鹿等转盘转的时候整只躲得下
      prop('base', '#c99a3c', [[[125, 620], [125, 604], [129, 600], [181, 600], [185, 604], [185, 620]]], [125, 185]),
    ],
  };
}

/** 线段 p→q 与线段 a→b 是否相交（与灰盒相同的判定） */
function segHit(px, py, qx, qy, ax, ay, bx, by) {
  const d = (qx - px) * (by - ay) - (qy - py) * (bx - ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((ax - px) * (by - ay) - (ay - py) * (bx - ax)) / d;
  const u = ((ax - px) * (qy - py) - (ay - py) * (qx - px)) / d;
  return t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1;
}
function segPoly(px, py, qx, qy, poly) {
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (segHit(px, py, qx, qy, a[0], a[1], b[0], b[1])) return true; }
  return false;
}

export function createLogic2({ log, fx = {} }) {
  const call = (k, ...a) => fx[k] && fx[k](...a);
  const L = { x: 220, y: 160, tx: 220, ty: 160 };
  const S = { si: 0, def: stageDef(0), fig: 0, heat: 0, rot: 0, spin: 0, cut: 0, finale: 0, goalPulse: 0, done: false, stageDone: false, near: false };
  const deer = { x: 0, max: 0, logged: 0, fade: 1, flee: false, walk: 0, face: 1, look: 0, jump: 0, hop: null, hy: 0, why: '', moving: false };

  function setStage(i, keepLamp = false) {
    S.si = i; S.def = stageDef(i);
    if (!keepLamp) { L.x = L.tx = S.def.lamp[0]; L.y = L.ty = S.def.lamp[1]; }
    Object.assign(deer, { x: S.def.start, max: S.def.start, logged: S.def.start, fade: 1, hop: null, hy: 0, flee: false, why: '', jump: 0 });
    S.fig = 0; S.heat = 0; S.rot = 0; S.armed = true; S.cut = 0; S.finale = 0; S.stageDone = false; S.done = false; S.skip = false;
    log.state('第 ' + (i + 1) + ' 段开始');
  }

  // 转盘转动时剪影绕竖轴翻过去：影子也跟着变窄（判定和画面一致）
  const figScale = () => S.rot > .5 ? 1 - (1 - S.rot) * 2 : S.rot > 0 ? 1 - S.rot * 2 : 1;
  function figParts() {
    if (!S.def.carousel) return [];
    const s = Math.max(.05, Math.abs(figScale()));
    return FIG[S.fig].parts.map(p => p.map(([x, y]) => [MILL.x + (x - MILL.x) * s, y]));
  }
  /** 当前所有挡光的形状：[{ poly, color }]（画面上的幕布着色器也用它） */
  function occluders() {
    const o = [];
    S.def.props.forEach(p => p.parts.forEach(poly => o.push({ poly, color: p.color })));
    if (S.def.carousel) figParts().forEach(poly => o.push({ poly, color: FIG[S.fig].color }));
    return o;
  }

  // 整只鹿（从脚底到头，HEAD 高）都在影子里才算"在影子里"：判定和画面上看到的一致，不会出现鹿半身在光里还在走。
  // 道具的高矮和位置是照这个判定摆的（三段都模拟过：原来的解法都走得通，而且不用跳）
  const HEAD = 50;   // 头顶（耳朵）；角不算
  const shaded = (x, y, occ) => occ.some(o => segPoly(x, y, L.x, L.y, o.poly));
  function darkAt(x, occ) {
    let foot = false;
    for (const p of S.def.props) if (p.foot && x >= p.foot[0] && x <= p.foot[1]) { foot = true; break; }
    if (!foot && !shaded(x, SHELF - .5, occ)) return false;
    for (let h = 9; h <= HEAD; h += 9) if (!shaded(x, SHELF - Math.min(h, HEAD), occ)) return false;
    return shaded(x, SHELF - HEAD, occ);
  }
  let samples = [];
  function computeLight() {
    const occ = occluders(); samples = [];
    for (let x = 20; x <= 370; x += 2) samples.push(darkAt(x, occ));
  }
  const dark = x => S.skip || samples[Math.round((clamp(x, 20, 370) - 20) / 2)];

  // hold：过场中只让灯滑动、不推进规则（换景时幕是暗的，鹿不该在暗里被照散）
  function update(dt, { hold = false } = {}) {
    L.tx = clamp(L.tx, LX0, LX1); L.ty = clamp(L.ty, L_MINY, L_MAXY);
    // 灯是挂着的一盏真灯：碰到道具就停在它上面，不会塞进东西里（塞进去的话从哪儿看过去都被挡住，满台全黑）
    for (const o of occluders()) { let x0 = 1e9, x1 = -1e9, y0 = 1e9; for (const [x, y] of o.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
      if (L.tx > x0 - LAMP_R && L.tx < x1 + LAMP_R && L.ty > y0 - LAMP_R) L.ty = y0 - LAMP_R; }
    { const k = lampRate(L, 9); L.x = approach(L.x, L.tx, k, dt); L.y = approach(L.y, L.ty, k, dt); }
    S.goalPulse = Math.max(0, S.goalPulse - dt * .5);
    deer.look = Math.max(0, deer.look - dt);
    deer.moving = false;
    if (hold || S.stageDone || S.done) { computeLight(); return; }

    // 热：灯靠近风车，风车转；每攒够一下热，转盘转一格
    S.near = false;
    // 每靠近一次只转一格：转过之后要先把灯拿开，再靠近才会再转（不用掐着时间把灯拿走）
    if (S.def.carousel) {
      S.near = Math.hypot(L.x - MILL.x, L.y - MILL.y) < MILL.r;
      if (!S.near) S.armed = true;
      const heating = S.near && S.armed;
      S.heat = heating ? S.heat + dt : Math.max(0, S.heat - dt * .6);
      S.spin += dt * (heating ? 9 : S.rot > 0 ? 4 : 0);
      if (S.heat > 1.1) { S.heat = 0; S.rot = 1; S.armed = false; call('turnStart'); }
      if (S.rot > 0) {
        const r0 = S.rot; S.rot -= dt * 2.2;
        if (S.rot <= .5 && r0 > .5) { S.fig = (S.fig + 1) % 4; log.state('转盘转到' + FIG[S.fig].name); call('turn', S.fig); }
        if (S.rot < 0) S.rot = 0;
      }
    }
    computeLight();

    if (deer.fade < 1) { deer.fade = Math.min(1, deer.fade + dt * .8); return; }   // 散掉之后在起点重新聚起来
    if (deer.hop) {                                                                // 跳过一小段光：跳的时候不怕光
      deer.hop.u += dt / .3; const u = Math.min(1, deer.hop.u);
      deer.x = deer.hop.a + (deer.hop.b - deer.hop.a) * u; deer.hy = -Math.sin(u * Math.PI) * 10;
      if (deer.hop.u >= 1) { deer.hop = null; deer.hy = 0; }
      return;
    }
    if (!dark(deer.x)) {
      let best = null;
      for (let d = 2; d <= 46; d += 2) { if (dark(deer.x + d)) { best = deer.x + d; break; } if (dark(deer.x - d)) { best = deer.x - d; break; } }
      if (best !== null) {
        deer.face = Math.sign(best - deer.x); deer.x += Math.sign(best - deer.x) * Math.min(Math.abs(best - deer.x), 140 * dt); deer.walk += dt * 20; deer.moving = true;
        if (!deer.flee) { deer.flee = true; log.attempt('鹿被光逼退'); call('flee'); }
      } else { deer.fade = 0; deer.x = S.def.start; deer.flee = false; log.attempt('鹿被光照散，回到起点'); call('scatter'); }
      return;
    }
    deer.flee = false;
    const can = dark(deer.x + 4);
    if (!can && deer.x < S.def.goal) { for (let d = 4; d <= HOP + 4; d += 2) if (dark(deer.x + 4 + d)) { deer.hop = { a: deer.x, b: deer.x + 8 + d, u: 0 }; call('hop'); break; } }
    if (can && deer.x < S.def.goal) { deer.face = 1; deer.x += (S.skip ? 60 : 38) * dt; deer.walk += dt * 9; deer.moving = true; deer.why = ''; }
    else if (!can && !deer.hop) { deer.look = Math.max(deer.look, .3); if (deer.why !== 'light') { deer.why = 'light'; log.attempt('鹿停下：前面是光'); } }
    if (deer.x > deer.max) deer.max = deer.x;
    if (deer.max - deer.logged > 30) { deer.logged = deer.max; log.state('鹿走到 ' + Math.round(deer.max)); }
    if (deer.x >= S.def.goal) { log.state('第 ' + (S.si + 1) + ' 段完成'); S.stageDone = true; if (S.si === 2) S.done = true; call('stageDone', S.si); }
  }

  function tips() {   // 业主 2026-12-07 定稿：短、只说怎么做
    if (S.si === 0) return ['灯越贴近东西，影子越大', '把灯贴到杆顶星星的正上方'];   // 业主（2026-12-08）："鹿只能走在影子里"改由开场介绍说，提示里不再重复
    if (S.si === 1) return ['一个影子不够长，要接两个', '先把灯放到左下角，等鹿走到桥边', '再把灯贴到挂球正上方'];
    return ['灯的热气能让风车转', '转到最高的冷杉时停下', '把灯拉到最左、最低'];
  }
  // 跳过这一段（提示都看完还过不去）：鹿不再怕光，自己走到终点，照常接下一段
  const skip = { can: () => !S.stageDone && !S.done && !S.skip, go() { S.skip = true; deer.fade = 1; deer.hop = null; deer.hy = 0; log.state('跳过这一段'); } };

  setStage(0);
  return { L, S, deer, update, tips, setStage, occluders, dark: x => dark(x), figScale, skip };
}
