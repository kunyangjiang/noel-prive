// 冰上的小鹿：立体的、手工做的（替换原来的平面剪影）。
// 质感和树同一个家族：深色的旧铜，轮廓被树的暖光擦亮；是一件做得很好的工艺品，不是写实动物。
// 局部坐标：+x 朝前（鹿头），y 向上，脚底在 y = 0。肩高约 1.05 米，细腿、长颈、小头、大耳朵。
// 动作：lift（抬头）、bow（低头、前腿跪下）、walk（步相，1 = 一个循环）、walkAmt（走路强度）。
import * as THREE from 'three';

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

  const body = new THREE.Group(); root.add(body);
  // 躯干：前高后略低的长卵形，胸深、腹收
  const torso = ell(.44, .19, .15); torso.position.set(0, 1.08, 0); body.add(torso);
  const chest = ell(.2, .22, .155); chest.position.set(.26, 1.08, 0); body.add(chest);
  const belly = ell(.26, .1, .12); belly.position.set(-.02, .95, 0); body.add(belly);
  const rump = ell(.19, .2, .16); rump.position.set(-.3, 1.1, 0); body.add(rump);
  const bib = ell(.08, .13, .1, pale); bib.position.set(.4, 1.04, 0); body.add(bib);
  const tail = ell(.05, .1, .04, pale); tail.position.set(-.48, 1.2, 0); tail.rotation.z = .55; body.add(tail);

  // 腿：前腿直，后腿有后翻的飞节；每条腿两节，可以弯
  const legs = [];
  const mkLeg = (x, z, front) => {
    const hip = new THREE.Group(); hip.position.set(x, 1.0, z); body.add(hip);
    // 大腿/上臂：粗，带一点肌肉
    const thigh = ell(front ? .07 : .1, .2, front ? .06 : .075); thigh.position.set(front ? .0 : .02, -.12, 0); hip.add(thigh);
    const kneeP = front ? V(.0, -.45, 0) : V(.05, -.4, 0);
    hip.add(limb(V(front ? 0 : .02, -.15, 0), kneeP, .045, .03));
    const knee = new THREE.Group(); knee.position.copy(kneeP); hip.add(knee);
    const footP = front ? V(.01, -.53, 0) : V(-.08, -.58, 0);
    knee.add(limb(V(0, 0, 0), footP, .027, .02));
    const hoof = new THREE.Mesh(new THREE.ConeGeometry(.032, .07, S(8)), dark); hoof.position.copy(footP).add(V(.01, .02, 0)); hoof.rotation.z = Math.PI + .2; knee.add(hoof);
    legs.push({ hip, knee, front, side: Math.sign(z) });
  };
  mkLeg(.3, .085, true); mkLeg(.3, -.085, true); mkLeg(-.32, .09, false); mkLeg(-.32, -.09, false);

  // 颈与头
  const neck = new THREE.Group(); neck.position.set(.34, 1.16, 0); body.add(neck);
  neck.add(limb(V(0, 0, 0), V(.16, .5, 0), .1, .055));
  const throat = ell(.07, .2, .065); throat.position.set(.1, .2, 0); throat.rotation.z = -.32; neck.add(throat);
  const head = new THREE.Group(); head.position.set(.16, .52, 0); neck.add(head);
  const skull = ell(.1, .085, .075); skull.position.set(.02, 0, 0); head.add(skull);
  const snout = ell(.11, .05, .045); snout.position.set(.14, -.045, 0); snout.rotation.z = -.3; head.add(snout);
  const nose = ell(.025, .022, .026, dark); nose.position.set(.24, -.08, 0); head.add(nose);
  for (const sd of [-1, 1]) {
    const eye = ell(.016, .016, .01, dark); eye.position.set(.07, .025, sd * .062); head.add(eye);
    const ear = ell(.035, .1, .018); ear.position.set(-.04, .08, sd * .1); ear.rotation.set(sd * -1.0, 0, .25); head.add(ear);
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
  function pose({ lift = 0, bow = 0, walk = 0, walkAmt = 0, look = 0, rest = 0, up = 0, breath = 0, call = 0 } = {}) {
    const ls = lieState(rest, up), f = ls ? ls.f : 0, h = ls ? ls.h : 0, s = ls ? ls.s : 0;
    const dip = Math.sin(Math.PI * Math.min(1, f)) * (1 - h) + .6 * f * (1 - h);   // 前身落下时头颈往前送一点保持平衡，后身落下时又抬回来
    neck.rotation.z = base.neckZ + .32 * lift - .95 * bow - .12 * dip + .06 * s + .2 * call;   // 叫：脖子再往上挺，口鼻朝天
    head.rotation.z = base.headZ + .5 * lift - .25 * bow + .12 * dip - .05 * s + .55 * call;
    neck.rotation.y = look + .38 * s;   // 歇定以后，头轻轻转过来
    head.rotation.x = -.1 * s;
    for (const L of legs) {
      const ph = walk * Math.PI * 2 + (L.front ? 0 : Math.PI) + (L.side > 0 ? 0 : Math.PI);
      const swing = Math.sin(ph) * .3 * walkAmt, fold = Math.max(0, Math.cos(ph)) * .55 * walkAmt;
      L.hip.rotation.z = swing; L.knee.rotation.z = (L.front ? -1 : 1) * fold;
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
    body.position.y = -.07 * bow + Math.abs(Math.sin(walk * Math.PI * 2)) * .015 * walkAmt;
    body.rotation.set(0, 0, -.1 * bow); body.position.x = 0;
    if (ls) {   // 前、后两处胯的下沉量 → 身子的俯仰和整体下沉（绕胯高处转，身子不会前后滑）
      const [dF, dH] = drops(f, h), a = th(f, h);
      body.rotation.set(.06 * s, 0, a - .1 * bow);
      tmp.copy(PIV).applyEuler(body.rotation);
      body.position.set(PIV.x - tmp.x, PIV.y - tmp.y + dF - .3 * Math.sin(a), 0);
      body.position.y += -.07 * bow * (1 - Math.max(f, h));
    }
    body.scale.set(1, 1 + .012 * breath, 1 + .02 * breath);   // 卧着时极轻的呼吸
    tail.rotation.z = .55 + .35 * s * (1 - s) * 4 * Math.sin(Math.PI * s);
  }
  const drops = (f, h) => [-.46 * f - .34 * f * h, -.12 * f * (1 - h) - .8 * h];   // 前胯、后胯各沉多少（卧定时肚子贴着冰面）
  const th = (f, h) => { const [a, b] = drops(f, h); return Math.asin(Math.max(-1, Math.min(1, (a - b) / .62))); };
  pose();
  return { root, pose, setRim(k) { rimU.uRimK.value = k; } };
}
