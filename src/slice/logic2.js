// 第 2 关的规则（纯逻辑，设计坐标 390×844；从灰盒 l2.js 移植）
// 皮影戏台：灯在幕后，架子上的东西是彩色半透明的皮影，它们的影子投在幕上。
// 鹿是一个影子，只能走在影子里；被光照到就退回最近的影子，无处可退就散掉、回到起点。
// 灯越低、越偏，影子越长；灯挂在链子上，不能低于一条高度。第 3 段：灯的热让风车转，转盘换一个剪影。
// 多边形就是画面上皮影的轮廓：判定和画面用的是同一组形状。
import { clamp, approach } from './geom.js';

export const SHELF = 620, L_MAXY = 400, L_MINY = 70, HOP = 10, LX0 = 10, LX1 = 380;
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
  { name: '冷杉', color: '#3f8a5a', parts: [[[138, 600], [150, 566], [143, 566], [152, 532], [147, 532], [155, 480], [163, 532], [158, 532], [167, 566], [160, 566], [172, 600]]] },
  { name: '空', color: '#000', parts: [] },
];

export function stageDef(i) {
  if (i === 0) return {
    start: 45, goal: 340, lamp: [220, 160], globe: [356, SHELF],
    props: [
      prop('box', '#d08a3a', [[[20, 620], [20, 556], [17, 556], [17, 549], [73, 549], [73, 556], [70, 556], [70, 620]]], [20, 70]),
      prop('bottle', '#3d8f9a', [[[100, 620], [100, 528], [104, 520], [106, 512], [106, 463], [104, 463], [104, 456], [114, 456], [114, 463], [112, 463], [112, 512], [114, 520], [116, 528], [116, 620]]], [100, 116]),
    ],
  };
  if (i === 1) return {
    start: 40, goal: 310, lamp: [200, 140], globe: [322, 510],
    props: [
      prop('crate', '#c9783a', [rect(20, 560, 60, 620)], [20, 60]),
      prop('tin', '#3b72a8', [[[86, 620], [86, 516], [90, 510], [98, 510], [102, 516], [102, 620]]], [86, 102]),
      prop('books', '#b8463a', [rect(186, 605, 192, 620)], [186, 192]),
      prop('books', '#b8463a', [rect(258, 605, 264, 620)], [258, 264]),
      prop('plank', '#d4a33c', [rect(186, 600, 264, 605)], null),
      prop('jar', '#8a4f9a', [[[312, 620], [312, 524], [316, 516], [314, 516], [314, 510], [330, 510], [330, 516], [328, 516], [332, 524], [332, 620]]], [312, 332]),
    ],
  };
  return {
    start: 40, goal: 345, lamp: [300, 150], globe: [360, SHELF], carousel: true,
    props: [
      prop('crate', '#c9783a', [rect(20, 560, 60, 620)], [20, 60]),
      prop('drawer', '#a8673a', [rect(78, 590, 122, 620)], [78, 122]),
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
    S.fig = 0; S.heat = 0; S.rot = 0; S.armed = true; S.cut = 0; S.finale = 0; S.stageDone = false; S.done = false;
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

  function darkAt(x, occ) {
    for (const p of S.def.props) if (p.foot && x >= p.foot[0] && x <= p.foot[1]) return true;
    for (const o of occ) if (segPoly(x, SHELF - .5, L.x, L.y, o.poly)) return true;
    return false;
  }
  let samples = [];
  function computeLight() {
    const occ = occluders(); samples = [];
    for (let x = 20; x <= 370; x += 2) samples.push(darkAt(x, occ));
  }
  const dark = x => samples[Math.round((clamp(x, 20, 370) - 20) / 2)];

  // hold：过场中只让灯滑动、不推进规则（换景时幕是暗的，鹿不该在暗里被照散）
  function update(dt, { hold = false } = {}) {
    L.tx = clamp(L.tx, LX0, LX1); L.ty = clamp(L.ty, L_MINY, L_MAXY);
    L.x = approach(L.x, L.tx, 9, dt); L.y = approach(L.y, L.ty, 9, dt);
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
    if (can && deer.x < S.def.goal) { deer.face = 1; deer.x += 38 * dt; deer.walk += dt * 9; deer.moving = true; deer.why = ''; }
    else if (!can && !deer.hop) { deer.look = Math.max(deer.look, .3); if (deer.why !== 'light') { deer.why = 'light'; log.attempt('鹿停下：前面是光'); } }
    if (deer.x > deer.max) deer.max = deer.x;
    if (deer.max - deer.logged > 30) { deer.logged = deer.max; log.state('鹿走到 ' + Math.round(deer.max)); }
    if (deer.x >= S.def.goal) { log.state('第 ' + (S.si + 1) + ' 段完成'); S.stageDone = true; if (S.si === 2) S.done = true; call('stageDone', S.si); }
  }

  function tips() {
    if (S.si === 0) return ['鹿是影子，只能走在影子里。灯越低、越偏，影子越长。', '把灯拖到最左边、尽量放低，瓶子的影子就能一直铺到右边。'];
    if (S.si === 1) return ['一个灯位不够，要分两步。书搭的桥下面永远是暗的。', '先从左边低处照，让鹿走到桥下；等它躲好，再把灯移到右边低处，用罐子的影子接到终点。'];
    return ['灯的热会让转盘转动：把灯靠近风车停一会儿，它会转一格，换一个剪影。拿开再靠近，再转一格。', '羊太矮，举着铁环的孩子也不够高。转到最高的冷杉，再从左边低处照，长长的影子能铺到终点。'];
  }

  setStage(0);
  return { L, S, deer, update, tips, setStage, occluders, dark: x => dark(x), figScale };
}
