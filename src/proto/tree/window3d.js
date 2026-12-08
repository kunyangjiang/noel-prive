// 窗：一件立体的、精细的工艺品（替换平面的画框）。
// 轮廓、比例、配色沿用正式版开场那扇窗（半圆拱窗、青色珐琅拱肩、两侧缀星的珐琅立柱、下方 NOËL 铭牌），
// 材质和大树同一个家族：锤打过的旧铜、层层的线脚、立体的铜枝卷须、会微微发光的小星。
// 局部坐标：窗洞底边中点为原点，y 向上，+z 朝屋里（镜头在屋里看窗）。单位：米。
import * as THREE from 'three';
import { mergeStatic } from './merge.js';

const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** 沿一条平面路径扫一条线脚截面。path: [[x,y]...]；profile: [[n, z]...]，n 沿路径左手法线方向。 */
function sweep(path, profile, closed = false) {
  const P = path.map(([x, y]) => V2(x, y)), n = P.length, m = profile.length;
  const pos = [], idx = [];
  for (let i = 0; i < n; i++) {
    const a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = b.clone().sub(a).normalize(), N = V2(-t.y, t.x);
    // 拐角处把法线拉长，线脚在转角保持等宽（斜接）
    let k = 1;
    if (i > 0 && i < n - 1 || closed) { const t0 = P[i].clone().sub(a).normalize(), t1 = b.clone().sub(P[i]).normalize(); const c = Math.max(.35, Math.cos(Math.acos(Math.max(-1, Math.min(1, t0.dot(t1)))) / 2)); k = 1 / c; }
    for (const [pn, pz] of profile) pos.push(P[i].x + N.x * pn * k, P[i].y + N.y * pn * k, pz);
  }
  const rows = closed ? n : n - 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = ((i + 1) % n) * m + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** 把 SVG 路径（M L l Q q Z）展开成折线，曲线按 8 段取点 */
function parsePath(d) {
  const tok = d.match(/[MLlQqZz]|-?[\d.]+/g), polys = []; let cur = null, x = 0, y = 0, i = 0, cmd = '';
  const num = () => +tok[i++];
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { x = num(); y = num(); cur = [[x, y]]; polys.push(cur); cmd = 'L'; }
    else if (cmd === 'L') { x = num(); y = num(); cur.push([x, y]); }
    else if (cmd === 'l') { x += num(); y += num(); cur.push([x, y]); }
    else if (cmd === 'Q' || cmd === 'q') { const rel = cmd === 'q'; let qx = num(), qy = num(), ex = num(), ey = num(); if (rel) { qx += x; qy += y; ex += x; ey += y; }
      for (let t = 1; t <= 8; t++) { const u = t / 8; cur.push([(1 - u) * (1 - u) * x + 2 * u * (1 - u) * qx + u * u * ex, (1 - u) * (1 - u) * y + 2 * u * (1 - u) * qy + u * u * ey]); } x = ex; y = ey; }
    else if (cmd === 'Z' || cmd === 'z') { cur.push([...cur[0]]); cmd = ''; }
    else i++;
  }
  return polys;
}

function noiseCanvas(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export function buildWindowFrame({ envMap = null, quality = 2, plaqueStrokes = [], open = { w: 6.4, h: 14.12 } } = {}) {
  const S = n => Math.max(4, Math.round(n * (quality >= 2 ? 1 : .6)));
  const group = new THREE.Group();
  const OW = open.w / 2, A = open.h - OW;                         // 窗洞半宽；拱心高度
  const FIELD = 1.65, XO = OW + FIELD, YT = open.h + 1.75, YB = -2.75;   // 画框外缘

  /* ---------- 材质 ---------- */
  const punch = noiseCanvas(128, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); const r = rng(13); for (let i = 0; i < 700; i++) { g.fillStyle = 'rgba(150,150,150,' + (.3 + r() * .4) + ')'; g.beginPath(); g.arc(r() * s, r() * s, .8 + r() * 1.4, 0, 7); g.fill(); } });   // 不规则的錾点：规则网格一动就出摩尔纹
  punch.repeat.set(5, 13); punch.colorSpace = THREE.SRGBColorSpace;
  const guilloche = noiseCanvas(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(120,150,150,.45)'; g.lineWidth = 2; for (let k = 0; k < 30; k++) { g.beginPath(); for (let x = 0; x <= s; x += 4) { const y = k * 9 + Math.sin(x / s * Math.PI * 6 + k * .7) * 5; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } });
  guilloche.repeat.set(2, 2); guilloche.colorSpace = THREE.SRGBColorSpace;
  // 铜：不再用"锤纹"凹凸贴图——那种细凹凸在小珠、小星上会变成一粒粒乱跳的高光（镜头一动就抖）。
  // 大面的线脚用缎面铜；很小的零件（珠串、叶、小星）用更"哑"的铜，高光是一片柔光而不是一个针尖。
  const brass = new THREE.MeshStandardMaterial({ color: 0xd2a856, metalness: 1, roughness: .38, envMap, envMapIntensity: 1.2, emissive: 0x2a1404 });
  const brassSmall = new THREE.MeshStandardMaterial({ color: 0xc89a50, metalness: .85, roughness: .58, envMap, envMapIntensity: .9, emissive: 0x2a1404 });
  // 暗金底板：錾点不再做成凹凸（凹凸贴图在远处会"爬"，镜头一动整块板都闪），只做成很淡的颜色纹理（有多级渐远纹理，不会闪）
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x8a6428, map: punch, metalness: .9, roughness: .52, envMap, envMapIntensity: .8, emissive: 0x140802 });
  const enamel = new THREE.MeshPhysicalMaterial({ color: 0x0f3a39, metalness: .15, roughness: .3, clearcoat: 1, clearcoatRoughness: .12, envMap, envMapIntensity: 1.0, map: guilloche, emissive: 0x021010 });
  const gem = new THREE.MeshStandardMaterial({ color: 0xffd890, metalness: .5, roughness: .15, envMap, emissive: 0xffb050, emissiveIntensity: .5 });
  const ink = new THREE.MeshPhysicalMaterial({ color: 0x0c0a08, metalness: .2, roughness: .35, clearcoat: 1, clearcoatRoughness: .1, envMap });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };

  /* ---------- 底板：打点的暗金，窗洞挖空 ---------- */
  const archPts = (r, n = 48) => { const pts = [[-r, 0]]; for (let i = 0; i <= n; i++) { const a = Math.PI - i / n * Math.PI; pts.push([Math.cos(a) * r, A + Math.sin(a) * r]); } pts.push([r, 0]); return pts; };
  {
    const sh = new THREE.Shape([V2(-XO, YB), V2(XO, YB), V2(XO, YT), V2(-XO, YT)]);
    const hole = new THREE.Path(); archPts(OW).forEach(([x, y], i) => i ? hole.lineTo(x, y) : hole.moveTo(x, y)); hole.closePath(); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: false, curveSegments: 48 });
    // 让打点的纹理按米铺
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (2 * XO), uv.getY(i) / (YT - YB));
    add(g, brassDark, 0, 0, -.14);
  }
  /* ---------- 窗洞一周的拱形线脚：珠、凹槽、平带、反曲、外缘 ---------- */
  const archProfile = [[-.04, -.1], [-.04, .1], [0, .17], [.05, .2], [.1, .18], [.13, .24], [.17, .3], [.23, .32], [.29, .27], [.32, .2], [.36, .23], [.42, .27], [.48, .24], [.52, .15], [.55, .1], [.57, 0]];
  add(sweep(archPts(OW, S(96)), archProfile), brass);
  // 内沿一圈细的珠串
  { const pts = archPts(OW + .02, 140); const geo = new THREE.SphereGeometry(.035, 8, 6);
    const n = pts.length, inst = new THREE.InstancedMesh(geo, brassSmall, n), M = new THREE.Matrix4();
    pts.forEach(([x, y], i) => { M.makeTranslation(x, y, .19); inst.setMatrixAt(i, M); }); group.add(inst); }

  /* ---------- 外框：一圈稍窄的线脚 ---------- */
  const rect = [[-XO, YB], [XO, YB], [XO, YT], [-XO, YT]];
  add(sweep(rect, [[-.02, -.14], [-.02, .22], [.04, .3], [.1, .32], [.14, .27], [.18, .29], [.24, .24], [.28, .14], [.31, .1], [.34, .02]], true), brass);
  // 四角的小玫瑰：珐琅底 + 铜星
  const star = (R, r, pts = 4, depth = .05, bevel = .02) => { const sh = new THREE.Shape(); for (let k = 0; k < pts * 2; k++) { const a = k / (pts * 2) * Math.PI * 2 + Math.PI / 2, rr = k % 2 ? r : R; k ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }); };
  for (const [x, y] of [[-XO + .5, YB + .5], [XO - .5, YB + .5], [-XO + .5, YT - .5], [XO - .5, YT - .5]]) {
    add(new THREE.CylinderGeometry(.22, .24, .1, S(28)), enamel, x, y, .05).rotation.x = Math.PI / 2;
    add(star(.2, .05, 4, .04, .015), brass, x, y, .1);
    add(new THREE.SphereGeometry(.035, 10, 8), gem, x, y, .17);
  }

  /* ---------- 立柱：珐琅，缀着铜钉与小星（星是会发光的） ---------- */
  const PX = OW + .57 + (FIELD - .57 - .34) / 2, PW = .34, PH = A - .1;
  const twinkles = [];
  for (const sd of [-1, 1]) {
    const x = sd * PX;
    add(new THREE.BoxGeometry(PW, PH, .1), enamel, x, PH / 2 + .05, .05);
    add(sweep([[x - PW / 2 - .02, .05], [x + PW / 2 + .02, .05], [x + PW / 2 + .02, PH + .05], [x - PW / 2 - .02, PH + .05]], [[0, 0], [0, .14], [.03, .17], [.06, .14], [.06, .1]], true), brass);
    // 柱头与柱础
    add(new THREE.BoxGeometry(PW + .16, .14, .2), brass, x, PH + .12, .1); add(new THREE.BoxGeometry(PW + .1, .08, .16), brass, x, PH + .23, .08);
    add(new THREE.BoxGeometry(PW + .16, .14, .2), brass, x, .02, .1);
    let y = .4, k = 0;
    while (y < PH - .2) {
      if (k % 3 === 0) { const st = add(star(.1, .025, 4, .03, .01), brassSmall, x, y, .1); const g2 = add(new THREE.SphereGeometry(.028, 10, 8), gem, x, y, .16); twinkles.push(g2); }
      else add(new THREE.SphereGeometry(.035, 10, 8), brassSmall, x, y, .12);
      y += k % 3 === 0 ? .33 : .23; k++;
    }
  }

  /* ---------- 拱肩：珐琅面 + 立体的铜枝卷须 + 星 ---------- */
  const leafGeo = new THREE.SphereGeometry(1, 10, 6);
  const tube = (pts, r) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), S(28), r, S(6), false), brassSmall);
  const RIN = OW + .57;
  for (const sd of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(sd * (XO - .34), A); sh.lineTo(sd * (XO - .34), YT - .34); sh.lineTo(0, YT - .34); sh.lineTo(0, A + RIN);
    for (let i = 0; i <= 32; i++) { const a = Math.PI / 2 + sd * (i / 32) * Math.PI / 2; sh.lineTo(Math.cos(a) * RIN, A + Math.sin(a) * RIN); }
    sh.closePath();
    const pg = new THREE.ShapeGeometry(sh, 32); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * .5);
    add(pg, enamel, 0, 0, .02);
    // 卷须：从拱上长出来，向外卷；每根上有几片叶和一颗小珠
    const r = rng(sd > 0 ? 3 : 5);
    // 主藤：贴着拱外缘走的一根铜藤，卷须都从它上面长出来
    { const vp = []; for (let i = 0; i <= 24; i++) { const a = Math.PI / 2 + sd * (.04 + i / 24 * 1.5); const rr = RIN + .08 + .05 * Math.sin(i * 1.3); vp.push(V3(Math.cos(a) * rr, A + Math.sin(a) * rr, .08 + .02 * Math.sin(i * 2.1))); } group.add(tube(vp, .03)); }
    for (let k = 0; k < 11; k++) {
      const a0 = Math.PI / 2 + sd * (.08 + k * .135), b = V3(Math.cos(a0) * (RIN + .02), A + Math.sin(a0) * (RIN + .02), .06);
      const out = V3(Math.cos(a0), Math.sin(a0), 0), side = V3(-out.y, out.x, 0).multiplyScalar(sd);
      const L = .4 + r() * .45 + (k > 3 && k < 8 ? .35 : 0);
      const tip = b.clone().addScaledVector(out, L).addScaledVector(side, L * .35);
      const cr = .09 + r() * .05, c = tip.clone().addScaledVector(side, -cr);
      const pts = [b, b.clone().addScaledVector(out, L * .4).addScaledVector(side, L * .05).setZ(.12), tip.clone().setZ(.13)];
      for (let i = 1; i <= 7; i++) { const ang = Math.atan2(tip.y - c.y, tip.x - c.x) - sd * i / 7 * Math.PI * 1.5, rr = cr * (1 - i / 10); pts.push(V3(c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr, .13)); }
      group.add(tube(pts, .022 - k * .001));
      for (let j = 0; j < 3; j++) {
        const u = .25 + j * .22, p = b.clone().lerp(tip, u).addScaledVector(side, (j ? -1 : 1) * .07);
        const leaf = add(leafGeo, brassSmall, p.x, p.y, .12); leaf.scale.set(.09, .03, .02); leaf.rotation.z = Math.atan2(out.y, out.x) + (j ? -.7 : .7);
      }
      if (k % 3 === 0) { const g2 = add(new THREE.SphereGeometry(.03, 10, 8), gem, tip.x, tip.y, .16); twinkles.push(g2); }
    }
    // 拱肩角上的三颗星
    for (const [x, y, R] of [[sd * (XO - .85), YT - .85, .3], [sd * (XO - 1.9), YT - .6, .18], [sd * (XO - .6), YT - 1.9, .14]]) {
      add(star(R, R * .22, 4, .04, .015), brass, x, y, .06);
      const g2 = add(new THREE.SphereGeometry(R * .2, 10, 8), gem, x, y, .12); twinkles.push(g2);
    }
  }

  /* ---------- 拱顶：一颗八芒铜星，中间一颗宝石 ---------- */
  { const ks = add(star(.62, .26, 8, .08, .03), brass, 0, open.h + .5, .1); ks.rotation.z = Math.PI / 8;
    add(star(.36, .16, 8, .06, .02), brass, 0, open.h + .5, .2);
    const g2 = add(new THREE.SphereGeometry(.12, 16, 12), gem, 0, open.h + .5, .3); twinkles.push(g2); }

  /* ---------- 铭牌：墨色珐琅上凸起的 NOËL ---------- */
  {
    // 铭牌放大：几乎占满窗下的整块面板；双层铜边，两端各一颗铜星
    const PWd = 4.8, PHt = 1.5, py = YB + .34 + .25 + PHt / 2;
    add(new THREE.BoxGeometry(PWd, PHt, .1), ink, 0, py, .05);
    add(sweep([[-PWd / 2, py - PHt / 2], [PWd / 2, py - PHt / 2], [PWd / 2, py + PHt / 2], [-PWd / 2, py + PHt / 2]], [[-.02, 0], [-.02, .16], [.04, .22], [.09, .19], [.12, .24], [.16, .18], [.17, .1]], true), brass);
    { const i = .2; add(sweep([[-PWd / 2 + i, py - PHt / 2 + i], [PWd / 2 - i, py - PHt / 2 + i], [PWd / 2 - i, py + PHt / 2 - i], [-PWd / 2 + i, py + PHt / 2 - i]], [[0, .1], [0, .13], [.025, .15], [.05, .13], [.05, .1]], true), brass); }
    for (const sd of [-1, 1]) { add(star(.2, .05, 4, .05, .02), brass, sd * (PWd / 2 - .55), py, .1); add(new THREE.SphereGeometry(.04, 10, 8), gem, sd * (PWd / 2 - .55), py, .18); }
    // 字：正式版铭牌的笔画（设计稿坐标，字心约在 199,789.5），放大、加粗，刻凿一样的棱脊，竖笔两端加衬线
    const k = .021, BOLD = 1.25, cx = 199, cy = 785, toW = (x, y) => [(x - cx) * k, py - (y - cy) * k];
    const letterMat = new THREE.MeshStandardMaterial({ color: 0xe8c47c, metalness: 1, roughness: .32, envMap, envMapIntensity: 1.45, emissive: 0x4a2806, side: THREE.DoubleSide });
    const Z0 = .1, ZE = .15, ZR = .2;     // 字的底、棱边、棱脊的高度
    for (const [d, w] of plaqueStrokes) {
      const hw = w * BOLD * k / 2;
      for (const poly of parsePath(d)) {
        const P = poly.map(([x, y]) => toW(x, y));
        add(sweep(P, [[-hw, Z0], [-hw, ZE], [-hw * .15, ZR], [hw * .15, ZR], [hw, ZE], [hw, Z0]], false), letterMat);
        // 两端：长直笔画加衬线（与笔画垂直的短横），其余加一个平的封口
        for (const [e, nb] of [[0, 1], [P.length - 1, P.length - 2]]) {
          const [ex, ey] = P[e], [nx, ny] = P[nb], L = Math.hypot(ex - nx, ey - ny), tx = (ex - nx) / L, ty = (ey - ny) / L;
          const serif = w > 2 && L > 6 * k;
          const len = serif ? hw * 3.2 : hw * 2, thick = serif ? hw * .45 : hw * .3;
          const m = add(new THREE.BoxGeometry(thick, len, ZE - Z0 + .03), letterMat, ex - tx * thick / 2, ey - ty * thick / 2, (Z0 + ZE) / 2 + .015);
          m.rotation.z = Math.atan2(ty, tx);
        }
      }
    }
    for (const x of [213.5, 221.5]) { const [wx, wy] = toW(x + 1.7, 766); add(new THREE.BoxGeometry(3.4 * k, 3.4 * k, .1), letterMat, wx, wy, .15).rotation.z = Math.PI / 4; }
  }

  /* ---------- 背面（从湖上看）：深色木头 ---------- */
  { const sh = new THREE.Shape([V2(-XO, YB), V2(XO, YB), V2(XO, YT), V2(-XO, YT)]); const hole = new THREE.Path(); archPts(OW).forEach(([x, y], i) => i ? hole.lineTo(x, y) : hole.moveTo(x, y)); hole.closePath(); sh.holes.push(hole);
    const m = add(new THREE.ShapeGeometry(sh, 48), new THREE.MeshStandardMaterial({ color: 0x241810, roughness: .85, side: THREE.BackSide }), 0, 0, -.15); }

  // 小星慢慢地、各自地闪
  const seeds = twinkles.map((_, i) => i * 1.7);
  // 会闪的小宝石：九十来颗，合成一个实例化网格，每帧只改各自的缩放（原来每颗一次绘制调用）
  const twP = twinkles.map(m => ({ p: m.position.clone(), r: m.geometry.parameters.radius })); twinkles.forEach(m => group.remove(m));
  const tw = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), gem, twP.length); tw.frustumCulled = false; group.add(tw);
  const TM = new THREE.Matrix4(), TQ = new THREE.Quaternion(), TS = new THREE.Vector3();
  function update(t, k = 1) { twP.forEach((o, i) => { TM.compose(o.p, TQ, TS.setScalar(o.r * (.85 + .25 * (.5 + .5 * Math.sin(t * (.6 + (i % 5) * .13) + seeds[i]))))); tw.setMatrixAt(i, TM); }); tw.instanceMatrix.needsUpdate = true; gem.emissiveIntensity = .4 + .3 * k; }
  update(0);
  mergeStatic(group, c => c === tw);   // 画框的几百个铜零件按材质合并
  return { group, update, outer: { x: XO, top: YT, bottom: YB } };
}
