// 房间、窗台、灯笼、雪景球（玻璃 + 摇篮底座 + 彩绘天幕）、球里的落雪，以及跨段保留的布景（后排的林子、小木屋）。
// 两个场景：room（房间，被灯笼照亮）和 globe（球里，被“日月”照亮）——这样球里的昼夜不会被房间的灯打乱。
import * as THREE from 'three';
import { wood, lacquer, brass, snowMaterial, glassMaterial, backdropMaterial, feltMaterial, toFelt } from './mat.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
export const FLOOR_Y = -0.3636;                // 球里雪地的高度（设计坐标 y=530）
export const SILL_Y = -1.36;                   // 窗台面

/* ---------------- 房间 ---------------- */
export function buildRoom() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090e);
  scene.fog = new THREE.Fog(0x07090e, 9, 22);
  // 墙
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: .95 }));
  wall.position.set(0, 1.4, -2.9); wall.receiveShadow = true; scene.add(wall);
  // 窗：窗外是落雪的夜
  const win = new THREE.Group(); win.position.set(.35, 1.25, -2.85); scene.add(win);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec3 col = mix(vec3(.05,.08,.14), vec3(.012,.02,.045), vUv.y);
        float roofs = step(vUv.y, .18 + .05 * step(.5, fract(vUv.x * 3.0 + .2)) + .03 * sin(vUv.x * 20.0));
        col = mix(col, vec3(.10,.12,.16), roofs);
        // 远处一扇亮着的窗
        col += vec3(.9,.6,.3) * step(abs(vUv.x - .72), .015) * step(abs(vUv.y - .1), .02) * .8;
        // 雪：三层，大小、速度不同
        for (int i = 0; i < 3; i++) {
          float fi = float(i), sc = 22.0 + fi * 18.0;
          vec2 p = vUv * vec2(sc, sc * 1.1) + vec2(sin(uTime * .3 + fi) * .6, uTime * (1.2 - fi * .3));
          vec2 c = floor(p), f = fract(p) - .5;
          f += (vec2(h(c), h(c + 3.1)) - .5) * .6;
          col += vec3(.75,.8,.9) * smoothstep(.09 - fi * .025, .0, length(f)) * step(.6, h(c + 7.7)) * (.55 - fi * .15);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  win.add(outside);
  const frameM = wood([70, 52, 40], 9, .7);
  [[0, 1.55, 2.84, .14], [0, -1.55, 2.84, .14], [-1.35, 0, .14, 3.2], [1.35, 0, .14, 3.2], [0, 0, 2.6, .06], [0, .5, .06, 3.0]].forEach(([x, y, w, h]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), frameM); b.position.set(x, y, .06); b.castShadow = true; b.receiveShadow = true; win.add(b);
  });
  // 窗台：厚木板
  const sill = new THREE.Mesh(new THREE.BoxGeometry(7, .16, 3.4), wood([96, 66, 44], 4, .55));
  sill.position.set(0, SILL_Y - .08, -1.0); sill.receiveShadow = true; scene.add(sill);
  sill.material.map.repeat.set(1, 3); sill.material.map.rotation = Math.PI / 2;
  // 很弱的窗外冷光和房间底光
  const moon = new THREE.DirectionalLight(0x6f86b8, .35); moon.position.set(1, 3, -4); scene.add(moon);
  scene.add(new THREE.HemisphereLight(0x223047, 0x120c08, .35));
  return { scene, outside };
}

/* ---------------- 灯笼 ---------------- */
export function buildLantern() {
  const g = new THREE.Group();
  const b = brass(), dark = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: .6, metalness: .4 });
  const add = (geo, m, y, x = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  add(new THREE.CylinderGeometry(.075, .085, .03, 16), b, -.11);
  add(new THREE.CylinderGeometry(.07, .075, .02, 16), dark, -.09);
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => add(new THREE.CylinderGeometry(.006, .006, .19, 5), b, 0, x * .05, z * .05));
  add(new THREE.CylinderGeometry(.04, .075, .05, 16), b, .115);
  add(new THREE.ConeGeometry(.04, .05, 16), b, .16);
  const ring = add(new THREE.TorusGeometry(.03, .005, 6, 18), b, .2); ring.rotation.y = Math.PI / 2;
  const pane = new THREE.Mesh(new THREE.CylinderGeometry(.058, .058, .18, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xffe2b0, transparent: true, opacity: .16, roughness: .1, side: THREE.DoubleSide, depthWrite: false }));
  g.add(pane);
  // 火苗：一张面向镜头的小片，用着色器画成会颤的水滴形
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(.06, .1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uWarm: { value: 1 }, uLit: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime, uWarm, uLit; varying vec2 vUv;
      void main(){ vec2 p = vUv - vec2(.5,.3);
        p.x += sin(uTime * 9.0 + p.y * 8.0) * .04 * max(p.y, 0.0);            // 只有上半截在颤
        // 水滴形：下半是圆，上半越往上越窄，在片子里面就收到零（不会被片子的边切出直边）
        float wd = p.y < 0.0 ? .2 : mix(.2, .015, smoothstep(0.0, .5, p.y));
        float ht = p.y < 0.0 ? .2 : .5;
        float r = length(vec2(p.x / wd, p.y / ht));
        float a = smoothstep(1.0, .25, r);
        a *= smoothstep(0.0, .1, vUv.x) * smoothstep(1.0, .9, vUv.x) * smoothstep(0.0, .06, vUv.y) * smoothstep(1.0, .88, vUv.y); // 保险：四边都淡出
        vec3 c = mix(vec3(1.0,.55,.15), vec3(1.0,.95,.75), smoothstep(.6,.0,r));
        c = mix(vec3(.75,.85,1.0) * (.6 + .4 * smoothstep(.6,.0,r)), c, uWarm * .6 + .4);
        gl_FragColor = vec4(c * a * 1.6 * uLit, a * uLit); }`,
  }));
  flame.position.y = -.01; g.add(flame);
  // 灯光（只照房间）
  const light = new THREE.PointLight(0xffb066, 2.2, 6, 1.6);
  light.position.y = 0; light.castShadow = false; g.add(light);
  // 一点很小的光晕
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(.7, .7), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: .35 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.0; float a = exp(-d * d * 7.0) * uA; gl_FragColor = vec4(vec3(1.0,.72,.42) * a, a); }',
  }));
  g.add(halo);
  g.scale.setScalar(1.25);
  return { group: g, light, flame, halo };
}

/* ---------------- 雪景球：玻璃、摇篮底座 ---------------- */
export function buildGlobeShell() {
  // 玻璃（放进第三个场景，最后画）
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.0, 64, 48), glassMaterial());
  // 摇篮底座：底面是以球心为圆心的弧，所以绕球心转 = 在窗台上摇
  const base = new THREE.Group();
  const w = wood([104, 66, 40], 12, .5), w2 = wood([70, 44, 28], 5, .55), b = brass();
  const collarPts = [[.0, -1.06], [.70, -1.06], [.76, -1.0], [.74, -.9], [.66, -.8], [.6, -.79], [.58, -.84], [.0, -.84]].map(([r, y]) => new THREE.Vector2(r, y));
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPts, 48), w); collar.castShadow = true; collar.receiveShadow = true; base.add(collar);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.755, .018, 8, 64), b); ring.rotation.x = Math.PI / 2; ring.position.y = -.95; base.add(ring);
  // 两条弧形的摇杆
  const RK = 1.36;
  [-1, 1].forEach(s => {
    const shape = new THREE.Shape();
    const a0 = -Math.PI / 2 - .62, a1 = -Math.PI / 2 + .62;
    for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; const r = RK; i === 0 ? shape.moveTo(Math.cos(a) * r, Math.sin(a) * r) : shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    for (let i = 24; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 24; const r = RK - .2 - .12 * Math.cos((i / 24 - .5) * Math.PI); shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 4 });
    const m = new THREE.Mesh(geo, w2); m.position.z = s * .42 - .035; m.castShadow = true; m.receiveShadow = true; base.add(m);
  });
  [-1, 1].forEach(s => { const bar = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .95, 10), w2); bar.rotation.x = Math.PI / 2; bar.position.set(s * .5, -1.1, 0); bar.castShadow = true; base.add(bar); });
  // 抓手：前面一枚黄铜旋钮（“这里可以握”）
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.055, 16, 12), b); knob.position.set(0, -.97, .76); base.add(knob);
  const knobGlow = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd38a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  knobGlow.position.copy(knob.position); base.add(knobGlow);
  return { glass, base, knob, knobGlow };
}

/* ---------------- 球里：天幕、日月光、落雪、跨段的布景 ---------------- */
export function buildGlobeInterior() {
  const scene = new THREE.Scene();
  const inner = new THREE.Group(); scene.add(inner);           // 随倾斜一起转
  // 彩绘天幕：球后半壁
  const backdrop = new THREE.Mesh(new THREE.SphereGeometry(.985, 48, 32, Math.PI, Math.PI, 0, Math.PI * .62), backdropMaterial());
  inner.add(backdrop);
  // 雪地边缘的一圈：盖住地面网格的锯齿
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.93, .05, 8, 72), snowMaterial()); rim.rotation.x = Math.PI / 2; rim.position.y = FLOOR_Y - .01; rim.scale.set(1, 1, .7); rim.receiveShadow = true; inner.add(rim);
  // 球的下半部被压实的雪填满（真的雪景球就是这样）：地面以下的沟、裂缝从外面看不到断面
  const th0 = Math.acos((FLOOR_Y - .01) / .975);
  const underM = snowMaterial(); underM.color.set(0xb9c0ca);
  const under = new THREE.Mesh(new THREE.SphereGeometry(.975, 64, 16, 0, Math.PI * 2, th0, Math.PI - th0), underM);
  under.receiveShadow = true; inner.add(under);

  // 日月光（有影子）+ 天光
  const sun = new THREE.DirectionalLight(0xffe0b0, 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: .1, far: 6 });
  sun.shadow.bias = -.0008; sun.shadow.normalBias = .012;
  scene.add(sun); scene.add(sun.target);
  const sky = new THREE.HemisphereLight(0xb8c8e0, 0x6a6660, .5); scene.add(sky);
  const ambient = new THREE.AmbientLight(0x2a3450, .25); scene.add(ambient);
  // 屋里透过玻璃照进来的一点弱光：让朝向镜头的一面不至于死黑（不投影）
  const fill = new THREE.DirectionalLight(0x9fb0cc, .45); fill.position.set(.6, .8, 3); scene.add(fill);

  // 后排的林子（纯布景，点一下会抖落积雪）+ 小木屋（夜里亮灯，点一下冒烟）
  const props = new THREE.Group(); inner.add(props);
  const r = rng(11);
  const firs = [];
  const spots = [[-.72, -.42, .42], [-.52, -.62, .5], [-.2, -.74, .38], [.12, -.72, .46], [.42, -.66, .4], [.66, -.48, .34], [-.86, -.3, .26], [.78, -.4, .28], [-.35, -.5, .3], [.25, -.52, .32]];
  spots.forEach(([x, z, h], i) => { const f = makeFir(h * 1.05, h * .3, 100 + i); f.group.position.set(x, FLOOR_Y, z); props.add(f.group); firs.push(f); });
  const cabin = makeCabin(); cabin.group.position.set(-.18, FLOOR_Y, -.5); cabin.group.rotation.y = .25; props.add(cabin.group);

  // 落雪：摇一摇就扬起来，慢慢落回地上
  const NF = 700;
  const pos = new Float32Array(NF * 3), vel = new Float32Array(NF * 3), life = new Float32Array(NF);
  for (let i = 0; i < NF; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * .85; pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = FLOOR_Y + .005; pos[i * 3 + 2] = Math.sin(a) * rr; life[i] = 0; }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  fgeo.setAttribute('aA', new THREE.BufferAttribute(life, 1));
  const fmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uPix: { value: 1 } },
    vertexShader: 'attribute float aA; varying float vA; uniform float uPix; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = uPix * 2.6 * (6.0 / -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0 || vA < .01) discard; gl_FragColor = vec4(vec3(.97,.97,1.0), vA * (1.0 - d * d)); }',
  });
  const flakes = new THREE.Points(fgeo, fmat); flakes.frustumCulled = false; inner.add(flakes);
  let energy = 0;
  function stirFlakes(e, swirl = 0) { energy = Math.min(3, energy + e); }
  function updateFlakes(dt, t, tiltVel) {
    energy = Math.max(0, energy - dt * .5);
    const e = energy + Math.min(2, Math.abs(tiltVel) * .6);
    for (let i = 0; i < NF; i++) {
      const j = i * 3;
      let x = pos[j], y = pos[j + 1], z = pos[j + 2];
      const onGround = y <= FLOOR_Y + .006;
      if (onGround && life[i] > 0) life[i] = Math.max(0, life[i] - dt * .5);
      if (e > .15 && (onGround ? r() < e * dt * 1.6 : true)) {
        // 被搅起来：往上、打旋
        if (onGround) { vel[j] = (r() - .5) * .4; vel[j + 1] = .5 + r() * e * .5; vel[j + 2] = (r() - .5) * .4; life[i] = 1; }
        vel[j] += (-z * .8 + (r() - .5)) * e * dt * .9; vel[j + 2] += (x * .8 + (r() - .5)) * e * dt * .9;
        vel[j] += tiltVel * dt * 1.2;
      }
      if (!onGround || vel[j + 1] > 0) {
        vel[j + 1] += (-.25 - vel[j + 1]) * dt * 1.6;                     // 很慢的终端速度
        vel[j] *= Math.exp(-dt * .8); vel[j + 2] *= Math.exp(-dt * .8);
        x += (vel[j] + Math.sin(t * .7 + i) * .03) * dt; y += vel[j + 1] * dt; z += (vel[j + 2] + Math.cos(t * .6 + i) * .03) * dt;
        const rr = Math.hypot(x, y, z); if (rr > .95) { x *= .95 / rr; y *= .95 / rr; z *= .95 / rr; vel[j] *= -.3; vel[j + 2] *= -.3; }
        if (y < FLOOR_Y + .005) { y = FLOOR_Y + .005; vel[j + 1] = 0; }
      }
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
    }
    fgeo.attributes.position.needsUpdate = true; fgeo.attributes.aA.needsUpdate = true;
    return e;
  }
  // 换风格（落雪换景时调用）：'wood' 木雕彩漆；'felt' 羊毛毡与针织
  const underKnit = feltMaterial({ color: 0xc9ced8, knit: .55 });
  function setStyle(style) {
    const felt = style === 'felt';
    // 毛毡世界换成圆鼓鼓的形体（只做一次，之后切换显示）
    firs.forEach((f, i) => {
      if (!f.feltSet) { f.woodParts = [...f.group.children]; f.woodCaps = f.caps; f.feltSet = makeFeltFir(f.h, f.r, 100 + i); f.group.add(f.feltSet.group); }
      f.woodParts.forEach(o => o.visible = !felt); f.feltSet.group.visible = felt; f.caps = felt ? f.feltSet.caps : f.woodCaps;
    });
    cabin.woodParts.forEach(o => o.visible = !felt); cabin.felt.visible = felt;
    [props, rim, under].forEach(root => root.traverse(o => {
      if (!o.isMesh) return;
      if (!o.userData.orig) o.userData.orig = o.material;
      o.material = felt ? (o === under ? underKnit : toFelt(o.userData.orig)) : o.userData.orig;
    }));
    backdrop.material.uniforms.uKnit.value = felt ? 1 : 0;
  }
  return { scene, inner, backdrop, sun, sky, ambient, props, firs, cabin, flakes, fmat, stirFlakes, updateFlakes, setStyle };
}

/* ---------------- 木雕冷杉 ---------------- */
export function makeFir(h, r, seed = 1) {
  const g = new THREE.Group();
  const rr = rng(seed);
  const green = lacquer(new THREE.Color().setHSL(.36 + rr() * .04, .28, .2 + rr() * .05), .7);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * .12, r * .16, h * .22, 6), lacquer(0x5a3c24, .7)); trunk.position.y = h * .11; trunk.castShadow = true; g.add(trunk);
  const tiers = 4, caps = [];
  const snowM = snowMaterial();
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers, th = h * .36, tr = r * (1 - k * .62);
    const y = h * .16 + k * h * .62;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tr, th, 9), green); cone.position.y = y + th / 2; cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(tr * .72, th * .42, 9), snowM); cap.position.y = y + th * .74; cap.castShadow = true; g.add(cap);
    caps.push(cap);
  }
  return { group: g, caps, h, r, shake: 0, capT: 1 };
}

/* ---------------- 毛毡冷杉：几层鼓鼓的软锥，顶上压着一团羊毛，挂两三颗朱红毡球 ---------------- */
// 剖面：底边是圆的“枕头边”，往上收成圆头
function puffyTier(tr, th) {
  const pts = [];
  const prof = [[0, 0], [tr * .55, -th * .03], [tr * .88, th * .02], [tr, th * .12], [tr * .93, th * .26], [tr * .7, th * .48], [tr * .4, th * .74], [tr * .14, th * .94], [0, th]];
  // 用 Catmull-Rom 把剖面弄圆
  const curve = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y)));
  curve.getPoints(18).forEach(p => pts.push(new THREE.Vector2(Math.max(0, p.x), p.y)));
  pts[0].x = 0; pts[pts.length - 1].x = 0;
  return new THREE.LatheGeometry(pts, 20);
}
export function makeFeltFir(h, r, seed = 1) {
  const g = new THREE.Group();
  const rr = rng(seed + 500);
  const green = feltMaterial({ color: new THREE.Color().setHSL(.33 + rr() * .05, .32, .26 + rr() * .06).getHex() });
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(r * .17, h * .14, 4, 10), feltMaterial({ color: 0x6b4a32 })); trunk.position.y = h * .11; trunk.castShadow = true; g.add(trunk);
  const tiers = 3, caps = [];
  const wool = feltMaterial({ color: 0xf4f0e8, fluff: 1 });
  const capGeo = new THREE.SphereGeometry(1, 14, 10); capGeo.scale(1, .55, 1);
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers, th = h * .42, tr = r * 1.08 * (1 - k * .55);
    const y = h * .14 + k * h * .5;
    const tier = new THREE.Mesh(puffyTier(tr, th), green); tier.position.y = y; tier.castShadow = true; tier.receiveShadow = true; g.add(tier);
    const cap = new THREE.Mesh(capGeo, wool); cap.position.y = y + th * .78; cap.userData.base = tr * .34; cap.castShadow = true; g.add(cap);
    caps.push(cap);
  }
  // 朱红的小毡球
  const red = feltMaterial({ color: 0xb8352a });
  for (let i = 0; i < 3; i++) {
    const a = rr() * 6.28, k = .2 + i * .25, tr = r * 1.08 * (1 - k * .9) * .95, y = h * (.2 + k * .55);
    const b = new THREE.Mesh(new THREE.SphereGeometry(r * .11, 10, 8), red); b.position.set(Math.cos(a) * tr, y, Math.sin(a) * tr); g.add(b);
  }
  return { group: g, caps };
}

/* ---------------- 毛毡小屋：圆角的墙、两片鼓鼓的屋顶、一个羊毛雪枕头 ---------------- */
function makeFeltCabin(winM) {
  const g = new THREE.Group();
  const wall = feltMaterial({ color: 0x9a5a36 }), roofM = feltMaterial({ color: 0xa8382c }), wool = feltMaterial({ color: 0xf4f0e8, fluff: 1 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(.19, .14, .15, 4, .03), wall); body.position.y = .07; body.castShadow = true; body.receiveShadow = true; g.add(body);
  [-1, 1].forEach(s => {
    const slab = new THREE.Mesh(new RoundedBoxGeometry(.15, .035, .2, 4, .016), roofM);
    slab.position.set(s * .052, .175, 0); slab.rotation.z = -s * .62; slab.castShadow = true; g.add(slab);
  });
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), wool); pillow.scale.set(.06, .026, .1); pillow.position.set(0, .235, 0); g.add(pillow);
  const chim = new THREE.Mesh(new THREE.CapsuleGeometry(.017, .05, 4, 10), feltMaterial({ color: 0x6e5a52 })); chim.position.set(.055, .24, -.03); chim.castShadow = true; g.add(chim);
  [[-.05, .08], [.05, .08]].forEach(([x, y]) => { const wn = new THREE.Mesh(new RoundedBoxGeometry(.038, .044, .01, 2, .004), winM); wn.position.set(x, y, .077); g.add(wn); });
  const door = new THREE.Mesh(new RoundedBoxGeometry(.044, .075, .012, 2, .006), feltMaterial({ color: 0x4a2c1c })); door.position.set(0, .04, .077); g.add(door);
  return g;
}

/* ---------------- 小木屋 ---------------- */
function makeCabin() {
  const g = new THREE.Group();
  const w = lacquer(0x7a4a2c, .65), roofM = lacquer(0x4a2a1e, .7), snowM = snowMaterial();
  const body = new THREE.Mesh(new THREE.BoxGeometry(.2, .14, .16), w); body.position.y = .07; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const roofShape = new THREE.Shape(); roofShape.moveTo(-.125, 0); roofShape.lineTo(0, .1); roofShape.lineTo(.125, 0); roofShape.lineTo(-.125, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: .2, bevelEnabled: false }), roofM); roof.position.set(0, .14, -.1); roof.castShadow = true; g.add(roof);
  const snowRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: .21, bevelEnabled: false }), snowM); snowRoof.scale.set(1.02, .45, 1); snowRoof.position.set(0, .185, -.105); g.add(snowRoof);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(.03, .08, .03), lacquer(0x5c4a44, .8)); chim.position.set(.05, .22, -.03); chim.castShadow = true; g.add(chim);
  const winM = new THREE.MeshStandardMaterial({ color: 0x1a1410, emissive: 0xffa040, emissiveIntensity: 0, roughness: .4 });
  [[-.05, .08, .081], [.05, .08, .081]].forEach(([x, y, z]) => { const wn = new THREE.Mesh(new THREE.PlaneGeometry(.035, .04), winM); wn.position.set(x, y, z); g.add(wn); });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(.04, .07), lacquer(0x3a2416, .6)); door.position.set(0, .035, .0815); g.add(door);
  const lamp = new THREE.PointLight(0xffa050, 0, .6, 2); lamp.position.set(0, .08, .14); g.add(lamp);
  // 烟：几片会上升、变大、变淡的小团
  const smoke = [];
  const smM = new THREE.MeshBasicMaterial({ color: 0xd8dde4, transparent: true, opacity: 0, depthWrite: false });
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), smM.clone()); s.position.set(.05, .27, -.03); s.userData.t = -1; g.add(s); smoke.push(s); }
  const woodParts = [...g.children].filter(o => o !== lamp && !smoke.includes(o));
  const felt = makeFeltCabin(winM); felt.visible = false; g.add(felt);
  return { group: g, winM, lamp, smoke, flicker: 0, woodParts, felt };
}
