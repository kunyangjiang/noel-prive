// 圣诞的红：给金色的树挂上深红的玻璃球、绕一条红丝绒带子、系几个蝴蝶结。
// 还是"做得很好的工艺品"：球是厚漆一样的深红、带铜帽和细吊绳；带子是丝绒（侧光下泛一层浅红的绒光）。
// 跟着树一起长出来：枝还没长到的高度，球和带子都不出现（读 world.U.uGrowY）。
import * as THREE from 'three';
import { mergeStatic } from './merge.js';
import { radiusAt } from './world.js';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const V3 = () => new THREE.Vector3();

// 在标准材质上加"跟着树长出来"：世界高度高于 uGrowY 的部分不画；实例化的东西整颗缩放出现
// 红色在重击之前是"睡着的"：整体压暗；重击时跟着颜色从树顶往下醒过来（uRedY 以上的部分亮）
const RED = { uRedY: { value: 999 }, uRed: { value: 0 } };
// 丝带：五团光汇入之后，从树脚沿着螺旋一点点往上缠（uRib = 已经缠到的位置 0..1；带头收成尖、带一点暖光，读得出"正在缠"）
const RIB = { uRib: { value: 1 } };
// 红球一颗一颗"跳出来"：每颗有自己的出现时刻 aPopT。先在枝梢上冒出一个小点、迅速鼓圆，
// 顺着吊绳往下一落、在绳上弹两下停住；冒出来那一下有一点暖光（像结出来的果子被点亮）
const POP = { uT: { value: 1e9 } };
const POPV = {
  ball: `float sc = smoothstep(0.0, .22, px) * (1.0 + .14 * exp(-5.0 * max(px, 0.0)) * sin(16.0 * px));
         transformed = transformed * sc + vec3(0.0, (1.0 - sp) * aDrop, 0.0);`,
  thread: `transformed.xz *= step(0.0, px); transformed.y = 1.0 - (1.0 - transformed.y) * max(sp, 0.0);`,
};
function growable(mat, U, { instanced = false, dorm = true, pop = null } = {}) {
  if (!dorm || pop) mat.customProgramCacheKey = () => (dorm ? 'd' : 'awake') + (pop || '');
  mat.onBeforeCompile = sh => {
    sh.uniforms.uGrowY = U.uGrowY; sh.uniforms.uRedY = RED.uRedY; sh.uniforms.uRed = RED.uRed; sh.uniforms.uT = POP.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrowY, uT; varying float vWY, vPx;' + (pop ? '\nattribute float aPopT, aDrop;' : ''))
      .replace('#include <begin_vertex>', pop
        ? `#include <begin_vertex>
           float px = uT - aPopT; vPx = px;
           float sp = px <= 0.0 ? 0.0 : 1.0 - exp(-4.2 * px) * cos(8.5 * px);
           ${POPV[pop]}`
        : instanced
        ? `#include <begin_vertex>
           float iy = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y; vPx = 9.0;
           transformed *= smoothstep(.5, 1.0, clamp((uGrowY - iy) / 3.0, 0.0, 1.0));`
        : '#include <begin_vertex>\n vPx = 9.0;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGrowY; varying float vWY, vPx;')
      .replace('void main() {', 'void main() {\n if (vWY > uGrowY - .5) discard;')
      .replace('#include <common>', '#include <common>\nuniform float uRedY, uRed;')
      .replace('#include <dithering_fragment>', (dorm ? '#include <dithering_fragment>\n gl_FragColor.rgb *= mix(.16, 1.0, smoothstep(uRedY - 1.0, uRedY + 2.0, vWY) * uRed);' : '#include <dithering_fragment>')
        + (pop === 'ball' ? '\n gl_FragColor.rgb += vec3(1.0, .6, .3) * 1.1 * exp(-max(vPx, 0.0) * 4.0) * step(0.0, vPx);' : ''));
  };
  return mat;
}

export function buildChristmas({ world, quality = 2 }) {
  const { U, envMap, fronds, FOLIAGE1 } = world;
  const g = new THREE.Group(), r = rng(77), seg = quality >= 2 ? 1 : .6;
  const red = growable(new THREE.MeshPhysicalMaterial({ color: 0x7a0612, metalness: .35, roughness: .22, clearcoat: 1, clearcoatRoughness: .05, envMap, envMapIntensity: 1.2, emissive: 0x1a0204 }), U, { instanced: true, pop: 'ball' });
  const capMat = growable(new THREE.MeshStandardMaterial({ color: 0xc8984e, metalness: 1, roughness: .3, envMap, emissive: 0x2a1404 }), U, { instanced: true, pop: 'ball' });
  const threadMat = growable(new THREE.MeshStandardMaterial({ color: 0xc8984e, metalness: 1, roughness: .3, envMap, emissive: 0x2a1404 }), U, { instanced: true, pop: 'thread' });
  // 丝带和蝴蝶结：从一开始就是醒着的（不跟红球一起"睡着"）；深红丝绒，只留一点点自发光，让它在暗处也看得清，但不发亮
  const velvet = growable(new THREE.MeshPhysicalMaterial({ color: 0x30020c, roughness: .6, sheen: .55, sheenColor: new THREE.Color(0x9a1028), sheenRoughness: .3, envMap, envMapIntensity: .55, emissive: 0x2a020a, emissiveIntensity: 1, side: THREE.DoubleSide }), U, { dorm: false });

  // —— 红球：挂在一部分枝梢下（和原来的玻璃水滴错开），一根细绳、一顶铜帽 ——
  const tips = fronds.filter(f => f.main && f.h < .9 && f.h > .04).filter((_, i) => i % 4 === 2 || (i % 9 === 5));
  const ball = new THREE.SphereGeometry(1, Math.round(24 * seg), Math.round(16 * seg));
  const cap = new THREE.CylinderGeometry(.28, .32, .3, 12); cap.translate(0, 1.05, 0);
  const thread = new THREE.CylinderGeometry(.04, .04, 1, 4); thread.translate(0, .5, 0);
  const balls = new THREE.InstancedMesh(ball, red, tips.length), caps = new THREE.InstancedMesh(cap, capMat, tips.length), threads = new THREE.InstancedMesh(thread, threadMat, tips.length);
  const M = new THREE.Matrix4(), tip = new THREE.Vector3(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const popT = new Float32Array(tips.length), drop = new Float32Array(tips.length), info = [];
  tips.forEach((f, i) => {
    tip.set(.8, 0, -f.droop * .64).applyMatrix4(f.matrix);
    const R = .16 + f.len * .032 + r() * .05, hang = .18 + r() * .22, cy = tip.y - hang - R * 1.05;
    M.compose(new THREE.Vector3(tip.x, cy, tip.z), Q, new THREE.Vector3(R, R, R)); balls.setMatrixAt(i, M); caps.setMatrixAt(i, M);
    M.compose(new THREE.Vector3(tip.x, cy + R * 1.1, tip.z), Q, new THREE.Vector3(R * .35, hang, R * .35)); threads.setMatrixAt(i, M);
    drop[i] = (hang + R * 1.05) / R; info.push({ x: tip.x, y: cy, z: tip.z });
  });
  const aPop = new THREE.InstancedBufferAttribute(popT, 1), aDrop = new THREE.InstancedBufferAttribute(drop, 1);
  for (const m of [balls, caps, threads]) { m.geometry.setAttribute('aPopT', aPop); m.geometry.setAttribute('aDrop', aDrop); m.frustumCulled = false; g.add(m); }
  // 设定每颗球出现的时刻：fn({x,y,z}, i) → 秒
  // 每颗球诞生那一下：枝梢上亮起一颗小小的四芒星光，0.1 秒亮到最大、约 1 秒散去（远景里也读得出"一颗一颗结出来"）
  const fp = new Float32Array(tips.length * 3); info.forEach((b, i) => { fp[i * 3] = b.x; fp[i * 3 + 1] = b.y + drop[i] * .3; fp[i * 3 + 2] = b.z; });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('aPopT', new THREE.BufferAttribute(popT, 1));
  const flare = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: POP.uT, uPix: { value: Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: `attribute float aPopT; uniform float uT, uPix; varying float vF; void main(){ float x = uT - aPopT; vF = x < 0.0 ? 0.0 : smoothstep(0.0, .08, x) * exp(-x * 2.6);
      vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = vF < .002 ? 0.0 : min(uPix * 3200.0 * (.3 + .7 * vF) / -mv.z, 320.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vF; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float core = exp(-d * d * 30.0), halo = exp(-d * d * 5.0) * .35, rays = (exp(-abs(q.x) * 70.0) + exp(-abs(q.y) * 70.0)) * (1.0 - d) * .8;
      gl_FragColor = vec4(vec3(1.0, .78, .5) * (core + halo + rays) * vF * 2.6, 1.0); }` }));
  flare.frustumCulled = false; g.add(flare);
  // 主角那一颗：挂到指定的那根枝梢下，在指定时刻长出来（霜晶第一下崩开的特写里）
  const setHero = (f, t, { size = 1 } = {}) => {
    let i = 0, best = 1e9; const tp = V3().set(.8, 0, -f.droop * .64).applyMatrix4(f.matrix);
    info.forEach((b, k) => { const d = (b.x - tp.x) ** 2 + (b.y - tp.y) ** 2 + (b.z - tp.z) ** 2; if (d < best) { best = d; i = k; } });
    const R = (.16 + f.len * .032 + .04) * size, hang = .3, cy = tp.y - hang - R * 1.05;
    M.compose(V3().set(tp.x, cy, tp.z), Q, V3().set(R, R, R)); balls.setMatrixAt(i, M); caps.setMatrixAt(i, M);
    M.compose(V3().set(tp.x, cy + R * 1.1, tp.z), Q, V3().set(R * .35, hang, R * .35)); threads.setMatrixAt(i, M);
    for (const m of [balls, caps, threads]) m.instanceMatrix.needsUpdate = true;
    drop[i] = (hang + R * 1.05) / R; aDrop.needsUpdate = true; info[i] = { x: tp.x, y: cy, z: tp.z };
    fp.set([tp.x, cy + drop[i] * .3, tp.z], i * 3); fg.attributes.position.needsUpdate = true;
    popT[i] = t; aPop.needsUpdate = true; fg.attributes.aPopT.needsUpdate = true;
    return { x: tp.x, y: cy, z: tp.z, R };
  };
  const setPop = fn => { info.forEach((b, i) => { popT[i] = fn(b, i); }); aPop.needsUpdate = true; fg.attributes.aPopT.needsUpdate = true; };

  // —— 红丝绒带子：绕树三圈半往上，贴着枝梢外缘，带一点起伏（像真的搭在枝上） ——
  // 布带（2026-12-07 业主选定，默认）：扁平、不钻进枝叶、搭点处收褶、垂下来的一段有软褶，正面丝绒、反面缎面。?rib=old 看原来那条细带
  const BAND = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('rib') === 'old');
  const Y0 = 3.6, Y1 = FOLIAGE1 - 3, TURNS = 3.5, N = Math.round((BAND ? 1400 : 900) * seg), W = BAND ? .68 : .46;
  const pos = [], nrm = [], idx = [];
  // 不是等距的螺旋：圈距忽疏忽密；带子搭在枝梢上，两个搭点之间往下垂一点（一圈约七个垂弧）
  const at = (u, out) => { const uy = u + .045 * Math.sin(u * 9.1) + .02 * Math.sin(u * 23.0), y0 = Y0 + (Y1 - Y0) * uy, a = u * TURNS * Math.PI * 2 + .6;
    const sag = Math.abs(Math.sin(u * TURNS * Math.PI * 7.0 + .4)), dep = (.22 + .18 * Math.sin(u * 13.0)) * (1 - .5 * u) * (BAND ? .22 : 1);   // 布带拉紧了（业主：布是能拉直的）：只剩一点点垂
    const y = y0 - sag * dep, h = (y - 2.9) / (FOLIAGE1 - 2.9);
    // 像真的缠在树上：每隔一个搭点，带子塞进枝叶里（看不见一小段），两个塞点之间鼓出来一段——不是一根浮在树外面的线
    const tuck = Math.pow(1 - Math.abs(Math.sin(u * TURNS * Math.PI * 3.5 + .2)), 4) * (BAND ? 0 : 1);   // 布带版不钻进枝叶（钻进去的那段被树枝挡住，看着像断了）
    const rr = radiusAt(Math.min(1, Math.max(0, h))) * .93 + (BAND ? .3 : .12) + sag * .1 - tuck * 1.5 * (1 - .4 * u); return out.set(Math.cos(a) * rr, y, Math.sin(a) * rr); };
  const p = new THREE.Vector3(), q = new THREE.Vector3(), tng = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3();
  const XS = BAND ? [-1, -.5, 0, .5, 1] : [-1, 0, 1], NX = XS.length;
  for (let i = 0; i <= N; i++) {
    const u = i / N; at(u, p); at(Math.min(1, u + 1 / N), q); if (i === N) { at(u - 1 / N, q); tng.subVectors(p, q); } else tng.subVectors(q, p); tng.normalize();
    out.set(p.x, 0, p.z).normalize(); up.crossVectors(out, tng).normalize();         // 带子的宽度方向：贴着树的表面、垂直于走向
    const tw = BAND ? .06 * Math.sin(u * 11) : .7 * Math.sin(u * 31) + .25 * Math.sin(u * 71);   // 布带拉紧后几乎不扭，平贴着树走                     // 扭一扭：带子有翻折、受光不一样
    const wv = up.clone().multiplyScalar(Math.cos(tw)).addScaledVector(out, Math.sin(tw)), nn = out.clone().multiplyScalar(Math.cos(tw)).addScaledVector(up, -Math.sin(tw));
    // 横截面三点：中间微微鼓起，两边往里收——像真的缎带/丝绒带有厚度和弧度，不是一根平的线
    if (!BAND) {
      for (const s of XS) { const v = p.clone().addScaledVector(wv, s * W / 2).addScaledVector(nn, s ? 0 : .045); pos.push(v.x, v.y, v.z); const n = nn.clone().addScaledVector(wv, s * .55).normalize(); nrm.push(n.x, n.y, n.z); }
    } else {
      // 布带：搭在枝上的地方（垂弧的两头）收成一束、微微扭一下；垂下来的中间摊开、有几道顺着宽度方向的软褶
      const sag = Math.abs(Math.sin(u * TURNS * Math.PI * 7.0 + .4)), pinch = Math.pow(1 - sag, 6);
      const tw2 = 0, wB = W / 2 * (1 - .08 * pinch);   // 拉紧的布：搭点处不再收成一束
      const wv2 = up.clone().multiplyScalar(Math.cos(tw2)).addScaledVector(out, Math.sin(tw2)), nn2 = out.clone().multiplyScalar(Math.cos(tw2)).addScaledVector(up, -Math.sin(tw2));
      for (const s of XS) {
        const fold = 0;   // 业主：皱巴巴的——拉紧的布没有软褶
        const cup = -.02 * s * s;                                                                     // 整条带子微微向外弯（布是软的，不是一块板）
        const v = p.clone().addScaledVector(wv2, s * wB).addScaledVector(nn2, fold + cup); pos.push(v.x, v.y, v.z); nrm.push(0, 0, 0);
      }
    }
    if (i < N) for (let c = 0; c < NX - 1; c++) { const k = i * NX + c, k2 = k + NX; idx.push(k, k + 1, k2, k + 1, k2 + 1, k2); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); rg.setIndex(idx);
  if (BAND) rg.computeVertexNormals();
  const au = [], av = []; for (let i = 0; i <= N; i++) for (const s of XS) { au.push(i / N); av.push(s); }
  rg.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1)); rg.setAttribute('aV', new THREE.Float32BufferAttribute(av, 1));
  const ribMat = velvet.clone(), base = velvet.onBeforeCompile;
  ribMat.customProgramCacheKey = () => BAND ? 'ribbon-band' : 'ribbon';
  if (BAND) { ribMat.color.set(0x74101e); ribMat.roughness = 1; ribMat.sheen = .7; ribMat.sheenRoughness = .85; ribMat.sheenColor.set(0xa02234); ribMat.envMapIntensity = .12; ribMat.emissive.set(0x3a0410); }   // 业主：塑料感——去掉亮的高光，只留布料边缘柔柔的一层绒光
  // 两边各一道细细的金边（圣诞缎带的织边），中间是丝绒；正在缠的带头有一点暖光
  ribMat.onBeforeCompile = sh => { base(sh); sh.uniforms.uRib = RIB.uRib; sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU, aV; varying float vU, vV;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vV = aV;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n float edg = smoothstep(.66, .74, abs(vV)) * (1.0 - smoothstep(.95, 1.0, abs(vV)) * .4); diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .2 * (1.0 - abs(vV))) * (gl_FrontFacing ? 1.0 : ' + (BAND ? '1.3' : '.55') + '), vec3(.8, .56, .24), edg);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 1.0, edg);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .3, edg);' + (BAND ? '\n if (!gl_FrontFacing) roughnessFactor = mix(.75, .45, edg);' : ''))
      .replace('void main() {', 'uniform float uRib, uTime; varying float vU, vV;\nvoid main() {\n float rb = uRib - vU; if (rb < 0.0 || abs(vV) > smoothstep(0.0, .012, rb)) discard;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb += ${BAND ? 'vec3(.55, .2, .08) * .22 * (1.0 - smoothstep(0.0, .03, rb))' : 'vec3(1.0, .5, .32) * .35 * (1.0 - smoothstep(0.0, .015, rb))'} * step(uRib, .999);`);   // 布带版：带头只是一点暖金，不发白（业主：前端太白有塑料感）
  };
  const ribbon = new THREE.Mesh(rg, ribMat); ribbon.frustumCulled = false; g.add(ribbon);

  // —— 蝴蝶结：沿着带子系五个，正面朝外 ——
  const bowGeo = (() => { const parts = [];
    for (const sd of [-1, 1]) {
      const loop = new THREE.TorusGeometry(.32, .085, 10, 28); loop.scale(1.3, .8, .45); loop.rotateZ(sd * .25); loop.translate(sd * .38, .06, 0); parts.push(loop);
      const tail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, .03), new THREE.Vector3(sd * .15, -.4, .07), new THREE.Vector3(sd * .1, -.8, .04), new THREE.Vector3(sd * .22, -1.15, .08)]), 16, .07, 8); tail.scale(1, 1, .45); parts.push(tail);
    }
    const knot = new THREE.SphereGeometry(.14, 14, 10); knot.scale(1, 1.2, .7); parts.push(knot);
    return parts; })();
  const bows = [];
  for (let k = 0; k < 5; k++) {
    const u = .1 + k * .19; at(u, p);
    const bow = new THREE.Group(); for (const geo of bowGeo) bow.add(new THREE.Mesh(geo, velvet)); mergeStatic(bow);
    bow.position.copy(p).add(new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(BAND ? .4 : .2)); bow.lookAt(p.clone().multiplyScalar(2).setY(p.y));
    const s = (.9 + (1 - u) * .7) * (BAND ? 1.15 : 1); bow.scale.setScalar(s); g.add(bow); bows.push({ bow, u, s });   // 布带版带子宽了，蝴蝶结跟着大一点
  }
  // 缠到哪里，那里的蝴蝶结才轻轻系上（带头经过之后半秒左右长出来）
  const setRibbon = v => { RIB.uRib.value = v; for (const b of bows) { const k = Math.min(1, Math.max(0, (v - b.u) / .012)); const e = k * k * (3 - 2 * k); b.bow.scale.setScalar(b.s * e + 1e-4); b.bow.visible = e > 0; } };
  return { group: g, red: RED, setRibbon, setPop, setHero, balls: info, setTime: t => { POP.uT.value = t; } };
}
