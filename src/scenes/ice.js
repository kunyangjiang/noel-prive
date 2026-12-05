// 冰原：光从画里走出来之后的世界。真 3D。
// 一棵由几万粒光组成的树立在冰面上，远处是雪山，天上是极光；冰面倒映着一切。
// 玩法：手指绕着树画圈，一条光带就沿树盘旋上升，光带到哪里，树就亮到哪里；画到顶，顶星点亮。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createConstellations } from './constellations.js';

const H = 10;                      // 树高
const TURNS = 5.5;                 // 光带圈数
const radiusAt = h => 3.7 * (1 - h) + .12;   // h: 0..1

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/* ---------- 着色器片段 ---------- */
const POINT_VS = `
attribute float aH; attribute float aSeed; attribute float aSize; attribute vec3 aColor;
uniform float uTime, uLit, uPix, uRefl, uDim;
varying vec3 vCol; varying float vA;
void main(){
  float lit = smoothstep(uLit + .015, uLit - .05, aH);
  float tw = .62 + .38 * sin(uTime * (1.3 + aSeed * 2.7) + aSeed * 61.0);
  float front = smoothstep(.06, 0.0, abs(aH - uLit)) * step(uLit, 1.05) * smoothstep(.0, .04, uLit);
  float gain = aSize > 4.0 ? .8 : .38;                   // 挂饰亮，细光点暗：叠起来才不会一片白
  vA = (mix(uDim, 1.0, lit) * tw + front * .9) * gain;
  if (uRefl > 0.0) vA *= uRefl * (1.0 - aH * .75);
  vCol = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPix * (26.0 / -mv.z) * (.65 + .35 * lit + front * .6);
  gl_Position = projectionMatrix * mv;
}`;
const POINT_FS = `
varying vec3 vCol; varying float vA;
void main(){
  float d = length(gl_PointCoord - .5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 8.0);
  gl_FragColor = vec4(vCol * vA * core, 1.0);
}`;

const RIB_VS = `
attribute float aT; attribute float aSeed;
uniform float uTime, uRib, uPix, uRefl;
varying float vA; varying float vHead;
void main(){
  float shown = smoothstep(uRib + .002, uRib - .004, aT);
  float head = exp(-pow((uRib - aT) / .012, 2.0));
  float run = .55 + .45 * sin(aT * 260.0 - uTime * 5.0 + aSeed * 3.0);
  vA = shown * (.32 * run + 1.4 * head);
  if (uRefl > 0.0) vA *= uRefl * (1.0 - aT * .7);
  vHead = head;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uPix * (26.0 / -mv.z) * (1.3 + aSeed * .9 + head * 3.5);
  gl_Position = projectionMatrix * mv;
}`;
const RIB_FS = `
varying float vA; varying float vHead;
void main(){
  float d = length(gl_PointCoord - .5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 6.0);
  vec3 col = mix(vec3(1.0, .86, .58), vec3(1.0, .97, .9), vHead);
  gl_FragColor = vec4(col * vA * core, 1.0);
}`;

const SKY_VS = `
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `
varying vec3 vDir;
uniform float uTime, uAurora;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = .5; for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= .5; } return v; }
void main(){
  vec3 d = normalize(vDir);
  float e = d.y;
  vec3 zen = vec3(.008, .016, .04), hor = vec3(.05, .085, .13);
  vec3 col = mix(hor, zen, smoothstep(-.02, .55, e));
  // 极光：几道帘幕，底边是青绿，往上褪成酒红；帘上有竖向的丝
  float az = atan(d.z, d.x);
  float t = uTime * .04;
  float a = 0.0; vec3 ac = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float c = .2 + fk * .1 + .07 * sin(az * 2.0 + t * 2.0 + fk * 2.1) + .05 * fbm(vec2(az * 1.7 + fk * 5.0, t));
    float x = (e - c);
    float curtain = smoothstep(-.02, .015, x) * exp(-max(x, 0.0) / (.16 + .08 * fk));
    float rays = pow(fbm(vec2(az * 46.0 + fk * 9.0, t * 3.0 + x * 1.5)), 1.6) * 1.7;
    float span = .35 + .65 * smoothstep(.3, .7, fbm(vec2(az * 2.2 - t * 1.4 + fk * 3.0, fk)));
    float v = curtain * rays * span;
    vec3 c1 = mix(vec3(.10, .80, .58), vec3(.55, .78, .35), fk * .6);
    vec3 c2 = vec3(.55, .14, .34);
    ac += mix(c1, c2, smoothstep(0.0, .16, x)) * v;
    a += v;
  }
  col += ac * (.06 + .24 * uAurora) * smoothstep(-.02, .08, e);
  // 银河：一条斜过天顶的光带，带暗尘与淡淡的酒红、青色；收着亮，像画上去的
  vec3 bn = normalize(vec3(.9, .1, -.25));
  float bd = dot(d, bn);
  vec2 bq = vec2(atan(d.y, d.z) * 3.0, bd * 9.0);
  float dust = fbm(bq * 5.0 + 3.0) * .6 + fbm(bq * 13.0) * .4;
  float lanes = smoothstep(.35, .75, fbm(bq * 4.0 + 11.0));
  float band = exp(-bd * bd / .028) * (.55 + .45 * dust) * (1.0 - .65 * lanes * exp(-bd * bd / .006));
  vec3 mw = mix(vec3(.42, .14, .3), vec3(.95, .84, .66), exp(-bd * bd / .008)) + vec3(.02, .26, .3) * smoothstep(.45, .8, fbm(bq * 1.6 + 7.0));
  col += mw * band * band * .3 * smoothstep(.02, .25, e);
  // 星
  vec2 sp = vec2(az * 140.0, e * 140.0);
  float s = hash(floor(sp));
  float star = step(.995 - band * .006, s) * smoothstep(.5, .1, length(fract(sp) - .5)) * (.6 + .4 * sin(uTime * 2.0 + s * 90.0));
  col += vec3(.85, .88, 1.0) * star * smoothstep(.05, .3, e) * (1.0 - min(a, 1.0) * .6);
  gl_FragColor = vec4(col, 1.0);
}`;

const ICE_VS = `
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ICE_FS = `
varying vec3 vW;
uniform vec3 uCam; uniform float uTime, uGlow, uAurora;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 v = normalize(vW - uCam);
  float fres = pow(1.0 - abs(v.y), 4.0);
  float r = length(vW.xz);
  vec3 col = vec3(.012, .026, .045);
  // 远处映着天边与极光
  col += mix(vec3(.05, .085, .13), vec3(.06, .22, .18), .5 * uAurora) * fres * 1.1;
  // 冰的纹：很淡的裂痕与雪痕
  float n = noise(vW.xz * .35) * .6 + noise(vW.xz * 1.7) * .4;
  col += vec3(.03, .05, .07) * smoothstep(.55, .9, n) * (1.0 - fres);
  // 树的光在冰面上铺开一圈暖
  col += vec3(1.0, .72, .38) * exp(-r * r / 26.0) * uGlow * .22;
  col += vec3(.9, .6, .3) * exp(-r * r / 6.0) * uGlow * .08;
  // 冰面细闪
  vec2 g = floor(vW.xz * 22.0);
  float h = hash(g);
  float tw = step(.993, h) * (.5 + .5 * sin(uTime * 3.0 + h * 80.0)) * smoothstep(30.0, 4.0, r);
  col += vec3(.8, .9, 1.0) * tw * .35;
  // 远处融进雾里
  col = mix(col, vec3(.05, .085, .13), smoothstep(30.0, 110.0, r));
  gl_FragColor = vec4(col, 1.0);
}`;

const STAR_FS = `
varying vec2 vUv; uniform float uStar, uTime;
void main(){
  vec2 p = (vUv - .5) * 2.0;
  float r = length(p), a = atan(p.y, p.x);
  float tips = pow(abs(cos(a * 4.0)), 18.0);           // 八芒
  float tips2 = pow(abs(cos(a * 4.0 + .785)), 30.0) * .5;
  float star = smoothstep(.06 + .5 * (tips + tips2), 0.0, r);
  float glow = exp(-r * 5.0) * .9 + exp(-r * 1.8) * .25;
  float rot = .5 + .5 * sin(a * 8.0 + uTime * .7);
  float edge = smoothstep(1.0, .55, r);                 // 光晕在贴片边缘前衰减到 0，不留方块
  vec3 col = vec3(1.0, .9, .7) * (star * 1.6 + glow * (.45 + .1 * rot)) * edge;
  gl_FragColor = vec4(col * uStar, 1.0);
}`;

/* ---------- 几何 ---------- */
function treeGeometry(n, seed) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const ah = new Float32Array(n), as = new Float32Array(n), az = new Float32Array(n);
  const tiers = 9;
  for (let i = 0; i < n; i++) {
    let h, R, x, y, z, size, c;
    const kind = r();
    if (i < n * .007) {                                   // 挂饰：较大的点
      h = .05 + .85 * (1 - Math.sqrt(r()));
      R = radiusAt(h) * (1 - .25 * ((h * tiers) % 1)) * (.9 + .12 * r());
      size = 4.2 + r() * 2.2;
      const pick = r();
      c = pick < .4 ? [1.0, .36, .22] : [1.0, .76, .36];
    } else {
      h = 1 - Math.sqrt(r());
      h = Math.min(.995, h);
      const f = (h * tiers) % 1;
      R = radiusAt(h) * (1 - .28 * f) * (1 - Math.pow(r(), 3) * .55);
      size = .9 + Math.pow(r(), 2) * 2.2;
      c = kind < .7 ? [1.0, .88, .66] : kind < .86 ? [.8, .87, 1.0] : [1.0, .68, .3];
    }
    const a = r() * Math.PI * 2;
    // 每层的枝梢略往下垂
    const f = (h * tiers) % 1;
    y = h * H - (1 - f) * .25 * (R / radiusAt(h)) * Math.min(1, h * 12) + .15;
    x = Math.cos(a) * R; z = Math.sin(a) * R;
    pos.set([x, y, z], i * 3);
    col.set(c, i * 3);
    ah[i] = h; as[i] = r(); az[i] = size;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aH', new THREE.BufferAttribute(ah, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(as, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(az, 1));
  return g;
}
const helix = t => {
  const h = t * .96, a = t * TURNS * Math.PI * 2;
  const R = radiusAt(h) * 1.08 + .35;
  return [Math.cos(a) * R, h * H + .1, Math.sin(a) * R];
};
function ribbonGeometry(n, seed) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3), at = new Float32Array(n), as = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const [x, y, z] = helix(t);
    const j = .06;
    pos.set([x + (r() - .5) * j, y + (r() - .5) * j, z + (r() - .5) * j], i * 3);
    at[i] = t; as[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(at, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(as, 1));
  return g;
}
function mountains(seed) {
  const r = rng(seed);
  const seg = 240, Rm = 95;
  const pos = [], col = [], idx = [];
  // 两层山：近的矮、暗；远的高、淡
  [[Rm, 9, [.03, .05, .075], [.3, .37, .46]], [Rm + 25, 16, [.04, .065, .1], [.38, .45, .56]]].forEach(([rad, amp, dark, snow], layer) => {
    const base = pos.length / 3;
    let hPrev = 0;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2;
      // 锯齿状的山脊：几层不同频率的折线
      const n = Math.abs(Math.sin(a * 3 + layer)) * .5 + Math.abs(Math.sin(a * 7.3 + 1.2 + layer * 2)) * .3 + r() * .25;
      const h = (hPrev * .35 + n * .65) * amp; hPrev = n;
      pos.push(Math.cos(a) * rad, -1, Math.sin(a) * rad, Math.cos(a) * rad, h, Math.sin(a) * rad);
      col.push(...dark, ...snow.map(v => v * (.6 + .4 * n)));
      if (i < seg) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/* ---------- 场景 ---------- */
export function createIce(host, audio, { onDone, intro = false, sky: lookUp = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // 着色器里写的就是屏幕上的颜色，不再做 sRGB 转换
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.className = 'scene3d';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 400);

  const U = {
    uTime: { value: 0 }, uLit: { value: 0 }, uRib: { value: 0 }, uPix: { value: dpr },
    uAurora: { value: 0 }, uGlow: { value: 0 }, uStar: { value: 0 }, uCam: { value: new THREE.Vector3() },
  };
  // 天
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false,
    uniforms: { uTime: U.uTime, uAurora: U.uAurora },
  }));
  scene.add(sky);
  // 山
  scene.add(new THREE.Mesh(mountains(11), new THREE.MeshBasicMaterial({ vertexColors: true })));
  // 冰面
  const ice = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShaderMaterial({
    vertexShader: ICE_VS, fragmentShader: ICE_FS,
    uniforms: { uTime: U.uTime, uGlow: U.uGlow, uAurora: U.uAurora, uCam: U.uCam },
  }));
  ice.rotation.x = -Math.PI / 2;
  scene.add(ice);

  const pointMat = refl => new THREE.ShaderMaterial({
    vertexShader: POINT_VS, fragmentShader: POINT_FS, transparent: true, depthWrite: false, depthTest: !refl,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uLit: U.uLit, uPix: U.uPix, uRefl: { value: refl ? .32 : 0 }, uDim: { value: .13 } },
  });
  const tg = treeGeometry(30000, 3);
  const tree = new THREE.Points(tg, pointMat(false));
  const treeR = new THREE.Points(tg, pointMat(true));
  treeR.scale.y = -1;
  const ribMat = refl => new THREE.ShaderMaterial({
    vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, depthTest: !refl,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uRib: U.uRib, uPix: U.uPix, uRefl: { value: refl ? .3 : 0 } },
  });
  const rg = ribbonGeometry(5200, 5);
  const ribbon = new THREE.Points(rg, ribMat(false));
  const ribbonR = new THREE.Points(rg, ribMat(true));
  ribbonR.scale.y = -1;
  treeR.renderOrder = ribbonR.renderOrder = 1;
  scene.add(treeR, ribbonR, tree, ribbon);

  // 顶星（总是面向镜头）
  const starMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: STAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uStar: U.uStar, uTime: U.uTime },
  });
  const star = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), starMat);
  star.position.set(0, H + .45, 0);
  scene.add(star);

  // 雪
  const SN = 1400, sr = rng(9);
  const snowPos = new Float32Array(SN * 3), snowSeed = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { snowPos.set([(sr() - .5) * 50, sr() * 22, (sr() - .5) * 50], i * 3); snowSeed[i] = sr(); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 1));
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({
    vertexShader: `attribute float aSeed; uniform float uTime, uPix; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime * (.5 + aSeed * .5), 22.0);
        p.x += sin(uTime * .4 + aSeed * 30.0) * .6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = .35 + .4 * aSeed;
        gl_PointSize = uPix * (1.0 + aSeed * 1.8) * (18.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(vec3(.8, .86, 1.0) * vA * (1.0 - d * d), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPix: U.uPix },
  }));
  scene.add(snow);

  // 辉光
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .7, .5, .42);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    // 竖屏时退远一点，让整棵树放得下
    camera.userData.dist = 19 + Math.max(0, (.75 - camera.aspect)) * 14;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  /* ---------- 交互：绕树画圈 ---------- */
  // 阶段：sky（仰望星空、连星座）→ descend（镜头低头看向湖上的树）→ tree（画光带）
  let phase = lookUp ? 'sky' : 'tree', descendT = 0, pressed = false;
  const cons = lookUp ? createConstellations(host, audio, { onComplete: () => { phase = 'descend'; descendT = U.uTime.value; } }) : null;
  let rib = 0, ribShown = 0, done = false, doneT = 0, lastAng = null, idle = 0, noteCursor = 0;
  const v3 = new THREE.Vector3();
  function headScreen() {
    const [x, y, z] = helix(Math.min(1, ribShown));
    v3.set(0, y, 0).project(camera);
    return [(v3.x * .5 + .5) * innerWidth, (-v3.y * .5 + .5) * innerHeight];
  }
  let last = null;
  function onDown(e) { audio.unlock(); pressed = true; last = [e.clientX, e.clientY]; lastAng = null; idle = 0; if (phase === 'sky') cons.pointer(e.clientX, e.clientY, true); }
  function onMove(e) {
    if (phase === 'sky') { if (pressed) cons.pointer(e.clientX, e.clientY, true); return; }
    if (!last || done || phase !== 'tree') return;
    const [cx, cy] = headScreen();
    const ang = Math.atan2(e.clientY - cy, e.clientX - cx);
    let gain = 0;
    if (lastAng !== null) {
      let d = ang - lastAng;
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      gain += Math.abs(d) / (Math.PI * 2 * 4.2);          // 绕约四圈画完
    }
    gain += Math.hypot(e.clientX - last[0], e.clientY - last[1]) / (innerHeight * 9);   // 随手乱划也会慢慢往上
    lastAng = ang; last = [e.clientX, e.clientY];
    rib = Math.min(1, rib + gain); idle = 0;
    // 每升一小段拨一个音，音高沿和弦往上走
    while (noteCursor < Math.floor(rib * 28)) { audio.pluck(noteCursor % 7, .42 + .2 * (noteCursor / 28), 0); noteCursor++; }
  }
  function onUp(e) { last = null; pressed = false; audio.unlock(); if (cons) cons.pointer(e.clientX, e.clientY, false); }
  const el = renderer.domElement;
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.style.touchAction = 'none';

  let t0 = performance.now(), raf = 0, orbit = .3, born = performance.now() / 1000, fps = { n: 0, acc: 0, val: 0 };
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - t0) / 1000); t0 = ms;
    const t = ms / 1000;
    idle += dt;
    U.uTime.value = t;
    ribShown += (rib - ribShown) * (1 - Math.exp(-dt * 6));
    U.uRib.value = ribShown;
    U.uLit.value += (ribShown * 1.03 - U.uLit.value) * (1 - Math.exp(-dt * 3));
    U.uGlow.value = .25 + U.uLit.value * .9 + U.uStar.value * .4;
    if (!done && rib >= 1) { done = true; doneT = t; audio.swell(); audio.setLevel && audio.setLevel(3); }
    if (done) {
      const k = Math.min(1, (t - doneT) / 2.5);
      U.uStar.value = k * k * (3 - 2 * k);
      U.uAurora.value = Math.min(1, U.uAurora.value + dt / 5);
      if (onDone && t - doneT > 5) { const f = onDone; onDone = null; v3.copy(star.position).project(camera); f([(v3.x * .5 + .5) * innerWidth, (-v3.y * .5 + .5) * innerHeight]); }
    } else {
      U.uAurora.value = .15 + ribShown * .5;
    }
    // 镜头：缓慢绕树，完成后慢慢升高、退远
    orbit += dt * (phase === 'sky' ? .012 : .05 + (done ? .03 : 0));
    if (cons && cons.active) cons.frame(dt, t);
    let tilt = 0;
    if (phase === 'sky') tilt = 1;
    else if (phase === 'descend') { const u = Math.min(1, (t - descendT) / 5.5); tilt = 1 - u * u * (3 - 2 * u); if (u >= 1) { phase = 'tree'; idle = 0; } }
    const lift = done ? Math.min(1, (t - doneT) / 8) : 0;
    // 开场：从远处推近（门刚打开时）
    const ip = intro && !lookUp ? Math.min(1, (t - born) / 6) : 1, ie = 1 - Math.pow(1 - ip, 3);
    const dist = camera.userData.dist + lift * 4 + (1 - ie) * 16;
    camera.position.set(Math.sin(orbit) * dist, 2.4 + lift * 3.5, Math.cos(orbit) * dist);
    // 仰望：视线从看树抬高约 58°
    const ty = 4.6 + lift * .8, fx = -camera.position.x, fz = -camera.position.z, fl = Math.hypot(fx, fz);
    const pitch = Math.atan2(ty - camera.position.y, fl) + tilt * 1.01;
    camera.lookAt(camera.position.x + fx / fl * Math.cos(pitch) * 30, camera.position.y + Math.sin(pitch) * 30, camera.position.z + fz / fl * Math.cos(pitch) * 30);
    U.uCam.value.copy(camera.position);
    composer.render();
    fps.acc += dt; fps.n++; if (fps.acc > .5) { fps.val = fps.n / fps.acc; fps.acc = 0; fps.n = 0; }
  }
  raf = requestAnimationFrame(frame);

  return {
    canvas: renderer.domElement,
    get fps() { return fps.val; },
    get progress() { return rib; },
    /** 调试：直接推进光带 */
    advance(x) { if (phase === 'tree') rib = Math.min(1, rib + x); },
    get phase() { return phase; },
    skipSky() { if (cons) cons.autoplay(); },
    dispose() {
      cancelAnimationFrame(raf); removeEventListener('resize', resize); if (cons) cons.dispose();
      renderer.dispose(); el.remove();
    },
  };
}
