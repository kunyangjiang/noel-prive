// 冰上的小鹿：立体的、手工做的（替换原来的平面剪影）。
// 质感和树同一个家族：深色的旧铜，轮廓被树的暖光擦亮；是一件做得很好的工艺品，不是写实动物。
// 局部坐标：+x 朝前（鹿头），y 向上，脚底在 y = 0。肩高约 1.05 米，细腿、长颈、小头、大耳朵。
// 动作：lift（抬头）、bow（低头、前腿跪下）、walk（步相，1 = 一个循环）、walkAmt（走路强度）。
import * as THREE from 'three';
import { mergeStatic } from './merge.js';

export function buildDeer({ envMap = null, quality = 2 } = {}) {
  const seg = quality >= 2 ? 1 : .6;
  const rimU = { uRim: { value: new THREE.Color(1.0, .62, .3) }, uRimK: { value: 1.0 } };
  // 旧铜：边缘一圈暖光（像被树照亮的轮廓），正面是暗的
  const craft = (color, metal, rough, rim) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, envMap, envMapIntensity: .6 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, rimU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
          totalEmissiveRadiance += uRim * fres * ${rim.toFixed(2)} * uRimK;`);
    };
    return m;
  };
  const bronze = craft(0x4a3220, .6, .38, .55);
  const dark = craft(0x17110c, .3, .6, .2);
  const pale = craft(0x9a805e, .25, .6, .4);
  const antlerMat = craft(0xc49a5e, .9, .26, .9);
  const S = n => Math.max(6, Math.round(n * seg));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group();
  const ell = (rx, ry, rz, mat = bronze) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, S(24), S(16)), mat); m.scale.set(rx, ry, rz); return m; };
  // 两点之间一根渐细的圆柱，两头各有一个圆关节，连接处不露缝
  const limb = (a, b, r0, r1, mat = bronze) => {
    const g = new THREE.Group(), d = b.clone().sub(a), L = d.length();
    const cg = new THREE.CylinderGeometry(r1, r0, L, S(12), 1); cg.translate(0, L / 2, 0);
    const c = new THREE.Mesh(cg, mat); c.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); g.add(c);
    const j = new THREE.Mesh(new THREE.SphereGeometry(r0, S(12), S(8)), mat); g.add(j);
    g.position.copy(a); return g;
  };

  // 放样：沿 x-y 平面里的一条曲线，一圈一圈的椭圆连成一整块光滑的形体（不再是几个球拼起来）。
  // ra：曲线平面内、垂直于走向的半径；rb：侧向（z）的半径；两个数组和控制点一一对应，中间平滑插值。
  // cap：两头 1 = 收成圆头，0 = 平底（蹄底）。under：下半圈的半径比例；pinch：上窄下宽（背脊窄、肚子宽）
  const crv = (arr, t) => { const f = t * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), u = f - i;
    const p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(arr.length - 1, i + 2)];
    return .5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u); };
  const loft = (pts, ra, rb, mat = bronze, { n = 24, m = 14, cap0 = 1, cap1 = 1, z = 0, under = 1, pinch = 0 } = {}) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal');
    const N = S(n), M = S(m), K = 4, rings = [];
    for (let k = 0; k <= N; k++) { const t = k / N; rings.push({ P: curve.getPoint(t), T: curve.getTangent(t).normalize(), a: crv(ra, t), b: crv(rb, t), s: 1 }); }
    const dome = (r, sign, list) => { for (let k = 1; k < K; k++) { const ph = k / K * Math.PI / 2, e = Math.min(r.a, r.b);
      list.push({ P: r.P.clone().addScaledVector(r.T, sign * e * Math.sin(ph)), T: r.T, a: r.a * Math.cos(ph), b: r.b * Math.cos(ph) }); } };
    const head0 = [], tail1 = [];
    if (cap0) { dome(rings[0], -1, head0); head0.reverse(); }
    if (cap1) dome(rings[N], 1, tail1);
    const all = [...head0, ...rings, ...tail1], pos = [], idx = [];
    for (const r of all) { const nx = -r.T.y, ny = r.T.x;
      for (let j = 0; j < M; j++) { const th = j / M * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), a = r.a * (c < 0 ? under : 1);
        pos.push(r.P.x + nx * a * c, r.P.y + ny * a * c, z + r.b * sn * (1 - pinch * c)); } }
    for (let k = 0; k < all.length - 1; k++) for (let j = 0; j < M; j++) { const a = k * M + j, b = k * M + (j + 1) % M, c = a + M, d = b + M; idx.push(a, b, c, b, d, c); }
    // 两头：圆头收到一个尖上，平底收到中心
    const endCap = (r, ring, out, flip) => { const ci = pos.length / 3; const e = Math.min(r.a, r.b) * (out ? 1 : 0);
      pos.push(r.P.x + r.T.x * e * flip, r.P.y + r.T.y * e * flip, z);
      for (let j = 0; j < M; j++) { const a = ring * M + j, b = ring * M + (j + 1) % M; if (flip > 0) idx.push(a, b, ci); else idx.push(a, ci, b); } };
    endCap(all[0], 0, cap0, -1); endCap(all[all.length - 1], all.length - 1, cap1, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  };

  const body = new THREE.Group(); root.add(body);
  // 业主（2026-12-09）：胸口奇怪——前腿往前迈时，腿的上端从胸前顶出来一个包。胸前原来收得太快又圆回来，成了一个鼓包；现在躯干在胸前停在一整圈上再圆过去，胸前是一条外凸的弧；胸也更深，前腿上端收细，从胸底下出来
  // 躯干：一整块——鬐甲最高，背微微下凹，臀部圆；胸深、肘后最低，往后肚子收上去（不再是胸、腰、臀三个球）
  const torso = loft([[-.47, 1.115], [-.34, 1.1], [-.18, 1.085], [0, 1.065], [.18, 1.055], [.34, 1.07], [.43, 1.06]],
    [.095, .15, .152, .168, .205, .232, .205], [.115, .15, .13, .14, .15, .138, .125], bronze, { n: 30, m: 22, pinch: .14, under: .96 });
  body.add(torso);
  // 尾巴：短、扁，往后下垂（浅色），挂在尾根的转轴上
  const tail = new THREE.Group(); tail.position.set(-.5, 1.19, 0); body.add(tail);
  tail.add(loft([[0, 0], [-.07, -.05], [-.12, -.09]], [.03, .035, .025], [.022, .03, .02], pale, { n: 6, m: 10 }));

  // 腿：前腿直，后腿有后翻的飞节；每条腿两节，可以弯
  // 上一节是一整块有肌肉的形体：前腿上粗下细；后腿是大大的后腿肉，收到飞节。下一节是细的管骨、球节的小鼓包、往前斜的系部，最后是分成两瓣的蹄子
  const legs = [];
  const mkLeg = (x, z, front) => {
    const hip = new THREE.Group(); hip.position.set(x, 1.0, z); body.add(hip);
    const kneeP = front ? V(.0, -.45, 0) : V(.05, -.4, 0);
    if (front) hip.add(loft([[0, .02], [0, -.14], [-.006, -.3], [0, -.45]], [.064, .054, .038, .03], [.045, .042, .03, .026], bronze, { n: 12, m: 12 }));
    else hip.add(loft([[-.03, .13], [-.005, -.07], [.03, -.25], [.05, -.4]], [.13, .105, .05, .032], [.075, .068, .034, .026], bronze, { n: 14, m: 12 }));
    const knee = new THREE.Group(); knee.position.copy(kneeP); hip.add(knee);
    const footP = front ? V(.01, -.53, 0) : V(-.08, -.58, 0);
    // 关节：腕（前）/ 飞节（后）的骨感鼓包；后腿飞节后面还有一点凸出的跟骨
    const j = ell(.032, .036, .028); knee.add(j);
    if (!front) { const hk = ell(.03, .022, .02); hk.position.set(-.028, .012, 0); knee.add(hk); }
    const P = front ? [[0, 0], [.0, -.22], [.003, -.42], [.014, -.47]] : [[0, 0], [-.035, -.26], [-.072, -.5], [-.068, -.54]];
    knee.add(loft(P, [.026, .02, .024, .019], [.022, .017, .021, .017], bronze, { n: 12, m: 10, cap1: 0 }));
    // 蹄：两瓣，往下张开一点，蹄底平贴冰面（蹄尖的位置和原来一样，反向求解不用改）
    const tip = footP.clone().add(V(.017, -.014, 0)), top = V(P[3][0], P[3][1], 0);
    for (const sd of [-1, 1]) knee.add(loft([[top.x - .004, top.y + .01], [tip.x - .012, tip.y + .012], [tip.x - .01, tip.y + .001]], [.018, .028, .03], [.011, .013, .013], dark, { n: 4, m: 8, cap0: 0, cap1: 0, z: sd * .009 }));
    // 反向求解用：大腿一节（胯→膝）、小腿一节（膝→蹄尖）
    legs.push({ hip, knee, front, side: Math.sign(z), hy0: hip.position.y, a: kneeP.clone(), b: tip, rest: hip.position.clone().add(kneeP).add(tip) });
  };
  mkLeg(.3, .085, true); mkLeg(.3, -.085, true); mkLeg(-.32, .09, false); mkLeg(-.32, -.09, false);

  // 颈：前后深、左右窄的一整段，根部粗、插进胸里，往上收细；喉下一小块浅色
  const neck = new THREE.Group(); neck.position.set(.34, 1.16, 0); body.add(neck);
  neck.add(loft([[-.06, -.12], [.03, .12], [.1, .34], [.155, .5]], [.135, .085, .068, .06], [.09, .058, .05, .048], bronze, { n: 14, m: 14, cap0: 0 }));
  const bib = ell(.03, .07, .042, pale); bib.position.set(.135, .3, 0); bib.rotation.z = -.35; neck.add(bib);
  const ears = [];
  const head = new THREE.Group(); head.position.set(.16, .52, 0); neck.add(head);
  // 头：从后脑到口鼻一整块，额头圆、口鼻细长往下收
  head.add(loft([[-.08, .015], [.02, .005], [.13, -.035], [.235, -.08]], [.07, .082, .052, .032], [.058, .072, .042, .03], bronze, { n: 14, m: 14 }));
  const nose = ell(.024, .022, .03, dark); nose.position.set(.245, -.085, 0); head.add(nose);
  for (const sd of [-1, 1]) {
    const eye = ell(.016, .016, .01, dark); eye.position.set(.06, .028, sd * .066); head.add(eye);
    // 耳朵单独挂在一个转轴上（不并进头里）：会抖一下、转一下
    const eg = new THREE.Group(); eg.position.set(-.04, .05, sd * .065); head.add(eg); ears.push({ g: eg, sd });
    const ear = ell(.035, .1, .018); ear.position.set(0, .03, sd * .035); ear.rotation.set(sd * -1.0, 0, .25); eg.add(ear);
  }
  // 鹿角：弯的铜枝 + 分叉 + 梢上的小珠（和树、浑天仪同一种弯钩语言）
  const tube = (pts, r) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), S(20), r, S(6), false), antlerMat);
  for (const sd of [-1, 1]) {
    head.add(tube([V(-.01, .07, sd * .04), V(-.07, .24, sd * .12), V(-.05, .44, sd * .21), V(.04, .6, sd * .26), V(.15, .68, sd * .25)], .014));
    head.add(tube([V(-.06, .2, sd * .1), V(.04, .27, sd * .14), V(.11, .35, sd * .14)], .01));
    head.add(tube([V(-.05, .42, sd * .2), V(-.14, .54, sd * .25), V(-.17, .66, sd * .27)], .009));
    head.add(tube([V(.03, .58, sd * .25), V(.06, .72, sd * .29), V(.04, .82, sd * .3)], .008));
    for (const p of [V(.15, .68, sd * .25), V(-.17, .66, sd * .27), V(.04, .82, sd * .3), V(.11, .35, sd * .14)]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), antlerMat); b.position.copy(p); head.add(b);
    }
  }

  const base = { neckZ: -.12, headZ: -.42 };
  // 卧下休息：rest 0→1 是"卧下"的过程，up 0→1 是"起身"的过程（真鹿的顺序：卧下先前膝、后后腿；起身先后腿、后前腿）
  // 头颈始终是立着的、安静的——是歇下来，不是跪拜
  const PIV = V(0, 1.0, 0), tmp = V(0, 0, 0), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function lieState(rest, up) {
    if (rest <= 0) return null;
    const fl = sm(.1, .48, rest) * (1 - sm(.36, .86, up)), fr = sm(.17, .55, rest) * (1 - sm(.32, .82, up));   // 两条前腿一先一后
    const h = sm(.42, .84, rest) * (1 - sm(0, .5, up));
    const s = sm(.66, 1, rest) * (1 - sm(0, .3, up));                                                    // 落定之后：身子微微侧靠，后腿往一边收
    return { fl, fr, f: (fl + fr) / 2, h, s };
  }
  // 走：鹿的慢步是"四拍"的——左后、左前、右后、右前依次抬起，每条腿约六成时间踩在冰上（蹄子贴地往后推），四成时间在空中
  // 前腿抬起时腕关节往后折、蹄尖垂着；后腿飞节先往上提再往前送；每落一只前蹄，头跟着轻轻点一下
  const DUTY = .6, ICE = .006, _m = new THREE.Matrix4(), _w = V(0, 0, 0);
  // 蹄尖贴地的高度 ICE = 站立时蹄尖的高度（godanim 里整只鹿抬高 .014，正好落在冰面 y = .02 上）
  // 每条腿：踩地时蹄尖钉在冰面上不动（身子往前走，蹄子相对身子往后退），抬起时沿一条弧线往前迈；
  // 胯和膝的角度由蹄尖的位置反推出来（两节腿的反向求解），所以蹄子总是正好落在冰面上，不陷、不飘、不打滑
  function footTarget(u, front, stride) {
    const D = stride * DUTY;
    if (u < DUTY) return [D * (.5 - u / DUTY), 0];
    const k = (u - DUTY) / (1 - DUTY), q = k * k * (3 - 2 * k);
    return [D * (-.5 + q), Math.sin(Math.PI * Math.pow(k, front ? .7 : .85)) * (front ? .13 : .1)];   // 前腿抬得早一点、高一点
  }
  const _pa = [0, 0], _pb = [0, 0];
  function plantAt(rootAt, ph, L, stride, out) {   // 第 ph 个步相落地时，这只蹄子在世界里的位置（x, z）
    const r = rootAt(ph + DUTY / 2), lx = L.rest.x + (L.front ? 0 : .03 * r.amt), c = Math.cos(r.ry), sn = Math.sin(r.ry);
    out[0] = r.x + c * lx + sn * L.rest.z; out[1] = r.z - sn * lx + c * L.rest.z; return out;
  }
  // 走路时的一条腿：膝盖角度按平滑的曲线直接给（不反推——腿接近伸直时反推出来的膝盖角度对蹄子位置太敏感，会抖），
  // 胯只负责把蹄子对准落点；腿长和"胯到落点的距离"之间的差，由胯在身子里上下滑一点吸收（像鹿的肩胛骨），身子本身不颠
  function driveLeg(L, tx, ty, w, stepAmt) {
    let k, kG;
    const kS = L.front ? -.1 : -.03, toe = (L.front ? -.45 : -.15) * stepAmt, flex = (L.front ? -1.0 : -.85) * stepAmt;   // 最后一步收住时不再折腿
    if (L.u < DUTY) kG = k = kS + toe * sm(.36, DUTY, L.u);                                  // 踩地：膝几乎伸直；快离地时腕/飞节先开始屈（蹄跟翘起）
    else { const kk = (L.u - DUTY) / (1 - DUTY), k2 = 1 - Math.pow(1 - kk, L.front ? 2.2 : 1.6);   // 前腿早折早伸开（落地前是伸直往前探的），后腿稍晚
      kG = kS + toe * (1 - sm(0, .45, kk)); k = kG + flex * Math.sin(Math.PI * k2) ** 2; }        // 抬腿：折起再伸开，落地时正好回到伸直
    k *= w; kG *= w;
    const a = L.a, b = L.b, c = Math.cos(k), sn = Math.sin(k); let qx = a.x + c * b.x - sn * b.y, qy = a.y + sn * b.x + c * b.y; const dQ = Math.hypot(qx, qy);
    _w.set(tx, ty, L.hip.position.z).applyMatrix4(_m);
    // 胯的高度：按"这条腿以踩地时的长度、伸到冰面上这个前后位置"来定——抬腿时也照这个平滑地走，抬多高只由膝盖折多少决定（胯不跟着抬腿上下窜）
    const cg = Math.cos(kG), sg = Math.sin(kG), gx = a.x + cg * b.x - sg * b.y, gy = a.y + sg * b.x + cg * b.y, dG = Math.hypot(gx, gy);
    const gy0 = L.u < DUTY ? _w.y : _w.set(tx, ICE, L.hip.position.z).applyMatrix4(_m).y;
    _w.set(tx, ty, L.hip.position.z).applyMatrix4(_m);
    const px = _w.x - L.hip.position.x, need = gy0 + Math.sqrt(Math.max(0, dG * dG - px * px)) - L.hy0;
    if (L.front) L.hip.position.y = L.hy0 + w * Math.min(.05, Math.max(-.08, need));
    else {
      // 后腿：大腿是屁股两侧明显的鼓包，胯若跟着每一步上下滑，后半身看着就"忙"——只滑三成，其余的长度差交给飞节
      // （后腿撑地时本来就屈着，飞节角度对蹄子位置不敏感，算出来是平顺的）
      L.hip.position.y = L.hy0 + w * .3 * Math.min(.05, Math.max(-.08, need));
      _w.set(tx, ICE, L.hip.position.z).applyMatrix4(_m);
      const k0 = kneeFor(L, Math.hypot(_w.x - L.hip.position.x, _w.y - L.hip.position.y));   // 刚好够到冰面上这一点的飞节角度
      k = k0 * w + (k - kS * w);
      const c2 = Math.cos(k), s2 = Math.sin(k); qx = a.x + c2 * b.x - s2 * b.y; qy = a.y + s2 * b.x + c2 * b.y;
      _w.set(tx, ty, L.hip.position.z).applyMatrix4(_m);
    }
    const py = _w.y - L.hip.position.y;
    L.knee.rotation.z = k; L.hip.rotation.z = Math.atan2(py, px) - Math.atan2(qy, qx);
    if (L.front && Math.hypot(px, py) < dQ - .004) solveLeg(L, tx, ty);   // 抬腿的后段腿已伸开、蹄子离冰很近时也一样，免得蹄尖擦进冰里   // 万一胯滑到头还嫌腿长（蹄子会戳进冰里）：这一下改用反推
  }
  function kneeFor(L, d) {   // 两节腿、胯到蹄尖距离为 d 时的膝（飞节）角度（只往一个方向弯）
    const a = L.a, b = L.b, La = Math.hypot(a.x, a.y), Lb = Math.hypot(b.x, b.y);
    d = Math.min(La + Lb - 1e-4, Math.max(Math.abs(La - Lb) + 1e-3, d));
    const g = Math.acos(Math.min(1, Math.max(-1, (La * La + Lb * Lb - d * d) / (2 * La * Lb))));
    return -(Math.PI - g) - Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  }
  function solveLeg(L, tx, ty) {
    _w.set(tx, ty, L.hip.position.z).applyMatrix4(_m);
    const px = _w.x - L.hip.position.x, py = _w.y - L.hip.position.y, a = L.a, b = L.b;
    const La = Math.hypot(a.x, a.y), Lb = Math.hypot(b.x, b.y);
    const d = Math.min(La + Lb - 1e-4, Math.max(Math.abs(La - Lb) + 1e-3, Math.hypot(px, py)));
    const g = Math.acos(Math.min(1, Math.max(-1, (La * La + Lb * Lb - d * d) / (2 * La * Lb))));
    const k = -(Math.PI - g) - Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);   // 关节只往一个方向弯（前腿腕往后折、后腿飞节往后顶）
    const c = Math.cos(k), sn = Math.sin(k), qx = a.x + c * b.x - sn * b.y, qy = a.y + sn * b.x + c * b.y;
    L.hip.rotation.z = Math.atan2(py, px) - Math.atan2(qy, qx); L.knee.rotation.z = k;
  }
  function pose({ lift = 0, bow = 0, walk = 0, walkAmt = 0, look = 0, rest = 0, up = 0, breath = 0, call = 0, sniff = 0, gaze = 0, ear = [0, 0], tilt = 0, stride = 1, rootAt = null, stepAmt = walkAmt } = {}) {
    for (const L of legs) L.hip.position.y = L.hy0;
    const ls = lieState(rest, up), f = ls ? ls.f : 0, h = ls ? ls.h : 0, s = ls ? ls.s : 0;
    const w = (rootAt ? sm(0, .25, walk) : walkAmt > 0 ? 1 : 0) * (1 - (ls ? Math.min(1, 4 * Math.max(ls.fl, ls.fr, ls.h, ls.s)) : 0));   // 起步：头四分之一拍里从站姿渐渐接上（第一步自然抬起）   // 刚站起来、卧的余量还没散尽时渐渐接上
    const dip = Math.sin(Math.PI * Math.min(1, f)) * (1 - h) + .6 * f * (1 - h);   // 前身落下时头颈往前送一点保持平衡，后身落下时又抬回来
    const nod = Math.cos(walk * Math.PI * 4) * walkAmt;   // 每落一只前蹄，头点一下
    neck.rotation.z = base.neckZ + .32 * lift - .95 * bow - .12 * dip + .06 * s + .2 * call - .05 * nod - 1.7 * sniff + .22 * gaze;   // 叫：脖子再往上挺，口鼻朝天；sniff：低头凑近冰面闻一闻；gaze：抬头望
    head.rotation.z = base.headZ + .5 * lift - .25 * bow + .12 * dip - .05 * s + .55 * call + .03 * nod + .15 * sniff + .38 * gaze;
    neck.rotation.y = look + .38 * s;   // 歇定以后，头轻轻转过来
    head.rotation.x = -.1 * s + tilt;   // tilt：歪一下头（好奇）
    for (const E of ears) { const e = ear[E.sd > 0 ? 1 : 0]; E.g.rotation.set(E.sd * .5 * e, -.6 * e, -.25 * e + .2 * gaze); }   // 抖耳：往外翻、往后转一下
    for (const L of legs) {
      L.u = ((walk + (L.side > 0 ? .25 : .75) - (L.front ? .25 : 0)) % 1 + 1) % 1;   // 四拍：同侧前腿比后腿晚四分之一拍
      L.hip.rotation.z = 0; L.knee.rotation.z = 0;
      // 行礼：一条前腿向前伸直，另一条前腿屈起收在身下，头低到冰面（不是跪拜，是鹿的屈膝礼）
      if (L.front && L.side > 0) L.hip.rotation.z += .38 * bow;
      if (L.front && L.side < 0) { L.hip.rotation.z += -.15 * bow; L.knee.rotation.z += -1.0 * bow; }
      if (!L.front) L.hip.rotation.z += -.08 * bow;
      L.hip.rotation.x = 0;
      if (ls) {
        if (L.front) { const fi = L.side > 0 ? ls.fr : ls.fl, k = L.side > 0 ? 1.08 : 1;   // 后落的那条腿收得松一点，略往前探：不对称才自然
          // 跪在前膝上（前臂竖、蹄尖向后贴地）→ 卧定（前臂往后收进胸下、管骨往前折，整条腿藏在胸口下面）
          L.hip.rotation.z += fi * (.83 + (-1.3 - .83) * h) * k; L.knee.rotation.z += fi * (-1.65 + (-3.43 + 1.65) * h); }
        else { L.hip.rotation.z += -th(f, h) * (1 - h) + 1.08 * h; L.knee.rotation.z += .25 * f * (1 - h) - 2.51 * h;   // 后腿往前收到肚子下，小腿贴地向后
          L.hip.rotation.x = L.side * .22 * s; }
      }
    }
    const oldWalk = !rootAt;   // 旧的走法（没有落点信息时）：身子略压低、按节拍起伏
    body.position.y = -.07 * bow + (oldWalk ? -.065 * walkAmt + .01 * walkAmt * Math.cos(walk * Math.PI * 4) : 0);
    body.rotation.set(.018 * Math.sin(walk * Math.PI * 2) * walkAmt, 0, -.1 * bow + (oldWalk ? .012 * Math.sin(walk * Math.PI * 4) * walkAmt - .05 * sniff : 0)); body.position.x = 0;
    if (ls && f + h + s > 1e-4) {   // 前、后两处胯的下沉量（完全站起来以后就不再接管身子，让走路的起伏生效） → 身子的俯仰和整体下沉（绕胯高处转，身子不会前后滑）
      const [dF, dH] = drops(f, h), a = th(f, h);
      body.rotation.set(.06 * s, 0, a - .1 * bow);
      tmp.copy(PIV).applyEuler(body.rotation);
      body.position.set(PIV.x - tmp.x, PIV.y - tmp.y + dF - .3 * Math.sin(a), 0);
      body.position.y += -.07 * bow * (1 - Math.max(f, h));
    }
    if (w > 0 || (rootAt && walk > 0)) {   // 走：按蹄尖的落点反推每条腿
      if (rootAt) {
        // ① 每只蹄子这一刻该在哪（身子坐标里）：踩地的钉在落点上，抬起的沿弧线从上一个落点迈到下一个落点
        const c = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y);
        for (const L of legs) {
          const ph0 = walk - L.u, A = plantAt(rootAt, ph0, L, stride, _pa);
          let wx = A[0], wz = A[1], y = 0;
          if (L.u >= DUTY) { const B = plantAt(rootAt, ph0 + 1, L, stride, _pb), k = (L.u - DUTY) / (1 - DUTY);
            // 前腿：离地后很快往前送，落地前再往前多探一点（约一成步长）再收回踏下——"伸出去够"的样子，步子显得舒展；后腿照常
            const tq = L.front ? 1 - Math.pow(1 - k, 1.8) : k, q = tq * tq * (3 - 2 * tq) + (L.front ? .1 * sm(.4, .8, k) * (1 - sm(.8, 1, k)) : 0);
            wx = A[0] + (B[0] - A[0]) * q; wz = A[1] + (B[1] - A[1]) * q; const k2 = 1 - Math.pow(1 - k, L.front ? 2.2 : 1.3); y = Math.sin(Math.PI * k2) ** 2 * (L.front ? .13 : .1) * stepAmt; }   // 抬腿高度：起落都平滑（离地、着地那一刻速度为零），前腿抬得早一点
          L.tx = L.rest.x + (c * (wx - root.position.x) - sn * (wz - root.position.z) - L.rest.x) * w; L.ty = ICE + y * w;   // 起步：从站姿的位置渐渐移到走路的轨迹上
        }
        // ② 身子保持平稳（不跟着每一步上下颠、前后点头），只略低一点、极轻地起伏
        body.position.y += w * (-.02 + .004 * Math.cos(walk * Math.PI * 4));
      }
      body.updateMatrix(); _m.copy(body.matrix).invert();
      for (const L of legs) { const h0 = L.hip.rotation.z, k0 = L.knee.rotation.z;
        if (rootAt) { driveLeg(L, L.tx, L.ty, w, stepAmt); continue; }   // 落点已在上面算好
        const [dx, dy] = footTarget(L.u, L.front, stride); solveLeg(L, L.rest.x + dx * walkAmt, ICE + dy * walkAmt);
        L.hip.rotation.z = h0 + (L.hip.rotation.z - h0) * w; L.knee.rotation.z = k0 + (L.knee.rotation.z - k0) * w; }
    }
    if (up > 0 && up < 1 && !(w > 0)) {   // 起身的过程里：哪只蹄尖低于冰面，就把那条腿按"蹄尖贴在冰面、前后位置不变"重新解一次（不穿进冰里）
      body.updateMatrix(); _m.copy(body.matrix).invert();
      for (const L of legs) {
        const h0 = L.hip.rotation.z, k0 = L.knee.rotation.z, c = Math.cos(k0), sn = Math.sin(k0);
        const qx = L.a.x + c * L.b.x - sn * L.b.y, qy = L.a.y + sn * L.b.x + c * L.b.y, ch = Math.cos(h0), sh = Math.sin(h0);
        _w.set(L.hip.position.x + ch * qx - sh * qy, L.hip.position.y + sh * qx + ch * qy, L.hip.position.z).applyMatrix4(body.matrix);
        if (_w.y < ICE) solveLeg(L, _w.x, ICE);
      }
    }
    body.scale.set(1, 1 + .012 * breath, 1 + .02 * breath);   // 卧着时极轻的呼吸
    tail.rotation.z = .55 + .35 * s * (1 - s) * 4 * Math.sin(Math.PI * s) + .12 * gaze;
    tail.rotation.x = .18 * Math.sin(walk * Math.PI * 2) * walkAmt;   // 走路时尾巴左右轻摆
  }
  const drops = (f, h) => [-.46 * f - .34 * f * h, -.12 * f * (1 - h) - .8 * h];   // 前胯、后胯各沉多少（卧定时肚子贴着冰面）
  const th = (f, h) => { const [a, b] = drops(f, h); return Math.asin(Math.max(-1, Math.min(1, (a - b) / .62))); };
  // 会单独动的关节各自保留，关节里的零件按材质合并：画面一样，绘制调用少很多
  for (const L of legs) { mergeStatic(L.knee); mergeStatic(L.hip, c => c === L.knee); }
  mergeStatic(head, c => ears.some(E => E.g === c)); mergeStatic(neck, c => c === head); mergeStatic(body, c => c === neck || c === tail || legs.some(L => L.hip === c));
  pose();
  return { root, pose, legs, setRim(k) { rimU.uRimK.value = k; } };
}
