// 材质：木头、黄铜、雪（粉雪/湿雪）、玻璃、天幕。全部程序生成，不用外部贴图。
import * as THREE from 'three';
import { STAINED_GLSL } from './stained.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** 木纹贴图：沿 v 方向的年轮纹，带一点扭动和暗色的细纹 */
export function woodTexture(base = [92, 60, 38], seed = 3) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d'), r = rng(seed);
  const img = g.createImageData(c.width, c.height), d = img.data;
  const waves = [...Array(6)].map(() => [r() * 6.28, .5 + r() * 2.5, r() * 6]);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    let w = 0; waves.forEach(([p, f, a]) => { w += Math.sin(y * .012 * f + p) * a; });
    const ring = Math.sin((x + w) * .22 + Math.sin(y * .02) * 1.5);
    const fine = Math.sin((x + w * .5) * 1.7) * .5 + .5;
    const k = .78 + ring * .1 - fine * .06 + (r() - .5) * .04;
    const i = (y * c.width + x) * 4;
    d[i] = base[0] * k; d[i + 1] = base[1] * k; d[i + 2] = base[2] * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 拼起来的木板（业主 2026-12-09：窗台的木纹太规律，不像木头）：几块宽窄不一的板，每块深浅、纹路走向不同；
//   木纹是被噪声扭弯的年轮线，粗细疏密不一，有木节（纹路绕着它走），板与板之间一道暗缝，有的板中间有一道接头。纹路沿贴图的横向
export function plankTexture(base = [96, 64, 42], seed = 11, W = 512, H = 256, planks = 7) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(seed);
  const img = g.createImageData(W, H), d = img.data;
  const G = 64, grid = [...Array((G + 1) * (G + 1))].map(() => r());
  const vn = (x, y) => { x = ((x % G) + G) % G; y = ((y % G) + G) % G; const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = grid[j * (G + 1) + i], b = grid[j * (G + 1) + i + 1], cc = grid[(j + 1) * (G + 1) + i], dd = grid[(j + 1) * (G + 1) + i + 1];
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v; };
  const fbm = (x, y) => vn(x, y) * .5 + vn(x * 2.1 + 5, y * 2.1) * .25 + vn(x * 4.3, y * 4.3 + 9) * .125;
  // 板宽：随机，但总和正好是贴图高（上下接得上）
  let ws = [...Array(planks)].map(() => .6 + r() * .8); const sum = ws.reduce((a, b) => a + b); ws = ws.map(w => w / sum * H);
  const S = W / 1024, P = []; let y0 = 0;
  ws.forEach(w => { P.push({ y0, y1: y0 + w, tone: .82 + r() * .3, hue: r() - .5, freq: .25 + r() * .25, off: r() * 100, slope: (r() - .5) * .04, seam: r() < .6 ? r() * W : -1,
    knots: [...Array(r() < .7 ? 1 + (r() < .3) : 0)].map(() => ({ x: r() * W, y: y0 + w * (.25 + r() * .5), r: (6 + r() * 10) * S })) }); y0 += w; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = P.find(q => y < q.y1) || P[P.length - 1];
    let yy = y - p.y0 + x * p.slope;
    let ring = 0, kd = 0;
    for (const k of p.knots) { const dx = (x - k.x) * .35, dy = y - k.y, dist = Math.hypot(dx, dy); const f = Math.exp(-dist / (k.r * 3)); yy += Math.sign(dy || 1) * k.r * 2.2 * f; if (dist < k.r) kd = Math.max(kd, 1 - dist / k.r); }
    const X = x / S, Y = y / S; const warp = (fbm(X * .006 + p.off, Y * .05) * 40 + fbm(X * .02, Y * .2 + p.off) * 6) * S;
    const t = (yy + warp) * p.freq / S, line = Math.pow(Math.abs(Math.sin(t)), 6 + 10 * vn(X * .01 + p.off, Y * .1));
    const streak = fbm(X * .003 + p.off, Y * .4) - .5;
    let k = p.tone * (1 - line * .22 + streak * .22 + (vn(X * .9, Y * .9) - .5) * .05) * (1 - kd * .55);
    const edge = Math.min(y - p.y0, p.y1 - y), seamX = p.seam >= 0 ? Math.abs(x - p.seam) : 99;
    if (edge < 1) k *= .45; else if (edge < 2) k *= .8;
    if (seamX < 1) k *= .5;
    const i = (y * W + x) * 4;
    d[i] = base[0] * k * (1 + p.hue * .12); d[i + 1] = base[1] * k; d[i + 2] = base[2] * k * (1 - p.hue * .12); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export const wood = (base, seed, rough = .62) => new THREE.MeshStandardMaterial({ map: woodTexture(base, seed), roughness: rough, metalness: 0 });
export const lacquer = (color, rough = .45) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: true });
export const brass = () => new THREE.MeshStandardMaterial({ color: 0xc89a52, roughness: .32, metalness: .85 });

/**
 * 雪：可以逐顶点给“湿度” aWet（0 粉雪 … 1 湿雪）。
 * 粉雪：象牙白、粗糙，被太阳晒到时表面有细碎的闪点；湿雪：灰一些、暗一些、半光泽，边缘带融水的亮。
 */
export function snowMaterial({ wetAttr = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .92, metalness: 0 });
  m.userData.uniforms = { uSun: { value: 0 }, uTime: { value: 0 } };
  m.userData.wetAttr = wetAttr;
  m.customProgramCacheKey = () => `snow|${wetAttr}`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${wetAttr ? 'attribute float aWet;' : ''}\nvarying float vWet; varying vec3 vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWet = ${wetAttr ? 'aWet' : '0.0'}; vWP = (modelMatrix * vec4(position,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSun; uniform float uTime; varying float vWet; varying vec3 vWP;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = h3(floor(vWP * 260.0));
        diffuseColor.rgb *= .96 + grain * .05;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .49, .56) * (.9 + grain * .15), vWet * .9);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .2, vWet);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float sp = step(.9965, h3(floor(vWP * 150.0) + floor(uTime * 1.5) * .01));
        totalEmissiveRadiance += vec3(1.0, .97, .9) * sp * uSun * (1.0 - vWet) * 1.6;`);
  };
  return m;
}

/* ---------------- 羊毛毡与针织（第 4 关） ----------------
 * 一种材质三种用法：
 *  fluff  蓬松的羊毛（雪）：大团的起伏 + 细纤维
 *  knit   针织面（地面）：一行行 V 字针脚
 *  yarn   毛线球：几组不同方向缠绕的线
 * 湿度 aWet 在这里是“结毡程度”：纤维变平、变密、变暗，带一点光泽——结了毡就不会再散开流动。
 * 细节全部用屏幕导数做凹凸，不需要 UV；离远了自动淡掉，避免闪烁。
 */
const FELT_COMMON = `
  float fh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float fn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x), mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x), mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x), f.y), f.z); }
  // 针脚：每格两片斜着的叶形，拼成 V
  float knitH(vec2 q){ float a = fract(q.x) * 2.0 - 1.0; float b = fract(q.y + abs(a) * .55);
    return sin(3.14159 * b) * smoothstep(.0, .28, abs(a)) * (1.0 - a * a * .35); }
`;
export function feltMaterial({ color = 0xf1ece2, wetAttr = false, fluff = 0, knit = 0, yarn = 0, bump = 1, sheen = 1 } = {}) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, metalness: 0, sheen, sheenRoughness: .62, sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), .45) });
  m.userData.uniforms = { uSun: { value: 0 }, uTime: { value: 0 } };
  m.userData.felt = true;
  // three.js 按 onBeforeCompile 的源码缓存着色器：不同参数必须给不同的键，否则都会用第一个编译出来的版本
  m.customProgramCacheKey = () => `felt|${wetAttr}|${fluff}|${knit}|${yarn}|${bump}`;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${wetAttr ? 'attribute float aWet;' : ''}\nvarying float vWet; varying vec3 vWP; varying vec3 vOP; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWet = ${wetAttr ? 'aWet' : '0.0'}; vWP = (modelMatrix * vec4(position,1.0)).xyz; vOP = position; vWN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vWet; varying vec3 vWP; varying vec3 vOP; varying vec3 vWN;\n${FELT_COMMON}
        float feltH(out float tint){
          float w = clamp(vWet, 0.0, 1.0);
          float px = length(fwidth(vWP));
          float fibAmp = smoothstep(.006, .0012, px) * (1.0 - .75 * w);
          vec3 p = vWP;
          float fib = fn(p * vec3(150.0, 60.0, 150.0)) * .55 + fn(p * 95.0 + 7.0) * .45;
          float h = (fib - .5) * .0012 * fibAmp;
          tint = .9 + .16 * fib * fibAmp;
          ${fluff ? `float lump = fn(p * 18.0) * .55 + fn(p * 47.0) * .45; h += (lump - .5) * ${(0.014 * fluff).toFixed(4)} * (1.0 - .8 * w) * smoothstep(.03, .004, px); tint *= .88 + .2 * lump;` : ''}
          ${knit ? `vec3 an = abs(vWN); vec2 kq = an.y > .6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
            float kh = knitH(kq * vec2(${(90 * knit).toFixed(1)}, ${(70 * knit).toFixed(1)})); float kf = smoothstep(.012, .003, px);
            h += kh * .0016 * kf; tint *= mix(1.0, .78 + .3 * kh, kf);` : ''}
          ${yarn ? `vec3 q = normalize(vOP); vec3 aq = abs(q); float s = aq.x > aq.y && aq.x > aq.z ? q.y + q.z * .3 : (aq.y > aq.z ? q.z + q.x * .3 : q.x + q.y * .3);
            float yb = sin(s * 30.0) * .5 + .5; yb = smoothstep(.1, .9, yb); h += yb * .009; tint *= .55 + .5 * yb;` : ''}
          return h * ${bump.toFixed(2)};
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fTint; float fH = feltH(fTint);
        diffuseColor.rgb *= fTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.6, .69, .84), clamp(vWet, 0.0, 1.0) * .9);`)   // 湿雪：发灰发蓝，像吸饱了水
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .32, clamp(vWet, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec3 grad = sign(det) * (dFdx(fH) * r1 + dFdy(fH) * r2); normal = normalize(abs(det) * normal - grad); }`)
      // 绒边：毛毡的轮廓总有一圈被光透亮的细毛（结了毡的地方弱一些）
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
          totalEmissiveRadiance += diffuseColor.rgb * rim * .28 * (1.0 - .6 * clamp(vWet, 0.0, 1.0)); }`)
      // 晒黏的雪要一眼看得出：绒光（sheen）在暖光下会把颜色冲白，只调底色不够，在最后的出光上整体压暗、偏一点湿冷的灰蓝
      .replace('#include <opaque_fragment>', `outgoingLight *= mix(vec3(1.0), vec3(.62, .66, .74), clamp(vWet, 0.0, 1.0));
        #include <opaque_fragment>`);
  };
  return m;
}

/** 把现有材质换成毡（缓存，原件保留）：漆木 → 同色毛毡，雪 → 羊毛，发光的窗不动 */
const feltCache = new WeakMap();
export function toFelt(mat) {
  if (!mat || mat.userData?.felt || !mat.isMeshStandardMaterial) return mat;
  if (feltCache.has(mat)) return feltCache.get(mat);
  let f;
  const lit = mat.emissive && mat.emissive.getHex() !== 0; // 会发光的（窗）保持原样
  if (lit || mat.transparent) f = mat;
  else if (mat.userData.uniforms && mat.userData.uniforms.uSun) f = feltMaterial({ color: 0xf2eee6, fluff: 1, wetAttr: !!mat.userData.wetAttr });
  else if (mat.metalness > .5) f = mat; // 黄铜之类保持原样
  else f = feltMaterial({ color: mat.map ? 0x7a5236 : mat.color.getHex() });
  if (f !== mat) { f.side = mat.side; f.flatShading = false; }
  feltCache.set(mat, f);
  return f;
}

/** 玻璃球：不做实时折射（手机太贵），用菲涅耳边缘、假的窗户反光、灯的高光；冷 → 霜花，暖 → 雾和水珠 */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uT: { value: 0 }, uTime: { value: 0 }, uLamp: { value: new THREE.Vector3(1, 1, 0) }, uLampWarm: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vWP; varying vec3 vLP;
      void main(){ vN = normalize(mat3(modelMatrix) * normal); vWP = (modelMatrix * vec4(position,1.0)).xyz; vLP = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWP,1.0); }`,
    fragmentShader: `uniform float uT, uTime, uLampWarm; uniform vec3 uLamp; varying vec3 vN; varying vec3 vWP; varying vec3 vLP;
      ${STAINED_GLSL}
      float fbm(vec2 p){ float v=0.0,a=.5; for(int i=0;i<5;i++){ v+=a*n2(p); p*=2.07; a*=.5; } return v; }
      void main(){
        vec3 V = normalize(cameraPosition - vWP), N = normalize(vN);
        float ndv = max(dot(N, V), 0.0);
        float fres = pow(1.0 - ndv, 3.0);
        vec3 Rf = reflect(-V, N);
        // 身后那扇窗的反光：一个柔和的竖长方块，中间有窗棂
        float win = smoothstep(.42, .30, abs(Rf.x + .1)) * smoothstep(-.05, .15, Rf.y) * smoothstep(.75, .5, Rf.y) * step(Rf.z, -.2);
        win *= .55 + .45 * step(.035, abs(Rf.x + .1)) * step(.04, abs(Rf.y - .38));
        vec3 col = vec3(.55, .65, .85) * win * .35;
        // 灯的高光
        vec3 L = normalize(uLamp - vWP);
        float spec = pow(max(dot(Rf, L), 0.0), 160.0);
        col += mix(vec3(.75,.85,1.0), vec3(1.0,.8,.5), uLampWarm) * spec * 1.6;
        float a = fres * .32 + win * .18 + spec * .9;
        col += vec3(.7,.8,.95) * fres * .25;
        // 冷：霜花从玻璃下半圈和边缘长出来
        vec2 uv = vec2(atan(vLP.x, vLP.z) * 1.6, vLP.y * 2.4);
        float fr = fbm(uv * 3.0) * .7 + fbm(uv * 11.0) * .3;
        float edge = smoothstep(.15, .9, fres * 1.4 + (-vLP.y * .5 + .2));
        // 业主：一变冷玻璃边上就要看得出起霜（原来要冷透了才有）——刚转冷就从边缘长出一圈，越冷越往里
        float cold = clamp(-uT * 1.6, 0.0, 1.0);
        float frost = smoothstep(.35, .62, fr * edge + cold * .5 - .22) * cold;
        float veins = smoothstep(.48, .5, fbm(uv * 7.0)) * frost;
        col = mix(col, vec3(.88,.93,1.0), frost * .75); a = max(a, frost * .62 + veins * .2);
        // 暖：雾气，加上会慢慢滑下的水珠
        float mist = max(uT, 0.0) * smoothstep(.0, .6, fres + .25) * .22;
        vec2 dc = vec2(uv.x * 9.0, uv.y * 9.0 + uTime * .05 * h(floor(uv * 9.0)));
        float drop = smoothstep(.12, .05, length(fract(dc) - .5)) * step(.82, h(floor(dc))) * max(uT, 0.0);
        col = mix(col, vec3(.9,.92,.95), mist); col += vec3(1.0) * drop * .35; a = max(a, mist + drop * .3);
        gl_FragColor = vec4(col, clamp(a, 0.0, .95));
      }`,
  });
}

/**
 * 球后壁的彩绘天幕（老式雪景球里真有这种画片）。日月的位置跟着灯笼的方向。
 * uSun：日月在天幕上的方向（xy，设计里的“上”为 +y）；uDay：0 夜 … 1 昼；uWarm：-1 冷 … 1 暖
 */
export function backdropMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: new THREE.Vector2(0, 1) }, uDay: { value: .6 }, uWarm: { value: 0 }, uUp: { value: 1 }, uTime: { value: 0 }, uKnit: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec2 uSun; uniform float uDay, uWarm, uUp, uTime, uKnit; varying vec3 vP;
      ${FELT_COMMON}
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 d = normalize(vP);
        float y = d.y;
        vec3 dayTop = mix(vec3(.52,.62,.74), vec3(.62,.66,.72), max(uWarm,0.0));
        vec3 dayLow = mix(vec3(.86,.84,.80), vec3(.96,.84,.66), max(uWarm,0.0));
        vec3 nightTop = vec3(.035,.05,.10), nightLow = vec3(.10,.12,.20);
        vec3 col = mix(mix(nightLow, nightTop, smoothstep(-.3,.9,y)), mix(dayLow, dayTop, smoothstep(-.3,.9,y)), uDay);
        // 日 / 月：画在天幕上、灯的方向
        vec3 sd = normalize(vec3(uSun.x, uSun.y, -.55));
        float a = dot(d, sd);
        vec3 disc = uWarm > 0.0 ? vec3(1.0,.86,.55) : vec3(.86,.9,1.0);
        col += disc * smoothstep(.9965, .9985, a) * uUp * .9;
        col += disc * pow(max(a,0.0), 40.0) * uUp * (.25 + .2 * max(uWarm,0.0));
        // 星：夜里出现（印刷品一样的颗粒）
        vec2 sp = vec2(atan(d.x, -d.z), y) * 90.0;
        float st = step(.992, h(floor(sp))) * (1.0 - uDay) * smoothstep(-.1, .3, y);
        col += vec3(.9,.92,1.0) * st * (.6 + .4 * sin(uTime * 2.0 + h(floor(sp)) * 40.0));
        // 冷夜里很淡的光带
        float band = smoothstep(.0, .5, n2(vec2(d.x * 2.0 + uTime * .02, y * 6.0))) * smoothstep(.2,.6,y) * smoothstep(.95,.6,y);
        col += vec3(.25,.6,.5) * band * max(-uWarm, 0.0) * (1.0 - uDay) * .18;
        // 纸张颗粒和轻微的分色
        float paper = n2(vP.xy * 120.0) * .05 + n2(vP.yz * 40.0) * .04;
        // 业主（2026-12-09 精致化）：分色原来只有 18 级，太阳周围一圈圈很明显的色带；级数加倍，颗粒照旧（还是印刷品的质感，只是看不出一道道圈）
        col = floor(col * 40.0 + paper * 10.0) / 40.0 * .96 + paper * .3;
        // 第 4 关：天幕是一块织出来的布（针脚 + 一点毛绒），日月是缝上去的
        if (uKnit > 0.0) {
          vec2 kq = vec2(atan(d.x, -d.z) * 46.0, d.y * 40.0);
          float kh = knitH(kq), fz = fn(vP * 90.0);
          col *= mix(1.0, (.86 + .2 * kh) * (.95 + .1 * fz), uKnit);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
