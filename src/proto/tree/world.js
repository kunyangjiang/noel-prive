// 大树原型 · 场景：雪原、冰湖、远山、夜空、薄雾、对岸的村庄、前景的小鹿、灯笼工艺的圣诞树。
// 一个参数 L（0→1）描述"世界被这棵树点亮"的全过程：
//   fill  树里的光从下往上灌满（云母透光）
//   proj  镂空把旅程的剪影投到雪原、雾和远山上
//   color 颜色第一次出现：从树顶往下，玻璃一层层亮
//   wave  一圈光从树脚出发，扫过冰面（冻在冰里的光点亮起）、雪原、对岸，直到远山被照暖
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { frondAtlas, projectionCookie, figureSprite, FIG, CELL_W, CELL_H, COLS, ROWS } from './art.js';

export const TREE_H = 30;           // 树（不含星）高
const FOLIAGE0 = 2.9, FOLIAGE1 = 29.2, R0 = 10.6;
const CORE = new THREE.Vector3(0, 9, 0);
const LAKE_R = 90;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// 树的外轮廓：底部略收、腰部饱满、上部微凹、梢部细长 —— 不是规则圆锥
export function radiusAt(h) {             // h: 0..1（叶冠底到顶）
  const base = Math.pow(1 - h, 1.08);
  const waist = 1 + .1 * Math.sin(h * Math.PI * 1.1) - .12 * ss(.0, .08, .08 - h);
  const concave = 1 - .1 * Math.sin(Math.PI * Math.min(1, h * 1.25)) * ss(.35, .7, h);
  return R0 * base * waist * concave;
}

// ?opt=0：关掉不影响画面的性能优化（用来逐像素对比、在手机上比较前后帧率）
export const OPT = new URLSearchParams(location.search).get('opt') !== '0';
const GLSL = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = .5; for (int i = 0; i < 5; i++){ v += a * n2(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
`;
// 从树心投出去的画片：返回 (颜色.rgb, 光强)
const DEER = `
uniform sampler2D uDeerTex; uniform vec3 uDeer; uniform float uFill;
// 底座里的灯（低、近）把冰上那只小鹿投成一只巨大的影子
float deerShadeFrom(vec3 P, vec3 Lp){
  vec3 n = normalize(vec3(uDeer.x - Lp.x, 0.0, uDeer.z - Lp.z));
  vec3 dir = Lp - P; float den = dot(dir, n); if (abs(den) < 1e-4) return 0.0;
  float t = dot(uDeer - P, n) / den; if (t <= 0.0 || t >= 1.0) return 0.0;
  vec3 X = P + dir * t; vec3 tg = vec3(-n.z, 0.0, n.x);
  vec2 uv = vec2(dot(X - uDeer, tg) / 2.0 + .5, (X.y - uDeer.y) / 2.0 + .5);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  return texture2D(uDeerTex, uv).a;
}
float deerShade(vec3 P){ return deerShadeFrom(P, vec3(0.0, 3.0, 0.0)); }
vec3 plinthLight(vec3 P){
  float d = length(P.xz);
  return vec3(1.0,.52,.22) * uFill * .6 / (1.0 + pow(d / 34.0, 2.0)) * (1.0 - .94 * deerShade(P));
}
`;
const COOKIE = `
uniform sampler2D uCookie; uniform float uRot, uProj, uColor;
vec4 cookieAt(vec3 p, float vOverride){
  vec3 d = p - vec3(0.0, 9.0, 0.0);
  float az = atan(d.z, d.x) / 6.2831853 + .5 + uRot;
  float el = degrees(atan(d.y, length(d.xz)));
  float v = vOverride >= 0.0 ? vOverride : clamp((35.0 - el) / 110.0, 0.0, 1.0);
  return texture2D(uCookie, vec2(az, 1.0 - v));
}
vec3 cookieLight(vec4 c){
  vec3 warm = vec3(1.0, .66, .34);
  vec3 tint = mix(warm, c.rgb * vec3(1.0, .9, .85) * 1.25, uColor * (1.0 - step(.98, min(c.r, min(c.g, c.b)))));
  return tint * c.a;
}
`;

export function buildWorld(renderer, { quality = 2, form = 'T02', peaks = false } = {}) {
  const scene = new THREE.Scene();
  const U = {
    uTime: { value: 0 }, uGrowY: { value: 200 }, uFillY: { value: -3 }, uFill: { value: 0 }, uColorY: { value: 40 }, uColor: { value: 0 },
    uProj: { value: 0 }, uWave: { value: 0 }, uSky: { value: 0 }, uRot: { value: 0 },
    uCookie: { value: null }, uCam: { value: new THREE.Vector3() },
    uDeerTex: { value: null }, uDeer: { value: new THREE.Vector3(-5.4, .78, 21.5) },
    // 神迹版（原型 B 第二版）用到的，默认全关：心跳光带、冰下的根、云、黎明
    uBeat: { value: new THREE.Vector3(-50, 0, 3) }, uRootTex: { value: null }, uRoot: { value: new THREE.Vector2(0, 0) },
    uCloudLit: { value: 0 }, uCloudHole: { value: 0 }, uDawn: { value: 0 }, uStarBoost: { value: 0 },
    uGlow: { value: 1 }, uWakeY: { value: 999 },   // uWakeY：这个高度以下的枝已"醒"成金色；以上还是暗的铁色、不发光（默认全醒）
    uMistAz: { value: 9 }, uMistV: { value: 3 }, uMistK: { value: .3 },   // 雾的纹理（默认 = 原型 A/B 的样子）   // 树体自发光的总亮度（神迹版按段落控制曝光；默认 1 不改变原型 A/B）
  };
  const cookieTex = new THREE.CanvasTexture(projectionCookie(quality >= 2 ? 2048 : 1024, quality >= 2 ? 512 : 256));
  cookieTex.wrapS = THREE.RepeatWrapping; cookieTex.colorSpace = THREE.NoColorSpace; cookieTex.needsUpdate = true;
  U.uCookie.value = cookieTex;

  /* ---------- 环境贴图：夜空 + 雪地 + 远近的暖光点（让黄铜有东西可反射） ---------- */
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: {},
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vD; ${GLSL}
      void main(){ float e = vD.y;
        vec3 c = mix(vec3(.10,.12,.17), vec3(.012,.02,.045), smoothstep(0.0,.6,e));
        c = mix(c, vec3(.22,.24,.30), smoothstep(0.0,-.25,e));            // 雪地
        c += vec3(.5,.62,.85) * pow(max(0.0, dot(vD, normalize(vec3(-.55,.55,-.6)))), 60.0) * 3.0;   // 月
        // 散落的暖光（别的枝叶里透出的光）
        vec2 q = vec2(atan(vD.z, vD.x) * 4.0, vD.y * 7.0);
        float sp = smoothstep(.93, 1.0, n2(q * 3.1)) * smoothstep(-.4, .1, e) * smoothstep(.7, .2, e);
        c += vec3(1.0,.6,.28) * sp * 3.2 + vec3(.5,.28,.12) * smoothstep(.35, .0, abs(e - .05)) * .35;
        gl_FragColor = vec4(c, 1.0); }`,
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(envScene, .02).texture;

  /* ---------- 天空 ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uCam; uniform float uSky, uTime, uWave, uCloudLit, uCloudHole, uDawn, uStarBoost; ${GLSL}
      void main(){
        vec3 d = normalize(vW - uCam); float e = d.y;
        vec3 zen = vec3(.006,.012,.034), hor = vec3(.045,.07,.115);
        vec3 c = mix(hor, zen, pow(smoothstep(-.02, .75, e), .7));
        // 星：两层，细的密、亮的稀
        vec2 sp = vec2(atan(d.z, d.x) * 180.0, asin(clamp(e,-1.0,1.0)) * 180.0);
        float s1 = step(.9965, h21(floor(sp))) * (.5 + .5 * sin(uTime * (1.5 + h21(floor(sp) + 3.0) * 3.0) + h21(floor(sp)) * 40.0));
        float s2 = step(.9992, h21(floor(sp * .5) + 7.0));
        // 树正上方：云被推开的圆洞（洞里的星更密）
        vec3 hd = normalize(vec3(0.0, 260.0, 0.0) - uCam); float hang = acos(clamp(dot(d, hd), -1.0, 1.0));
        float inHole = uCloudHole > .001 ? smoothstep(uCloudHole, uCloudHole * .6, hang) : 0.0;
        float s3 = step(.9975, h21(floor(sp * 1.7) + 11.0)) * uStarBoost * (.4 + .6 * inHole);
        c += vec3(.75,.82,1.0) * (s1 * .5 + s2 * 1.1 + s3 * .9) * smoothstep(.02, .2, e) * (1.0 + .5 * uSky);
        // 月亮和月晕
        vec3 md = normalize(vec3(-.55,.55,-.6)); float mm = dot(d, md);
        c += vec3(.55,.62,.8) * smoothstep(.99978, .99988, mm) * .55 + vec3(.1,.13,.2) * pow(max(0.0, mm), 80.0) * .3;   // 月亮压到星之下：小、不过曝
        // 高处很淡的云
        float cl = fbm(vec2(atan(d.z, d.x) * 3.0, e * 9.0) + uTime * .004);
        c = mix(c, c * 1.4 + vec3(.012,.016,.028), smoothstep(.55, .8, cl) * smoothstep(.05, .3, e) * .6 * (1.0 - inHole));
        // 低云层：平时几乎看不见；第 3 次心跳时被树从下面照亮，然后被推开
        if (uCloudLit > .001 || uCloudHole > .001) {
          vec2 cp2 = d.xz / max(d.y, .06) * 1.6 + vec2(uTime * .01, 0.0);
          float deck = smoothstep(.5, .75, fbm(cp2 * .7)) * smoothstep(.04, .18, e) * smoothstep(.95, .5, e);
          deck *= 1.0 - inHole;
          float under = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-uCam.x, 0.0, -uCam.z)))), 2.0);
          c = mix(c, vec3(.02,.025,.04), deck * .5 * uCloudLit);
          c += vec3(1.0,.5,.22) * deck * uCloudLit * (.08 + .22 * under);
          // 洞的边缘被照亮的一圈
          c += vec3(1.0,.6,.3) * smoothstep(.08, 0.0, abs(hang - uCloudHole)) * .06 * step(.001, uCloudHole) * smoothstep(.05, .3, e);
        }
        // 被树照暖的天：树的方向一圈暖晕，越到后面越大
        vec3 td = normalize(vec3(0.0, 16.0, 0.0) - uCam); float tt = max(0.0, dot(d, td));
        c += vec3(1.0,.55,.24) * (pow(tt, 40.0) * .07 + pow(tt, 8.0) * .015) * uSky;
        c += vec3(.9,.5,.25) * .035 * uSky * smoothstep(.25, 0.0, e) * smoothstep(-.05, .02, e);   // 地平线被照暖
        // 光圈扫到天边之后：远山上方升起一道很淡的金色光幕（竖向的丝，慢慢飘）
        float veil = smoothstep(.02, .12, e) * smoothstep(.42, .14, e) * smoothstep(.45, .8, fbm(vec2(atan(d.z, d.x) * 7.0 + uTime * .02, e * 2.0)));
        float streak = .6 + .4 * n2(vec2(atan(d.z, d.x) * 140.0, uTime * .1));
        c += vec3(1.0,.66,.36) * veil * streak * .09 * smoothstep(170.0, 250.0, uWave);
        // 不可能的黎明：头顶仍是星夜，四周地平线一圈同时泛起金红
        c += (vec3(1.0,.42,.16) * smoothstep(.2, .0, e) * .22 + vec3(1.0,.7,.4) * smoothstep(.07, .0, e) * .18) * smoothstep(-.06, .0, e) * uDawn;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -10; scene.add(sky);

  /* ---------- 远山：两圈山脊，月光下的雪坡，最后被树照出一层暖色 ---------- */
  function ridge(seed, dist, hMin, hMax, n = 360) {
    const R = rng(seed), ph = [R() * 9, R() * 9, R() * 9, R() * 9];
    const pos = [], idx = [], rows = peaks ? 12 : 6;
    if (peaks) n = 1440;
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2;
      let h = .55 * Math.sin(a * 3 + ph[0]) + .3 * Math.sin(a * 7 + ph[1]) + .16 * Math.sin(a * 17 + ph[2]) + .08 * Math.sin(a * 41 + ph[3]);
      h = hMin + (hMax - hMin) * (.5 + .5 * Math.max(-1, Math.min(1, h)));
      // 神迹版：尖的山峰（脊形噪声），一座座有棱角的雪峰，而不是圆的波浪
      if (peaks) { const rd = (x, p) => Math.pow(1 - Math.abs(Math.sin(x)), p);
        const k = .46 * rd(a * 2.5 + ph[0], 1.4) + .3 * rd(a * 7 + ph[1], 2) + .16 * rd(a * 19 + ph[2], 2.2) + .08 * rd(a * 53 + ph[3], 2.5);
        h = hMin + (hMax - hMin) * Math.min(1, k * 1.15); }
      for (let r = 0; r <= rows; r++) {
        const v = r / rows, d = dist + v * 40 * (1 - v);
        const spur = peaks ? 1 + .07 * Math.sin(a * 140 + r * 1.7) * v * (1 - v) * 4 : 1;
        pos.push(Math.cos(a) * d, -4 + (h + 4) * Math.pow(v, peaks ? 1.15 : .85) * spur, Math.sin(a) * d);
      }
    }
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) { const a = i * (rows + 1) + r, b = a + rows + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const mountainMat = (far) => new THREE.ShaderMaterial({
    uniforms: { ...U, uFar: { value: far }, uPeaks: { value: peaks ? 1 : 0 } },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; varying vec3 vN; uniform float uFar, uWave, uSky, uPeaks; ${GLSL} ${COOKIE}
      void main(){
        float hh = vW.y;
        // 雪与岩：沟里是暗的岩，脊上和缓坡是雪
        float gul = fbm(vec2(atan(vW.z, vW.x) * 60.0, hh * .12));
        float snow = smoothstep(.42, .6, gul + hh * .006);
        vec3 nrm = normalize(vN + vec3(gul - .5, 0.0, gul - .5) * 1.6);
        if (uPeaks > .5) {   // 岩沟顺着坡往下（方位上窄、高度上长的条纹），越高、越平雪越多；雪线是软的
          // 业主（2026-12-09 精致化）：原来的雪和岩是一块块的斑点、边是硬的，看着像迷彩噪点，不像山
          float az = atan(vW.z, vW.x);
          float g2 = fbm(vec2(az * 95.0, hh * .022)) * .6 + fbm(vec2(az * 32.0, hh * .012)) * .4;
          float flat_ = normalize(vN).y;
          snow = smoothstep(.34, .54, g2 * .9 + flat_ * .3 + hh * .0022);
          nrm = normalize(vN + vec3(g2 - .5, 0.0, g2 - .5) * .9);
        }
        float moon = max(0.0, dot(nrm, normalize(vec3(-.55,.55,-.6))));
        vec3 c = mix(vec3(.018,.024,.04), vec3(.13,.16,.23), snow) * (.35 + .9 * moon);
        // 被树照暖（光圈扫到远山之后）：朝树的一面
        float face = max(0.0, dot(nrm, normalize(-vec3(vW.x, 0.0, vW.z))));
        float reach = smoothstep(150.0, 240.0, uWave);
        vec4 ck = cookieAt(vW, mix(.62, .36, clamp(hh / 50.0, 0.0, 1.0)));
        c += vec3(1.0,.5,.28) * (snow * .8 + .2) * (.4 + .6 * face) * reach * (.12 + .12 * ck.a) * (1.0 - uFar * .35);
        // 空气透视
        float fogk = uFar > .5 ? .62 : .38;
        c = mix(c, vec3(.05,.075,.12) + vec3(.06,.03,.015) * uSky, fogk * smoothstep(60.0, -2.0, hh) + .15);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(ridge(5, 330, 40, 120), mountainMat(1)));
  scene.add(new THREE.Mesh(ridge(9, 200, 6, 42), mountainMat(0)));

  /* ---------- 雪原：微起伏、月下的冷、闪烁的雪晶、树的暖光、投影、光圈 ---------- */
  const groundMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uCam; uniform float uWave, uTime, uSky; ${GLSL} ${COOKIE} ${DEER}
      void main(){
        float d = length(vW.xz);
        if (d < ${LAKE_R.toFixed(1)} - 1.2) discard;
        vec2 p = vW.xz;
        float dune = fbm(p * .05) * .7 + fbm(p * .35) * .3;
        vec3 nrm = normalize(vec3(fbm(p*.08+3.0)-.5, 2.2, fbm(p*.08+9.0)-.5));
        float moon = max(0.0, dot(nrm, normalize(vec3(-.55,.55,-.6))));
        vec3 c = vec3(.085,.10,.145) * (.55 + .7 * moon) * (.85 + .3 * dune);
        // （去掉了：3 厘米一颗、跟视角变的细闪，离远一点就小于一个像素，镜头的轻微呼吸都会让它们一直闪，抢注意力）
        float g = 0.0;
        c += vec3(.6,.7,.9) * g * .8;
        // 树的暖光：靠近树脚亮，随灌满而来
        float near = exp(-max(0.0, d - ${LAKE_R.toFixed(1)}) * .03) * exp(-d * .02);
        c += vec3(1.0,.55,.26) * near * .22 * uFill + plinthLight(vW) * .6;
        // 投影：从树心透出来的光斑与剪影
        vec4 ck = cookieAt(vW, -1.0);
        float fall = 1.0 / (1.0 + pow(d / 34.0, 2.0));
        c += cookieLight(ck) * uProj * fall * .5;
        // 光圈扫过：圈上一道亮，扫过的雪晶变暖
        float ring = exp(-pow((d - uWave) / 3.5, 2.0)) * step(1.0, uWave) * (1.0 - smoothstep(120.0, 220.0, uWave));
        c += vec3(1.0,.7,.4) * ring * .25;
        float swept = step(d, uWave);
        c += vec3(1.0,.72,.42) * g * swept * 1.6;
        // 地平线雾
        float fd = length(vW - uCam);
        c = mix(c, vec3(.05,.075,.12) + vec3(.05,.025,.012) * uSky, smoothstep(40.0, 260.0, fd) * .85);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 96).rotateX(-Math.PI / 2), groundMat);
  scene.add(ground);
  // 湖岸：一圈低低的积雪（隆起），盖住冰与雪的接缝
  { const g = new THREE.TorusGeometry(LAKE_R, .9, 8, 120); g.rotateX(Math.PI / 2); g.scale(1, .32, 1);
    const bank = new THREE.Mesh(g, groundMat); bank.position.y = -.05; scene.add(bank); }

  /* ---------- 冰湖：倒影 + 冰里的裂纹与冻住的光点 ---------- */
  const reflRes = quality >= 2 ? .5 : quality === 1 ? .4 : .28;
  const lake = new Reflector(new THREE.CircleGeometry(LAKE_R, 96), {
    textureWidth: Math.round(innerWidth * devicePixelRatio * reflRes), textureHeight: Math.round(innerHeight * devicePixelRatio * reflRes), clipBias: .003,
    shader: {
      name: 'IceShader',
      uniforms: { ...U, color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW; uniform vec3 uCam; uniform float uWave, uTime, uColorY; uniform sampler2D uRootTex; uniform vec2 uRoot; ${GLSL} ${COOKIE} ${DEER}
        void main(){
          vec2 p = vW.xz; float d = length(p);
          // 冰面的不平：让倒影带一点竖向的拉丝和抖动
          vec2 wob = vec2(fbm(p * .6) - .5, fbm(p * .6 + 5.0) - .5) * .012;
          vec4 uv = vUv; uv.xy += wob * uv.w;
          vec3 r = vec3(0.0); float wsum = 0.0;
          for (int i = -3; i <= 3; i++){ float w = 1.0 - abs(float(i)) / 4.0; vec4 q = uv; q.y += float(i) * .006 * uv.w; r += texture2DProj(tDiffuse, q).rgb * w; wsum += w; }
          r /= wsum;
          vec3 v = normalize(uCam - vW);
          float fres = .25 + .7 * pow(1.0 - max(0.0, v.y), 3.0);
          vec3 c = vec3(.006,.012,.022) + r * fres * .9;
          // 裂纹：细的白线
          float cr = abs(fbm(p * .22) - .5); float crack = smoothstep(.018, .0, cr) * .5 + smoothstep(.006, .0, abs(fbm(p * .9 + 4.0) - .5)) * .3;
          c += vec3(.25,.32,.42) * crack * (.08 + .14 * uFill);
          // 冻在冰里的光点：光圈扫过时一颗颗亮起（第 5 关冰面的回声）
          vec2 cell = floor(p * 1.6); float hp = h21(cell);
          vec2 cp = (cell + .2 + .6 * vec2(h21(cell + 1.3), h21(cell + 7.1))) / 1.6;
          float dot_ = smoothstep(.09, .0, length(p - cp)) * step(.86, hp) * (1.0 - smoothstep(.03, .07, length(fwidth(p))));   // 远处小到不足两三个像素时平滑淡出（否则时有时无地闪）
          float lit = smoothstep(d - 1.0, d + 2.0, uWave);
          c += mix(vec3(1.0,.7,.4), vec3(1.0,.85,.6), hp) * dot_ * lit * 1.4;
          // 树脚的暖、投影
          c += vec3(1.0,.55,.26) * exp(-d * .12) * .18 * uFill;
          // 冰上薄薄一层霜雪，接住底座的灯光，也接住鹿的影子
          float dust = .35 + .65 * fbm(p * .5);
          c += plinthLight(vW) * dust * .7;
          c += cookieLight(cookieAt(vW, -1.0)) * uProj * (.22 + .4 * uColor) / (1.0 + pow(d / 30.0, 2.0));
          float ring = exp(-pow((d - uWave) / 1.6, 2.0)) * step(1.0, uWave);
          c += vec3(1.0,.75,.45) * ring * .35;
          // 冰下的根：光从树脚沿分叉的脉奔向湖岸；前锋最亮，走过的地方留下余温
          if (uRoot.x > .01) {
            vec3 rt = texture2D(uRootTex, p / ${(LAKE_R * 2).toFixed(1)} + .5).rgb;
            float behind = smoothstep(uRoot.x + 1.0, uRoot.x - 6.0, d);
            float front = exp(-pow((d - uRoot.x) / 4.0, 2.0));
            float glowR = rt.r * (behind * (.25 + .75 * uRoot.y) + front * 2.2) + rt.g * (behind * .35 + front) * .5;
            c += vec3(1.0,.58,.26) * glowR * 1.3 * (1.0 - smoothstep(${(LAKE_R - 6).toFixed(1)}, ${LAKE_R.toFixed(1)}, d) * .6);
          }
          // 湖岸附近被雪盖住一点
          c = mix(c, vec3(.08,.095,.13), smoothstep(${(LAKE_R - 3).toFixed(1)}, ${LAKE_R.toFixed(1)}, d) * .7);
          gl_FragColor = vec4(c, 1.0); }`,
    },
  });
  lake.rotateX(-Math.PI / 2); lake.position.y = .02;
  Object.assign(lake.material.uniforms, U);
  scene.add(lake);

  /* ---------- 薄雾：一圈雾幕，剪影投在上面，巨大 ---------- */
  const mistMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
    vertexShader: `varying vec3 vW; varying float vH; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; varying float vH; uniform float uTime, uSky, uMistAz, uMistV, uMistK; ${GLSL} ${COOKIE} ${DEER}
      void main(){
        float az = atan(vW.z, vW.x);
        float f = fbm(vec2(az * uMistAz + uTime * .01, vH * uMistV - uTime * .006));
        float dens = smoothstep(.3, .75, f) * (1.0 - smoothstep(.0, 1.0, vH)) * uMistK + .05 * (1.0 - vH);
        vec4 ck = cookieAt(vW, mix(.68, .34, vH)); ck.a *= .55;
        // 底座最低处的灯照在雾上；冰上的小鹿挡住它，在雾里投出一只很大的鹿
        float dsh = deerShadeFrom(vW, vec3(0.0, .12, 0.0));
        float wall = uFill * smoothstep(.8, .0, vH) * 1.1 * smoothstep(-.2, .6, cos(atan(vW.z, vW.x) - 1.817));
        vec3 lit = (cookieLight(ck) * uProj * 1.6 + vec3(1.0,.55,.28) * (.05 * uSky + wall)) * (1.0 - .9 * dsh);
        vec3 c = vec3(.05,.07,.11) * .9 + lit;
        float a = clamp(dens * (.55 + 1.2 * ck.a * uProj) + wall * .22, 0.0, .9) * smoothstep(1.0, .75, vH) * smoothstep(0.0, .05, vH);
        gl_FragColor = vec4(c, a); }`,
  });
  const mist = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 62, 128, 1, true), mistMat);
  mist.position.y = 29; mist.renderOrder = 2; scene.add(mist);

  /* ---------- 对岸的村庄：几座小屋和教堂的剪影，窗是暖的 ---------- */
  function village(name, px, rects) {
    const c = figureSprite(name, px, '#07070c'), g = c.getContext('2d');
    g.globalCompositeOperation = 'destination-over'; const s = px / 130;
    g.fillStyle = '#ffb35a'; for (const [x, y, w, h] of rects) g.fillRect(px / 2 + x * s, px / 2 + y * s, w * s, h * s);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const houseTex = village('house', 256, [[-26, -6, 52, 46]]), chapelTex = village('chapel', 256, [[-12, -50, 16, 90], [8, -6, 34, 46]]), firTex = new THREE.CanvasTexture(figureSprite('fir', 256, '#06070b'));
  firTex.colorSpace = THREE.SRGBColorSpace;
  const vR = rng(31), vg = new THREE.Group();
  const billboard = [];
  for (let i = 0; i < 40; i++) {
    const a = i < 26 ? -Math.PI / 2 + (vR() - .5) * 1.6 : 1.82 + (vR() - .5) * .7, d = 96 + vR() * 30;
    const kind = i % 7 === 3 ? chapelTex : i % 3 ? firTex : houseTex, s = (kind === firTex ? 3 + vR() * 2.6 : kind === chapelTex ? 5 : 3.2 + vR()) * 1.4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: kind, transparent: true, alphaTest: .4, color: kind === firTex ? 0xffffff : 0xffffff }));
    m.position.set(Math.cos(a) * d, s * .42 - .1, Math.sin(a) * d); vg.add(m); billboard.push(m);
  }
  scene.add(vg);

  /* ---------- 前景：冰上一只小鹿（尺度参照），背光的剪影 ---------- */
  const deerTex = new THREE.CanvasTexture(figureSprite('deer', 512, '#060509')); deerTex.colorSpace = THREE.SRGBColorSpace;
  U.uDeerTex.value = deerTex;
  const deer = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: deerTex, transparent: true, alphaTest: .4 }));
  deer.position.copy(U.uDeer.value); scene.add(deer); billboard.push(deer);

  /* ---------- 树 ---------- */
  const atlas = new THREE.CanvasTexture(frondAtlas(quality >= 2 ? 1 : .5));
  atlas.colorSpace = THREE.NoColorSpace; atlas.anisotropy = renderer.capabilities.getMaxAnisotropy(); atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;

  function craftMaterial() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: atlas, bumpMap: atlas, bumpScale: 3.2, metalness: 1, roughness: .35, side: THREE.DoubleSide, alphaTest: .5, envMap, envMapIntensity: 1 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aCell; attribute vec4 aBend; uniform float uGrowY; varying vec3 vW2; varying vec3 vWN; varying vec2 vLuv; varying vec4 vB; varying float vG;`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vLuv = uv; vMapUv = aCell.xy + uv * aCell.zw; vBumpMapUv = vMapUv; vB = aBend;`)
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3(2.0 * aBend.x * position.x, -2.0 * aBend.y * position.y, 1.0));`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; transformed.z += -aBend.x * position.x * position.x + aBend.y * position.y * position.y;
          // 生长：生长线以下的枝已经展开；以上的还收着（短、贴着主干往下垂，像收起的伞）
          float iy = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;
          // 每根枝有自己一点点先后（不是一刀切的生长线）；张开时先冲过头一点再回落，像新芽"蓬"地一下舒展开
          vec3 io = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float hs = fract(sin(dot(io.xz * 3.1 + io.y * 1.7, vec2(12.9898, 78.233))) * 43758.5453);
          float gr = clamp((uGrowY - iy - hs * 2.4) / 2.6, 0.0, 1.0);
          float g = aCell.z > 2.0 ? 1.0 : gr * gr * (3.0 - 2.0 * gr);
          vG = g;
          float gs = g + .16 * sin(g * 3.14159) * g;
          float k = mix(.14, 1.0, gs);
          transformed.x *= k; transformed.y *= mix(.3, 1.0, gs);
          transformed.z -= (1.0 - g) * 1.6 * position.x * position.x;`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          vec4 wq = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vW2 = wq.xyz; vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vW2; varying vec3 vWN; varying vec2 vLuv; varying vec4 vB; varying float vG;
          #ifdef FAST_BRANCH
          #define WHEN(c) if (c)
          #else
          #define WHEN(c)
          #endif
          uniform float uTime, uFillY, uFill, uColorY, uColor, uWave, uGlow, uWakeY; uniform vec3 uBeat; ${GLSL}
          float gAw, gMetal, gGlass, gMica, gFrost, gPat, gH;
          vec3 brassBounce(float h, float pat){ return mix(vec3(.30,.14,.04), vec3(.75,.48,.2), smoothstep(.2, .9, h + .2 * (pat - .5))); }`)
        .replace('#include <map_fragment>', `
          vec4 tx = texture2D(map, vMapUv);
          gH = tx.r; gMetal = smoothstep(.35, .65, tx.g); gGlass = smoothstep(.3, .7, tx.b) * (1.0 - gMetal); gMica = (1.0 - gMetal) * (1.0 - gGlass);
          gPat = 0.0; WHEN(gMetal > 0.0) gPat = fbm(vW2.xz * 1.3 + vW2.y * .7 + vB.z * 10.0);   // 只有金属部分用得到（其余地方结果乘 0），不算
          // 黄铜：凹处暗（氧化）、凸处亮（被手摸亮的边）
          vec3 brassC = mix(vec3(.16,.09,.03), vec3(.80,.58,.28), smoothstep(.1, .95, gH + .25 * (gPat - .5)));
          brassC = mix(brassC, vec3(.22,.24,.16), smoothstep(.62, .85, gPat) * .35);              // 一点铜绿
          // 还没醒的枝：发黑的旧铁，凸处只有一点冷灰的光泽，不是金色
          gAw = smoothstep(uWakeY + 1.5, uWakeY - 1.5, vW2.y);
          brassC = mix(mix(vec3(.018,.018,.02), vec3(.14,.14,.15), smoothstep(.1, .95, gH + .25 * (gPat - .5))), brassC, gAw);
          // 霜：朝上的那一面、金属的边上，噪声分布
          float up = vWN.y * (gl_FrontFacing ? 1.0 : -1.0);
          gFrost = 0.0;
          WHEN(gMetal > 0.0 && up > 0.0) {   // 霜只长在朝上的金属面上：别处结果本来就是 0，跳过两次噪声
            float fn = fbm(vMapUv * 90.0 + vB.z * 3.0);
            float fe = fbm(vW2.xz * 7.0 + vW2.y * 5.0);
            gFrost = mix(1.15, .8, vG) * smoothstep(.0, .5, up) * smoothstep(.62, .9, fn * .6 + fe * .5 + .35 * (1.0 - gH)) * gMetal; }
          diffuseColor.rgb = mix(vec3(.012), brassC, gMetal);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.96), gFrost);
          diffuseColor.a = tx.a;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(.85, mix(.5, .26 + .3 * gPat, gAw), gMetal); roughnessFactor = mix(roughnessFactor, .8, gFrost);`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = gMetal * (1.0 - gFrost);`)
        .replace('#include <emissivemap_fragment>', `
          // 灯从里往外透：云母（暖）、靠近主干与根部更亮；从下往上灌满；火苗一样的轻微闪动
          float r = length(vW2.xz);
          float lit = smoothstep(uFillY + 1.2, uFillY - 2.0, vW2.y);
          float inner = (pow(1.0 - clamp(vLuv.x, 0.0, 1.0), 2.4) * 1.9 + .03) * (1.0 + .6 * exp(-r * .3));
          float fl = .93 + .07 * sin(uTime * 1.9 + vB.z * 40.0) * sin(uTime * 1.1 + vB.z * 13.0);
          float fpx = length(fwidth(vMapUv)) * 520.0;   // 求导数要放在分支外面
          vec3 warm = vec3(0.0); float flake = 0.0;
          WHEN(gMica > 0.0) {   // 暖光和云母闪片只在云母上（别处都乘 gMica = 0），跳过
            warm = mix(vec3(1.0,.36,.08), vec3(1.0,.62,.26), smoothstep(.2, .9, n2(vMapUv * 30.0)));
            flake = .78 + (.45 * fbm(vMapUv * vec2(260.0, 520.0)) - .23 + .25 * smoothstep(.6, .95, n2(vMapUv * vec2(900.0, 300.0))) * (1.0 - smoothstep(.3, .8, fpx * 1.7))) * (1.0 - smoothstep(.6, 1.6, fpx)); }
          float spine = 1.0 - smoothstep(.0, .22, abs(vLuv.y));
          totalEmissiveRadiance = warm * gMica * lit * inner * fl * flake * (.55 + .7 * spine) * (.85 + .3 * vB.w) * uGlow;
          // 心跳：一道光像树液一样沿枝脉往上走（只在树体内部，不照亮世界）
          float bb = exp(-pow((vW2.y - uBeat.x) / uBeat.z, 2.0)) * uBeat.y;
          totalEmissiveRadiance += (warm * gMica * (inner * 1.4 + .2) * (.6 + .8 * spine) + vec3(1.0,.6,.3) * gMetal * .18) * bb;
          // 树里的光在铜面上来回反射：铜是暖的，不是灰的；霜被映成淡金
          totalEmissiveRadiance += brassBounce(gH, gPat) * gMetal * (1.0 - gFrost) * (.05 + (.5 * lit * inner + .05 * uFill) * uGlow);
          float spk = step(.94, h21(floor(vW2.xz * 90.0 + vW2.y * 60.0))) * (1.0 - smoothstep(.25, .7, length(fwidth(vW2)) * 90.0));
          totalEmissiveRadiance += (vec3(.55,.6,.72) * .06 + vec3(1.0,.78,.55) * (.1 * lit * (.4 + inner) + spk * .6 * (.3 + lit))) * gFrost;
          // 金属的边被里面的光擦亮
          totalEmissiveRadiance += vec3(1.0,.62,.3) * gMetal * smoothstep(.45, .1, gH) * lit * inner * .22 * uGlow;
          totalEmissiveRadiance *= gAw;                                  // 没醒的部分不发光（只留下面的霜光）
          totalEmissiveRadiance += vec3(.55,.6,.72) * .05 * gFrost * (1.0 - gAw);
          // 玻璃：颜色在高潮前是暗的、只透一点暖；高潮时从树顶往下亮
          float cpick = h21(vec2(vB.z * 31.0, 7.0));
          vec3 gcol = cpick < .55 ? vec3(.70,.05,.07) : cpick < .9 ? vec3(1.0,.44,.09) : vec3(1.0,.78,.45);   // 只两族：深红宝石 + 琥珀，少量淡金；一根枝一种色
          float cl = smoothstep(uColorY - 1.0, uColorY + 2.0, vW2.y) * uColor;
          totalEmissiveRadiance += gGlass * (vec3(.20,.08,.03) * lit * .5 + gcol * cl * 3.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0), gGlass);`);
    };
    if (OPT) m.defines = { FAST_BRANCH: '' };   // 结果为 0 的噪声分支直接跳过（?opt=0 关掉，用来对比）
    m.customProgramCacheKey = () => 'craft-v2' + OPT;
    return m;
  }

  const tree = new THREE.Group(), plinthMats = []; scene.add(tree);
  const frondMat = craftMaterial();
  const R = rng(2026);
  const fronds = [];      // {pos, dir, len, roll, droop, cup, cell, glow}
  // 枝的排布：越往下间距越大；每轮枝数随高度减少；轮与轮之间插短枝，打破整齐的层
  {
    let y = FOLIAGE1 - .2, k = 0;
    const T01 = form === 'T01', T03 = form === 'T03';
    while (y > FOLIAGE0) {
      const h = (y - FOLIAGE0) / (FOLIAGE1 - FOLIAGE0);
      // T01：十条竖向的"柱列"，枝沿着柱列排、随高度缓缓旋进；T02/T03：每轮转一个黄金角
      const n = T01 ? 10 : Math.max(3, Math.round((T03 ? 2 : 3) + (T03 ? 5.5 : 8.5) * Math.pow(1 - h, .9) + (R() - .5) * 2));
      const off = T01 ? k * .16 : k * 2.39996 + R() * .6;
      for (let i = 0; i < n; i++) {
        const az = off + i / n * Math.PI * 2 + (T01 ? (R() - .5) * .06 : (R() - .5) * .5);
        const len = (radiusAt(h) * (T01 ? .9 : .92 + R() * .2) + .4) * (T03 ? .62 : 1);
        fronds.push({ y: y + (R() - .5) * .25, az, len, h, main: true });
      }
      // 短枝
      const m2 = T01 ? 0 : T03 ? 0 : Math.round(n * .6);
      for (let i = 0; i < m2; i++) {
        const az = R() * Math.PI * 2, yy = y - R() * .5 * (.4 + 1.1 * Math.pow(1 - h, 1.3));
        const hh = (yy - FOLIAGE0) / (FOLIAGE1 - FOLIAGE0); if (hh < 0) continue;
        fronds.push({ y: yy, az, len: radiusAt(hh) * (.55 + R() * .25) + .3, h: hh, main: false });
      }
      y -= T01 ? .55 + 1.1 * Math.pow(1 - h, 1.2) : (T03 ? .5 : .34) + (T03 ? 1.3 : 1.05) * Math.pow(1 - h, 1.25) + (R() - .5) * .25; k++;
    }
  }
  // 树梢：一小簇朝上收拢的细枝把星托住（否则最上面两米只剩一根杆，像路灯）
  { const Rc = rng(31); [[FOLIAGE1 - 2.2, 7, 3.0], [FOLIAGE1 - 1.2, 6, 2.3], [FOLIAGE1 - .3, 5, 1.6]].forEach(([y, n, l], k) => {
      for (let i = 0; i < n; i++) fronds.push({ y, az: k * 1.1 + i / n * Math.PI * 2 + (Rc() - .5) * .4, len: l * (.85 + Rc() * .3), h: .99, main: false, upP: .55 + k * .18 + Rc() * .15 }); }); }
  const frondGeo = new THREE.PlaneGeometry(1, .5, 18, 5); frondGeo.translate(.5, 0, 0);
  const aCell = new Float32Array(fronds.length * 4), aBend = new Float32Array(fronds.length * 4);
  const fm = new THREE.InstancedMesh(frondGeo, frondMat, fronds.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  fronds.forEach((f, i) => {
    // 朝外、往下斜（下部更垂），绕枝身随机翻转，让面朝上偏外
    const pitch = f.upP != null ? f.upP : form === 'T01' ? -(.32 + .3 * Math.pow(1 - f.h, 1.2)) : -(.04 + .26 * Math.pow(1 - f.h, 1.2) + (R() - .5) * .12) * (f.main ? 1 : .8) + (form === 'T03' ? .12 : 0);
    const roll = form === 'T01' ? 0 : (R() - .5) * 1.1;
    E.set(0, 0, 0); Q.setFromEuler(E);
    const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2 + roll);   // 板面朝上（本地 z → 世界 y）
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch);                  // 往下斜
    const q3 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -f.az);                  // 转到方位角
    Q.copy(q3).multiply(q2).multiply(q1);
    const rIn = .35 * (1 - f.h) + .12;
    P.set(Math.cos(f.az) * rIn, f.y, Math.sin(f.az) * rIn);
    S.set(f.len, f.len, f.len);
    M.compose(P, Q, S); fm.setMatrixAt(i, M);
    // 选格：画框格多在中段；树梢用细枝格
    let cell;
    if (f.h > .82) cell = 7; else if (!f.main) cell = R() < .5 ? 6 : 7; else if (form === 'T03') cell = R() < .3 ? Math.floor(R() * 6) : 7; else cell = R() < .58 ? Math.floor(R() * 6) : 6;
    const cx = cell % COLS, cy = Math.floor(cell / COLS);
    aCell.set([cx / COLS, 1 - (cy + 1) / ROWS, 1 / COLS, 1 / ROWS], i * 4);
    f.droop = .12 + R() * .18 + .14 * (1 - f.h); aBend.set([f.droop, (R() - .3) * .5, R(), R()], i * 4);
    f.cell = cell; f.matrix = M.clone();
  });
  frondGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(aCell, 4));
  frondGeo.setAttribute('aBend', new THREE.InstancedBufferAttribute(aBend, 4));
  fm.instanceMatrix.needsUpdate = true; fm.frustumCulled = false;
  tree.add(fm);
  // 先画一遍深度：树枝一层叠一层，枝的着色器又很重（噪声、灯、环境反射、凹凸），原来同一个像素会被重复算好几遍。
  // 这一遍只看镂空贴图的透明度、只写深度（顶点部分和正式那遍逐字相同，位置完全重合）；正式那遍只在最前面那一层上算，画面不变
  { const pm0 = craftMaterial(), orig = pm0.onBeforeCompile;
    pm0.onBeforeCompile = sh => { orig(sh); sh.fragmentShader = `uniform sampler2D map; varying vec2 vMapUv;
      void main(){ if (texture2D(map, vMapUv).a < ${frondMat.alphaTest.toFixed(3)}) discard; gl_FragColor = vec4(0.0); }`; };
    pm0.customProgramCacheKey = () => 'craft-depth-v1'; pm0.colorWrite = false;
    pm0.polygonOffset = true; pm0.polygonOffsetFactor = 1; pm0.polygonOffsetUnits = 1;   // 深度往后让一点点：手机显卡上两遍算出的深度可能差最后一位，不让就会一帧画一帧不画（树叶闪）
    const pre = new THREE.InstancedMesh(frondGeo, pm0, fronds.length); pre.instanceMatrix = fm.instanceMatrix; pre.frustumCulled = false; pre.renderOrder = -1;
    // 正式那遍照常写深度（预先那遍往后让了一点，枝与枝的前后要靠正式这遍分清）
    if (OPT) tree.add(pre); fm.userData.depthPre = pre; }

  // T01：竖向的铜肋（从底座一直收到星下）+ 几道镂空的环带 —— 像哥特花窗的骨架
  if (form === 'T01') {
    const ribMat = new THREE.MeshStandardMaterial({ color: 0xc09050, metalness: 1, roughness: .3, envMap, emissive: 0x401a06 });
    for (let i = 0; i < 10; i++) {
      const pts = [];
      for (let j = 0; j <= 40; j++) { const h = j / 40, y = FOLIAGE0 - .4 + h * (FOLIAGE1 - FOLIAGE0 + 1.8), az = i / 10 * Math.PI * 2 + (y - FOLIAGE1) * -.16 / ((FOLIAGE1 - FOLIAGE0) / 18); const r = radiusAt(Math.min(1, h)) * .62 + .15; pts.push(new THREE.Vector3(Math.cos(az) * r, y, Math.sin(az) * r)); }
      tree.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, .11, 6), ribMat));
    }
    for (const h of [.12, .33, .55, .75]) {
      const y = FOLIAGE0 + h * (FOLIAGE1 - FOLIAGE0), r = radiusAt(h) * .62 + .15;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .09, 6, 96), ribMat); ring.rotation.x = Math.PI / 2; ring.position.y = y; tree.add(ring);
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), ribMat); b.position.set(Math.cos(a) * r, y - .12, Math.sin(a) * r); tree.add(b); }
    }
  }

  // T03：铜只做骨架（短枝），外围的枝叶由流动的光粒组成：光从主脉沿着看不见的侧枝往外流，到梢上散进空气里
  let lightFoliage = null;
  if (form === 'T03') {
    const N = [9000, 18000, 32000][quality];
    const aB = new Float32Array(N * 3), aT = new Float32Array(N * 3), aS = new Float32Array(N * 2);
    const v = new THREE.Vector3(), w = new THREE.Vector3(), rr = rng(99);
    const mains = fronds.filter(f => f.main);
    for (let i = 0; i < N; i++) {
      const f = mains[(rr() * mains.length) | 0], full = 1 / .62;
      const s0 = .15 + rr() * (full - .25), side = rr() < .5 ? -1 : 1;
      const tl = .42 * (1 - .5 * s0 / full) * (.6 + rr() * .5), ang = .75 - .25 * s0 / full;
      v.set(s0, 0, -f.droop * s0 * s0);
      w.set(s0 + Math.cos(ang) * tl, side * Math.sin(ang) * tl * .55, -f.droop * (s0 + tl * .5) ** 2 - tl * .15);
      v.applyMatrix4(f.matrix); w.applyMatrix4(f.matrix);
      aB.set([v.x, v.y, v.z], i * 3); aT.set([w.x - v.x, w.y - v.y, w.z - v.z], i * 3); aS.set([rr(), rr()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(aB, 3)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 3)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 2));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uPix: { value: renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aT; attribute vec2 aS; uniform float uTime, uPix, uFillY, uColorY, uColor; varying vec3 vC; varying float vA; ${GLSL}
        void main(){
          float ph = fract(aS.x + uTime * (.05 + .06 * aS.y));
          vec3 p = position + aT * ph;
          float drift = ph * ph;
          p += (vec3(n2(p.xz * .4 + uTime * .2), n2(p.yx * .4 - uTime * .17), n2(p.zy * .4 + uTime * .23)) - .5) * 1.4 * drift + vec3(0.0, .6, 0.0) * drift;
          float lit = smoothstep(uFillY + 1.0, uFillY - 2.0, p.y);
          float cl = smoothstep(uColorY - 1.0, uColorY + 2.0, p.y) * uColor;
          vec3 pal = aS.y < .2 ? vec3(1.0,.16,.12) : vec3(1.0,.62,.28);
          vC = mix(vec3(1.0,.6,.26), pal, cl * step(aS.y, .24)) * (1.0 + cl * .4);
          vA = sin(3.14159 * ph) * lit * (.35 + .65 * (1.0 - ph));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uPix * (1.2 + 2.2 * (1.0 - ph) * aS.y + 1.0) * 20.0 / -mv.z * 1.6;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * vA * exp(-d * d * 3.5) * .9, 1.0); }`,
    });
    lightFoliage = new THREE.Points(g, m); lightFoliage.frustumCulled = false; tree.add(lightFoliage);
  }

  // 主干：一根细的灯芯柱（里面是火），外面一圈铜环
  const coreMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; varying vec2 vUv; uniform float uFillY, uTime; ${GLSL}
      void main(){ float lit = smoothstep(uFillY + 1.0, uFillY - 2.0, vW.y);
        float f = .7 + .3 * n2(vec2(vUv.x * 6.0, vW.y * .8 - uTime * 2.5));
        // 树梢那一段枝叶稀，光柱露出来就像一根灯杆：上面三分之一淡出
        gl_FragColor = vec4(vec3(1.0,.55,.22) * lit * f * .3 * smoothstep(${(FOLIAGE1 - 1).toFixed(1)}, ${(FOLIAGE1 - 9).toFixed(1)}, vW.y), 1.0); }`,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(.18, .55, FOLIAGE1 - 1, 16, 1, true), coreMat); core.position.y = (FOLIAGE1 - 1) / 2 + 1; if (form !== 'T03') tree.add(core);
  // 内部的光团：一串柔光的片，只在枝叶的缝隙里看得见
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; })();
  const innerGlow = [];
  for (let i = 0; i < 16; i++) {
    const h = i / 16, y = FOLIAGE0 + h * (FOLIAGE1 - FOLIAGE0 - 1);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sp.position.set(0, y, 0); const s = radiusAt(h) * 1.6 + 1.2; sp.scale.set(s, s * 1.1, 1); tree.add(sp); innerGlow.push(sp);
  }

  // 底座：一座八角的镂空铜灯座（灯笼的回声），透光
  const plinthTex = (() => {
    const W = 512, H = 512, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; return [c, g]; };
    const [cm, m] = mk(), [cmi, mi] = mk();
    mi.fillRect(0, 0, W, H);
    m.lineWidth = 34; m.strokeRect(17, 17, W - 34, H - 34);
    m.lineWidth = 12; m.beginPath(); m.moveTo(110, H - 50); m.lineTo(110, 200); m.arc(256, 200, 146, Math.PI, 0); m.lineTo(402, H - 50); m.stroke();
    m.save(); m.translate(256, 300); m.scale(2.2, 2.2); FIG.fir(m); m.restore();
    for (let i = 0; i < 14; i++) { m.beginPath(); m.arc(60 + i * 30, 60, 6, 0, 7); m.fill(); }
    const a = m.getImageData(0, 0, W, H).data, out = document.createElement('canvas'); out.width = W; out.height = H; const og = out.getContext('2d'), img = og.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const mt = a[i * 4 + 3]; img.data[i * 4] = mt * .8; img.data[i * 4 + 1] = mt; img.data[i * 4 + 2] = 0; img.data[i * 4 + 3] = 255; }
    og.putImageData(img, 0, 0); return out;
  })();
  {
    const g = new THREE.CylinderGeometry(1.7, 2.3, 2.6, 8, 4, true);
    const t = new THREE.CanvasTexture(plinthTex); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping;
    const mat = craftMaterial(); mat.map = t; mat.bumpMap = t; mat.side = THREE.DoubleSide;
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 8, 1]), 4));
    g.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, .5, 1]), 4));
    const pm = new THREE.InstancedMesh(g, mat, 1); pm.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 1.3, 0)); pm.frustumCulled = false;
    mat.customProgramCacheKey = () => 'craft-plinth';
    tree.add(pm);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb88a48, metalness: 1, roughness: .38, envMap }); plinthMats.push(brassMat);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 1.75, .28, 8), brassMat); cap.position.y = 2.72; tree.add(cap);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, .3, 8), brassMat); foot.position.y = .15; tree.add(foot);
  }

  // 顶星：八芒星，铜框 + 中间的玻璃，背后一团光
  const star = new THREE.Group(); star.position.y = FOLIAGE1 + 1.4; tree.add(star);
  {
    const sh = new THREE.Shape(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? .62 : (k % 4 ? 1.15 : 1.6); const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    const hole = new THREE.Path(); hole.absarc(0, 0, .42, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: true, bevelThickness: .08, bevelSize: .07, bevelSegments: 2 }); g.translate(0, 0, -.07);
    const starMat = new THREE.MeshStandardMaterial({ color: 0xd8aa5c, metalness: 1, roughness: .28, envMap, emissive: 0x000000 }); star.userData.mat = starMat;
    star.add(new THREE.Mesh(g, starMat));
    const jewel = new THREE.Mesh(new THREE.CircleGeometry(.43, 32), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); star.add(jewel); star.userData.jewel = jewel;
    const back = jewel.clone(); back.rotation.y = Math.PI; star.add(back);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    halo.scale.set(7, 7, 1); star.add(halo); star.userData.halo = halo;
    // 从叶冠顶到星的一根细尖
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(.05, .16, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0xc89a52, metalness: 1, roughness: .3, envMap })); star.userData.spire = spire.material;
    spire.position.y = -1.2; star.add(spire);
  }

  // 玻璃坠：挂在一部分枝梢下的铅条玻璃水滴
  const dropMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute float aPal; uniform float uGrowY; varying vec3 vL; varying vec3 vN; varying vec3 vW; varying float vPal;
      void main(){ vL = position; vPal = aPal; float iy = (modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0)).y; float g = smoothstep(.6, 1.0, clamp((uGrowY - iy) / 3.5, 0.0, 1.0));
        vec4 w = modelMatrix * instanceMatrix * vec4(position * g,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vL; varying vec3 vN; varying vec3 vW; varying float vPal; uniform vec3 uCam; uniform float uColorY, uColor, uFillY, uTime, uWakeY; ${GLSL}
      void main(){
        vec3 v = normalize(uCam - vW); vec3 n = normalize(vN);
        vec3 pal = vPal < .55 ? vec3(.70,.05,.07) : vPal < .9 ? vec3(1.0,.44,.09) : vec3(1.0,.78,.45);   // 与枝上的玻璃同一套：深红宝石 + 琥珀 + 少量淡金
        float fres = pow(1.0 - max(0.0, dot(n, v)), 3.0);
        vec3 c = pal * .05 + vec3(.3,.36,.5) * fres * .7;
        // 月光的高光
        vec3 h = normalize(normalize(vec3(-.55,.55,-.6)) + v); c += vec3(.7,.8,1.0) * pow(max(0.0, dot(n, h)), 80.0) * .8;
        float lit = smoothstep(uFillY + 1.0, uFillY - 2.0, vW.y);
        float cl = smoothstep(uColorY - 1.0, uColorY + 2.0, vW.y) * uColor;
        c += pal * (.06 * lit + cl * (1.8 + 1.4 * (1.0 - fres)));
        // 铅条：竖的八条 + 一圈腰线；铜帽
        float az = atan(vL.z, vL.x) * 8.0 / 6.2831853;
        float lead = smoothstep(.06, .0, abs(fract(az) - .5) - .44) + smoothstep(.03, .0, abs(vL.y + .45) - .015);
        c = mix(c, vec3(.03,.025,.02) + vec3(.4,.3,.15) * fres * .4, clamp(lead, 0.0, 1.0));
        if (vL.y > .02) c = vec3(.35,.24,.1) * (.4 + .6 * max(0.0, n.y)) + vec3(1.0,.6,.3) * lit * .15;
        float aw = smoothstep(uWakeY + 1.5, uWakeY - 1.5, vW.y);   // 没醒的时候：暗的旧玻璃、旧铁帽，不带暖色
        c = mix(vec3(dot(c, vec3(.3, .5, .2))) * vec3(.55, .6, .75) * .7, c, aw);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = .1 - t * 1.0; const r = t < .08 ? .06 : .34 * Math.sin(Math.PI * Math.pow((t - .08) / .92, .62)) * (1 - .2 * t); pts.push(new THREE.Vector2(Math.max(.001, r), y)); }
    const g = new THREE.LatheGeometry(pts, 24);
    const tips = fronds.filter(f => f.main && f.h < .85 && f.h > .04);
    const pick = tips.filter((_, i) => i % 4 === 0);
    const dm = new THREE.InstancedMesh(g, dropMat, pick.length), pal = new Float32Array(pick.length);
    const tip = new THREE.Vector3();
    pick.forEach((f, i) => {
      tip.set(.93, 0, -f.droop * .8649).applyMatrix4(f.matrix);
      const s = .4 + f.len * .045;
      M.compose(new THREE.Vector3(tip.x, tip.y - .15, tip.z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); dm.setMatrixAt(i, M);
      pal[i] = R();
    });
    g.setAttribute('aPal', new THREE.InstancedBufferAttribute(pal, 1)); dm.frustumCulled = false; tree.add(dm);
  }

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.HemisphereLight(0x223048, 0x3a4252, .35));
  const moon = new THREE.DirectionalLight(0x9fb4e0, .9); moon.position.set(-55, 55, -60); scene.add(moon);
  const warm = new THREE.PointLight(0xff9a4a, 0, 70, 1.2); warm.position.set(0, 11, 0); scene.add(warm);
  const warmLow = new THREE.PointLight(0xff9a4a, 0, 40, 1.4); warmLow.position.set(0, 4, 0); scene.add(warmLow);

  /* ---------- 雪：三层（远处细雪、中景、镜头前的大雪片） ---------- */
  const snowMat = (size, alpha) => new THREE.ShaderMaterial({
    uniforms: { ...U, uSize: { value: size }, uA: { value: alpha }, uPix: { value: renderer.getPixelRatio() } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; uniform float uTime, uSize, uPix; uniform vec3 uCam; varying float vA;
      void main(){ vec3 p = position; float box = 60.0;
        p.y = mod(p.y - uTime * (.6 + aS * .8), 40.0) - 2.0;
        p.x += sin(uTime * .4 + aS * 30.0) * 1.2 + uTime * .3; p.z += cos(uTime * .3 + aS * 20.0) * .8;
        p.xz = uCam.xz + mod(p.xz - uCam.xz + box, box * 2.0) - box;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = smoothstep(80.0, 10.0, -mv.z);
        gl_PointSize = uSize * uPix * (.6 + aS) * 30.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA, uFill; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(mix(vec3(.75,.8,.9), vec3(1.0,.85,.7), uFill * .5), (1.0 - d * d) * vA * uA); }`,
  });
  const snowCount = [5000, 9000, 16000][quality]; let snowPts = null;
  { const p = new Float32Array(snowCount * 3), s = new Float32Array(snowCount); const r = rng(4);
    for (let i = 0; i < snowCount; i++) { p.set([(r() - .5) * 120, r() * 40, (r() - .5) * 120], i * 3); s[i] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const pts = new THREE.Points(g, snowMat(1.6, .55)); pts.frustumCulled = false; scene.add(pts); snowPts = pts; }

  /* ---------- L → 各个阶段 ---------- */
  const st = { L: 1 };
  function setL(L) {
    st.L = L;
    const fill = ss(.04, .42, L), proj = ss(.28, .62, L), color = ss(.55, .82, L), wave = ss(.7, 1.0, L);
    U.uFill.value = fill; U.uFillY.value = -3 + fill * (FOLIAGE1 + 6);
    U.uProj.value = proj; U.uColor.value = color; U.uColorY.value = FOLIAGE1 + 4 - color * (FOLIAGE1 + 8);
    U.uWave.value = wave * 260; U.uSky.value = ss(.45, 1, L);
    warm.intensity = 60 * fill; warmLow.intensity = 25 * fill;
    innerGlow.forEach(sp => { sp.material.opacity = .1 * ss(sp.position.y - 2, sp.position.y + 1, U.uFillY.value); });
    star.userData.halo.material.opacity = .9 * color; star.userData.jewel.material.color.setRGB(.2 + 2.6 * color, .12 + 1.9 * color, .05 + 1.1 * color);
    frondMat.envMapIntensity = .35 + .3 * fill;
  }
  setL(1);

  // 原型 B 用：直接给各阶段赋值（不经过 L）
  const BRASS = new THREE.Color(0xb88a48), GOLD = new THREE.Color(0xd8aa5c), GOLD2 = new THREE.Color(0xc89a52), IRON = new THREE.Color(0x2c2b2e);
  function setState({ grow = 200, fill = 0, fillY = null, proj = 0, color = 0, wave = 0, sky = 0, star: sv = 0, wakeY = 999 } = {}) {
    U.uWakeY.value = wakeY; { const a = Math.min(1, Math.max(0, (wakeY - FOLIAGE1 + 1) / 3)); star.userData.mat.color.copy(IRON).lerp(GOLD, a); star.userData.spire.color.copy(IRON).lerp(GOLD2, a); star.userData.mat.roughness = .28 + .3 * (1 - a);
      const b = Math.min(1, Math.max(0, (wakeY - 1) / 3)); for (const m of plinthMats) m.color.copy(IRON).lerp(BRASS, b); }
    U.uGrowY.value = grow; U.uFill.value = fill; U.uFillY.value = fillY ?? (-3 + fill * (FOLIAGE1 + 6));
    U.uProj.value = proj; U.uColor.value = color; U.uColorY.value = FOLIAGE1 + 4 - color * (FOLIAGE1 + 8);
    U.uWave.value = wave * 260; U.uSky.value = sky;
    warm.intensity = 60 * fill; warmLow.intensity = 25 * fill;
    innerGlow.forEach(sp => { sp.material.opacity = .1 * ss(sp.position.y - 2, sp.position.y + 1, U.uFillY.value) * ss(sp.position.y - 3, sp.position.y, grow); });
    star.userData.halo.material.opacity = .9 * sv; star.userData.jewel.material.color.setRGB(.2 + 2.6 * sv, .12 + 1.9 * sv, .05 + 1.1 * sv);
    frondMat.envMapIntensity = .35 + .3 * fill;
  }
  return {
    scene, tree, fronds, star, U, setL, setState, deer, FOLIAGE1, get L() { return st.L; },
    snow: snowPts, envMap, innerGlow, lights: { warm, warmLow }, billboard,
    update(t, camera) {
      U.uTime.value = t; U.uCam.value.copy(camera.position); U.uRot.value = t * .0035;
      for (const b of billboard) { b.rotation.y = Math.atan2(camera.position.x - b.position.x, camera.position.z - b.position.z); }
      star.rotation.y = Math.sin(t * .2) * .25;
    },
  };
}
