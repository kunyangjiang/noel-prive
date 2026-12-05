// 出画·雪夜小镇（2.5D）：剪纸一样的房子一层层排向远处，雾、雪、月。
// 你提着灯走在街上：灯笼凑近哪扇窗，那扇窗就亮起来，里面是一幕剪影。
// 每一站的窗都点亮了，就往前走一段；转盘上逃出来的那只鹿在前面带路。街的尽头是冰湖。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const FOG = new THREE.Color(.045, .07, .11);
const GOLD = '#c9a24e', GOLDL = '#e3c77c';

/* ---------- 画布贴图 ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 2;
  return t;
}

// 房子：剪影 + 屋顶积雪 + 金色细线（门、木筋）。窗洞留成深色，真正的窗另画在前面
function houseTex(r, kind, wins) {
  return canvasTex(256, 320, (g, W, H) => {
    const body = '#1b2633', roofC = '#121a24';
    const eave = kind === 'tall' ? 120 : 150, peakY = kind === 'tall' ? 18 : 60;
    g.fillStyle = body; g.fillRect(28, eave, 200, H - eave);
    // 屋顶
    g.fillStyle = roofC; g.beginPath();
    if (kind === 'flat') { g.rect(18, eave - 26, 220, 30); }
    else { g.moveTo(10, eave + 6); g.lineTo(128, peakY); g.lineTo(246, eave + 6); g.closePath(); }
    g.fill();
    // 烟囱
    g.fillStyle = roofC; g.fillRect(170, peakY + 20, 18, 50);
    // 积雪：沿屋檐的一条不规则白边
    g.fillStyle = '#c9d6e6';
    g.beginPath();
    if (kind === 'flat') { g.moveTo(16, eave - 26); for (let x = 16; x <= 240; x += 8) g.lineTo(x, eave - 30 - r() * 6); g.lineTo(240, eave - 20); g.lineTo(16, eave - 20); }
    else {
      g.moveTo(8, eave + 6); g.lineTo(128, peakY - 4); g.lineTo(248, eave + 6);
      for (let k = 0; k <= 20; k++) { const u = 1 - k / 20, x = 248 - k * 12; const y = (x > 128 ? peakY + (x - 128) / 120 * (eave + 6 - peakY) : peakY + (128 - x) / 118 * (eave + 6 - peakY)) + 7 + r() * 5; g.lineTo(x, y); }
    }
    g.closePath(); g.fill();
    g.fillRect(166, peakY + 16, 26, 6);
    // 门与金线
    g.strokeStyle = GOLD; g.globalAlpha = .55; g.lineWidth = 2;
    g.strokeRect(108, H - 70, 40, 70);
    g.beginPath(); g.moveTo(28, eave + 2); g.lineTo(228, eave + 2); g.stroke();
    g.globalAlpha = 1;
    // 窗洞
    wins.forEach(([x, y, w, h]) => { g.fillStyle = '#070a0f'; g.fillRect(x * W - w * W / 2, y * H - h * H / 2, w * W, h * H); });
    // 门前一点雪
    g.fillStyle = '#c9d6e6'; g.fillRect(20, H - 6, 216, 6);
  });
}

// 窗里的一幕：暖色的室内 + 深色剪影 + 窗棂
const SCENES = {
  family(g, W, H) { // 一家人围桌
    g.fillStyle = '#2a1408';
    g.fillRect(10, H * .66, W - 20, 8);
    [[.28, .52, 13], [.5, .46, 15], [.72, .54, 12]].forEach(([x, y, r]) => {
      g.beginPath(); g.arc(x * W, y * H, r, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x * W, y * H + r * 2.3, r * 1.5, r * 1.4, 0, Math.PI, 0); g.fill();
    });
    g.fillStyle = '#ffd27a'; g.fillRect(W * .5 - 2, H * .58, 4, 12);
  },
  child(g, W, H) { // 孩子趴在窗前看雪
    g.fillStyle = '#2a1408';
    g.beginPath(); g.arc(W * .5, H * .62, 20, 0, 7); g.fill();
    g.beginPath(); g.ellipse(W * .5, H * .95, 34, 26, 0, Math.PI, 0); g.fill();
    [[-22, .7], [22, .7]].forEach(([dx, y]) => { g.beginPath(); g.ellipse(W * .5 + dx, H * y, 7, 5, 0, 0, 7); g.fill(); });
  },
  gift(g, W, H) { // 包礼物
    g.fillStyle = '#2a1408';
    g.beginPath(); g.arc(W * .32, H * .44, 13, 0, 7); g.fill();
    g.beginPath(); g.ellipse(W * .32, H * .7, 22, 24, 0, Math.PI, 0); g.fill();
    g.fillRect(W * .5, H * .58, 38, 30);
    g.strokeStyle = '#2a1408'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(W * .5 + 13, H * .55, 7, 4, -.5, 0, 7); g.ellipse(W * .5 + 25, H * .55, 7, 4, .5, 0, 7); g.stroke();
    g.fillRect(10, H * .78, W - 20, 6);
  },
  cat(g, W, H) { // 窗台上的猫和一盆花
    g.fillStyle = '#2a1408';
    g.fillRect(0, H * .86, W, 10);
    g.beginPath(); g.ellipse(W * .36, H * .78, 18, 15, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(W * .36, H * .6, 11, 0, 7); g.fill();
    g.beginPath(); g.moveTo(W * .36 - 10, H * .58); g.lineTo(W * .36 - 8, H * .5); g.lineTo(W * .36 - 2, H * .56); g.moveTo(W * .36 + 10, H * .58); g.lineTo(W * .36 + 8, H * .5); g.lineTo(W * .36 + 2, H * .56); g.fill();
    g.strokeStyle = '#2a1408'; g.lineWidth = 4; g.beginPath(); g.moveTo(W * .36 + 16, H * .84); g.quadraticCurveTo(W * .56, H * .84, W * .54, H * .7); g.stroke();
    g.fillRect(W * .72, H * .74, 18, 14);
    g.lineWidth = 2; [[-6, .56], [0, .52], [7, .58]].forEach(([dx, y]) => { g.beginPath(); g.moveTo(W * .72 + 9, H * .74); g.lineTo(W * .72 + 9 + dx, H * y); g.stroke(); g.beginPath(); g.arc(W * .72 + 9 + dx, H * y, 4, 0, 7); g.fill(); });
  },
  dance(g, W, H) { // 两个人在跳舞
    g.fillStyle = '#2a1408';
    [[.42, -1], [.6, 1]].forEach(([x, s]) => {
      g.beginPath(); g.arc(x * W, H * .4, 11, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x * W - 12, H * .5); g.lineTo(x * W + 12, H * .5); g.lineTo(x * W + 20 * (s > 0 ? 1.4 : .8), H); g.lineTo(x * W - 20 * (s > 0 ? .8 : 1.4), H); g.fill();
    });
    g.strokeStyle = '#2a1408'; g.lineWidth = 5; g.beginPath(); g.moveTo(W * .42, H * .55); g.lineTo(W * .6, H * .5); g.stroke();
  },
  reader(g, W, H) { // 老人在灯下看书
    g.fillStyle = '#2a1408';
    g.fillRect(W * .2, H * .5, 50, 60); g.beginPath(); g.ellipse(W * .2 + 25, H * .5, 28, 16, 0, Math.PI, 0); g.fill();
    g.beginPath(); g.arc(W * .44, H * .48, 11, 0, 7); g.fill();
    g.fillRect(W * .52, H * .56, 18, 4);
    g.fillRect(W * .8, H * .3, 3, 70); g.beginPath(); g.moveTo(W * .8 - 14, H * .32); g.lineTo(W * .8 + 16, H * .32); g.lineTo(W * .8 + 8, H * .2); g.lineTo(W * .8 - 6, H * .2); g.fill();
  },
  candle(g, W, H) { // 窗台上一排蜡烛
    g.fillStyle = '#2a1408'; g.fillRect(0, H * .86, W, 10);
    [.3, .5, .7].forEach((x, i) => { g.fillStyle = '#2a1408'; g.fillRect(x * W - 4, H * (.62 + i % 2 * .06), 8, H * .3); g.fillStyle = '#fff0b0'; g.beginPath(); g.ellipse(x * W, H * (.58 + i % 2 * .06), 3, 6, 0, 0, 7); g.fill(); });
  },
  tree(g, W, H) { // 屋里的小圣诞树
    g.fillStyle = '#2a1408';
    g.beginPath(); g.moveTo(W * .5, H * .2); g.lineTo(W * .72, H * .8); g.lineTo(W * .28, H * .8); g.fill();
    g.fillRect(W * .5 - 5, H * .8, 10, 14);
    g.fillStyle = '#ffd27a'; [[.48, .4], [.56, .55], [.42, .62], [.6, .72], [.5, .3]].forEach(([x, y]) => { g.beginPath(); g.arc(x * W, y * H, 2.4, 0, 7); g.fill(); });
  },
};
function windowTex(scene) {
  return canvasTex(128, 160, (g, W, H) => {
    const bg = g.createRadialGradient(W * .6, H * .35, 4, W * .5, H * .5, H * .8);
    bg.addColorStop(0, '#ffd99a'); bg.addColorStop(.5, '#e59a4c'); bg.addColorStop(1, '#7a3a17');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    SCENES[scene](g, W, H);
    // 窗棂
    g.fillStyle = '#1b2633'; g.fillRect(W / 2 - 3, 0, 6, H); g.fillRect(0, H * .45 - 3, W, 6);
    g.strokeStyle = '#1b2633'; g.lineWidth = 10; g.strokeRect(0, 0, W, H);
    g.strokeStyle = GOLD; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10);
  });
}
// 鹿（与转盘上那只是同一个剪影）
const DEER_D = 'M-6,0 L-5.4,-5 C-6.5,-5.5 -7,-6.6 -6.6,-7.6 C-4,-8.6 1,-8.6 3.6,-7.8 L5.6,-11.6 L6.8,-11.8 L8,-10.4 L6.6,-9.8 L5.2,-6.8 C5.4,-6 4.8,-5.2 4.2,-5 L4.6,0 L3.6,0 L3.2,-4.6 L-3.8,-4.6 L-4.4,0 Z';
const DEER_S = 'M6.2,-11.7 L5.4,-14.8 M5.8,-13.3 L4.2,-14.2 M6.9,-11.8 L8.6,-14.5 M7.8,-13.2 L9.6,-13.4';
function deerTex() {
  return canvasTex(128, 128, (g) => {
    g.translate(60, 112); g.scale(-6, 6);
    g.shadowColor = 'rgba(240,200,120,.9)'; g.shadowBlur = 3;
    g.fillStyle = GOLD; g.fill(new Path2D(DEER_D));
    g.strokeStyle = GOLDL; g.lineWidth = .5; g.stroke(new Path2D(DEER_D));
    g.lineWidth = .8; g.lineCap = 'round'; g.stroke(new Path2D(DEER_S));
  });
}
function lanternTex() {
  return canvasTex(128, 160, (g) => {
    const glow = g.createRadialGradient(64, 92, 2, 64, 92, 60);
    glow.addColorStop(0, 'rgba(255,220,150,.9)'); glow.addColorStop(.25, 'rgba(255,170,80,.35)'); glow.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = glow; g.fillRect(0, 20, 128, 140);
    g.translate(64, 92); g.scale(2.2, 2.2);
    g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineWidth = 1.3;
    g.beginPath(); g.arc(0, -30, 4, Math.PI, 0); g.stroke();
    g.beginPath(); g.moveTo(-11, -20); g.lineTo(-6, -27); g.lineTo(6, -27); g.lineTo(11, -20); g.fill();
    g.fillStyle = 'rgba(255,236,190,.95)'; g.beginPath(); g.ellipse(0, -2, 5, 9, 0, 0, 7); g.fill();
    g.lineWidth = 1.2; [[-12, -4], [-4, 4], [4, 12]].forEach(([a, b]) => g.strokeRect(a, -20, b - a, 34));
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(-14, 14); g.lineTo(14, 14); g.lineTo(11, 20); g.lineTo(-11, 20); g.fill();
  });
}

/* ---------- 着色器 ---------- */
const CARD_VS = `
varying vec2 vUv; varying vec3 vW; varying float vD;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const LIGHTS = `
uniform vec3 uLan; uniform float uLanI, uAmb; uniform vec4 uWin[10]; uniform vec3 uFog;
vec3 lightAt(vec3 p){
  float d = distance(p, uLan);
  float l = uLanI * pow(clamp(1.0 - d / 5.5, 0.0, 1.0), 2.0);
  float wl = 0.0;
  for (int i = 0; i < 10; i++) wl += uWin[i].w * pow(clamp(1.0 - distance(p, uWin[i].xyz) / 4.0, 0.0, 1.0), 2.0);
  return vec3(.38, .47, .68) * uAmb + vec3(1.0, .7, .4) * (l * 1.1 + wl * 1.2);
}`;
const CARD_FS = `
uniform sampler2D map; varying vec2 vUv; varying vec3 vW; varying float vD;
${LIGHTS}
void main(){ vec4 t = texture2D(map, vUv); if (t.a < .5) discard;
  vec3 c = t.rgb * lightAt(vW);
  c = mix(c, uFog, smoothstep(12.0, 75.0, vD));
  gl_FragColor = vec4(c, 1.0); }`;
const WIN_FS = `
uniform sampler2D map; uniform float uLit, uHint, uTime; uniform vec3 uFog; varying vec2 vUv; varying float vD;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){ vec3 t = texture2D(map, vUv).rgb;
  float fl = .94 + .06 * sin(uTime * 7.0 + vUv.y * 3.0) * sin(uTime * 4.3);
  vec2 q = vUv - .5; float fr = smoothstep(.15, .5, length(q * vec2(1.0, .8))) * .35 + hash(floor(vUv * 40.0)) * .05;
  vec3 dark = vec3(.035, .05, .075) + vec3(.25, .3, .38) * fr + vec3(1.0, .7, .4) * uHint * .35;
  vec3 c = mix(dark, t * vec3(1.25, 1.0, .78) * 1.35 * fl, uLit);
  c = mix(c, uFog, smoothstep(12.0, 75.0, vD) * (1.0 - uLit * .6));
  gl_FragColor = vec4(c, 1.0); }`;
const GROUND_FS = `
varying vec3 vW; varying float vD; uniform float uTime;
${LIGHTS}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  float n = noise(vW.xz * .8) * .5 + noise(vW.xz * 3.0) * .3;
  float path = smoothstep(2.2, .6, abs(vW.x + sin(vW.z * .15) * .5));
  vec3 snow = vec3(.62, .68, .78) * (.85 + .25 * n) * (1.0 - path * .12);
  vec3 c = snow * min(lightAt(vW + vec3(0.0, .8, 0.0)), vec3(1.1)) * .62;
  float g = step(.997, hash(floor(vW.xz * 38.0)));
  c += vec3(.9, .95, 1.0) * g * (.25 + .5 * uLanI * smoothstep(5.0, 0.0, distance(vW, uLan)));
  c = mix(c, uFog, smoothstep(10.0, 70.0, vD));
  gl_FragColor = vec4(c, 1.0); }`;

/* ---------- 场景 ---------- */
export function createVillage(host, audio, { onDone } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.className = 'scene3d';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = FOG.clone();
  const camera = new THREE.PerspectiveCamera(56, 1, .1, 200);

  const winU = Array.from({ length: 10 }, () => new THREE.Vector4(0, -99, 0, 0));
  const U = {
    uTime: { value: 0 }, uLan: { value: new THREE.Vector3() }, uLanI: { value: 1 }, uAmb: { value: .55 },
    uWin: { value: winU }, uFog: { value: new THREE.Vector3(FOG.r, FOG.g, FOG.b) },
  };
  const cardMat = map => new THREE.ShaderMaterial({ vertexShader: CARD_VS, fragmentShader: CARD_FS, uniforms: { ...U, map: { value: map } } });

  // 天：渐变 + 星 + 月
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec3 d = normalize(vD); float e = d.y;
        vec3 c = mix(vec3(.05, .075, .115), vec3(.01, .015, .035), smoothstep(0.0, .6, e));
        vec2 sp = vec2(atan(d.z, d.x) * 120.0, e * 120.0); float s = hash(floor(sp));
        c += vec3(.8, .85, 1.0) * step(.996, s) * smoothstep(.5, .1, length(fract(sp) - .5)) * smoothstep(.05, .3, e) * (.6 + .4 * sin(uTime * 2.0 + s * 50.0));
        // 月
        vec3 m = normalize(vec3(-.45, .42, -1.0)); float md = distance(d, m);
        c += vec3(1.0, .95, .82) * smoothstep(.034, .03, md) + vec3(.5, .55, .7) * exp(-md * 9.0) * .25;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);

  // 地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 220), new THREE.ShaderMaterial({
    vertexShader: CARD_VS, fragmentShader: GROUND_FS, uniforms: { ...U },
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -80;
  scene.add(ground);

  // 街：五站，每站一栋可以点窗的房子，左右交替；其余房子当背景
  const r = rng(21);
  const STATIONS = [], windows = [];
  const sceneOrder = ['child', 'family', 'cat', 'gift', 'reader', 'dance', 'tree', 'candle', 'family', 'tree'];
  let wi = 0;
  function house(x, z, side, w, h, kind, interactive) {
    const nWin = interactive ? 2 : (r() < .5 ? 2 : 1);
    const layout = nWin === 2 ? [[.3, .62, .2, .17], [.7, .62, .2, .17]] : [[.5, .58, .22, .18]];
    const tex = houseTex(r, kind, layout);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cardMat(tex));
    m.position.set(x, h / 2, z);
    m.rotation.y = -side * (interactive ? .3 : .62 + r() * .15);   // 背景房侧面朝街；要点窗的那栋几乎正对你
    scene.add(m);
    m.updateMatrixWorld();
    const out = [];
    layout.forEach(([u, v, ww, wh]) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww * w, wh * h), null);
      const scn = interactive ? sceneOrder[wi++ % sceneOrder.length] : sceneOrder[(r() * 8) | 0];
      const mat = new THREE.ShaderMaterial({ vertexShader: CARD_VS, fragmentShader: WIN_FS, uniforms: { map: { value: windowTex(scn) }, uLit: { value: interactive ? 0 : (r() < .35 ? 1 : 0) }, uHint: { value: 0 }, uTime: U.uTime, uFog: U.uFog } });
      pane.material = mat;
      pane.position.set((u - .5) * w, (.5 - v) * h, .02);
      m.add(pane);
      const wobj = { pane, mat, lit: mat.uniforms.uLit.value, target: mat.uniforms.uLit.value, world: new THREE.Vector3() };
      pane.getWorldPosition(wobj.world);
      if (interactive) out.push(wobj);
      windows.push(wobj);
    });
    return out;
  }
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1, z = -9 - i * 12;
    STATIONS.push({ z, side, wins: house(side * 1.9, z, side, 4.6, 6.0, i % 3 === 1 ? 'tall' : 'gable', true) });
  }
  // 背景房：两侧交错，越远越小越淡
  for (let z = -4; z > -72; z -= 4 + r() * 3) {
    [-1, 1].forEach(side => {
      if (STATIONS.some(s => s.side === side && Math.abs(s.z - z) < 6)) return;
      const w = 3.6 + r() * 2.2, h = 4.2 + r() * 3;
      house(side * (5.6 + r() * 2.5), z - r() * 2, side, w, h, r() < .25 ? 'flat' : r() < .5 ? 'tall' : 'gable', false);
    });
  }
  // 远景：冰湖那头的树（一点金光）
  const far = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 96, (g) => {
    const gr = g.createRadialGradient(32, 12, 1, 32, 12, 20); gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 40);
    g.fillStyle = 'rgba(210,180,120,.35)'; g.beginPath(); g.moveTo(32, 12); g.lineTo(50, 92); g.lineTo(14, 92); g.fill();
  }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  far.position.set(0, 3, -88);
  scene.add(far);

  // 鹿
  const deer = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: deerTex(), transparent: true, depthWrite: false }));
  deer.position.set(.6, .8, STATIONS[0].z - 4);
  scene.add(deer);

  // 灯笼：挂在镜头前，跟着手指
  const lantern = new THREE.Sprite(new THREE.SpriteMaterial({ map: lanternTex(), transparent: true, depthWrite: false, depthTest: false }));
  lantern.scale.set(.42, .52, 1);
  lantern.renderOrder = 10;
  scene.add(lantern);

  // 雪
  const SN = 1600, sr = rng(4);
  const sp = new Float32Array(SN * 3), ss = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { sp.set([(sr() - .5) * 24, sr() * 10, -sr() * 40], i * 3); ss[i] = sr(); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(ss, 1));
  const snowU = { uTime: U.uTime, uPix: { value: dpr }, uCamZ: { value: 0 } };
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; uniform float uTime, uPix, uCamZ; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime * (.4 + aSeed * .5), 10.0);
        p.x += sin(uTime * .5 + aSeed * 40.0) * .4; p.z = uCamZ - mod(uCamZ - p.z + 2.0, 40.0) + 2.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = .5 + .4 * aSeed;
        gl_PointSize = uPix * (1.2 + aSeed * 2.0) * (14.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(vec3(.85, .9, 1.0) * vA * (1.0 - d * d), 1.0); }`,
  }));
  scene.add(snow);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .5, .5);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h; camera.fov = camera.aspect < .7 ? 62 : 52; camera.updateProjectionMatrix();
  }
  resize(); addEventListener('resize', resize);

  /* ---------- 状态与交互 ---------- */
  let station = 0, camZ = 4, camTarget = 0, walking = false, stepT = 0, idle = 0, ending = false, endT = 0;
  let finger = [innerWidth * .5, innerHeight * .62], lanTarget = [...finger], lanPos = [...finger];
  const deerState = { z: deer.position.z, x: .6, target: deer.position.z, tx: .6 };
  const el = renderer.domElement;
  el.style.touchAction = 'none';
  const setFinger = e => { finger = [e.clientX, e.clientY - (e.pointerType === 'touch' ? 60 : 0)]; lanTarget = finger; idle = 0; };
  el.addEventListener('pointerdown', e => { audio.unlock(); setFinger(e); });
  el.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') setFinger(e); });
  el.addEventListener('pointerup', () => audio.unlock());

  const v3 = new THREE.Vector3(), ndc = new THREE.Vector3();
  function screenOf(p) { ndc.copy(p).project(camera); return [(ndc.x * .5 + .5) * innerWidth, (-ndc.y * .5 + .5) * innerHeight, ndc.z]; }
  let noteN = 0;
  function advance() {
    station++;
    walking = true;
    audio.pluck(4, .5, .1); audio.pluck(6, .4, .35);
    if (station >= STATIONS.length) { ending = true; endT = U.uTime.value; camTarget = -66; deerState.target = -80; deerState.tx = 0; return; }
    camTarget = STATIONS[station].z + 9.5;
    deerState.target = STATIONS[station].z - 4; deerState.tx = -STATIONS[station].side * .4;
  }

  let t0 = performance.now(), raf = 0;
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - t0) / 1000); t0 = ms;
    const t = ms / 1000; U.uTime.value = t; idle += dt;
    // 走路：镜头沿街往前，带一点步伐起伏；踩雪声
    const prev = camZ;
    camZ += (camTarget - camZ) * (1 - Math.exp(-dt * (ending ? .35 : .55)));
    const speed = Math.abs(camZ - prev) / Math.max(dt, 1e-3);
    walking = speed > .25;
    if (walking) { stepT += dt * Math.min(1, speed / 2); if (stepT > .42) { stepT = 0; audio.step(.8); } }
    const bob = walking ? Math.sin(t * 7.5) * .03 : 0;
    camera.position.set(Math.sin(t * .23) * .15, 1.7 + bob, camZ);
    camera.lookAt(Math.sin(t * .17) * .3, 1.75, camZ - 10);
    camera.updateMatrixWorld();
    snowU.uCamZ.value = camZ;
    // 灯笼：跟手指，有一点惯性；放在镜头前 3 米
    lanPos[0] += (lanTarget[0] - lanPos[0]) * (1 - Math.exp(-dt * 10));
    lanPos[1] += (lanTarget[1] - lanPos[1]) * (1 - Math.exp(-dt * 10));
    v3.set(lanPos[0] / innerWidth * 2 - 1, -(lanPos[1] / innerHeight) * 2 + 1, .5).unproject(camera).sub(camera.position).normalize();
    const lanW = camera.position.clone().add(v3.multiplyScalar(3.2 / Math.max(.3, -v3.z)));
    lantern.position.copy(lanW);
    U.uLan.value.copy(lanW);
    U.uLanI.value = .95 + .05 * Math.sin(t * 9) * Math.sin(t * 5.3);
    // 点窗：灯笼在屏幕上碰到这一站的窗
    const st = STATIONS[station];
    if (st && !walking) {
      st.wins.forEach(w => {
        if (w.target) return;
        const [sx, sy] = screenOf(w.world);
        const reach = Math.max(44, innerHeight * .085);
        if (Math.hypot(sx - lanPos[0], sy - lanPos[1]) < reach) {
          w.target = 1; idle = 0;
          audio.wick(.55); audio.pluck(noteN % 7, .55, .05); noteN++;
          if (st.wins.every(x => x.target)) setTimeout(advance, 1300);
        }
      });
    }
    // 提示：闲着的时候，这一站没亮的窗透出一点暖
    windows.forEach(w => {
      w.lit += (w.target - w.lit) * (1 - Math.exp(-dt * 2.2));
      w.mat.uniforms.uLit.value = w.lit;
      const isHint = st && st.wins.includes(w) && !w.target && idle > 4;
      w.mat.uniforms.uHint.value = isHint ? (.5 + .5 * Math.sin(t * 2.4)) * Math.min(1, (idle - 4) / 2) : 0;
    });
    // 窗的光投到雪地和墙上（最近的 10 扇亮窗）
    const litW = windows.filter(w => w.lit > .02).sort((a, b) => Math.abs(a.world.z - camZ) - Math.abs(b.world.z - camZ)).slice(0, 10);
    winU.forEach((u, i) => { const w = litW[i]; if (w) u.set(w.world.x, w.world.y, w.world.z + .6, w.lit); else u.set(0, -99, 0, 0); });
    // 鹿：在前面等你；你走近了它就往前小跑，跑时一颠一颠
    const dz = deerState.target - deerState.z;
    deerState.z += dz * (1 - Math.exp(-dt * .9)); deerState.x += (deerState.tx - deerState.x) * (1 - Math.exp(-dt * .9));
    const running = Math.abs(dz) > .3;
    deer.position.set(deerState.x, .56 + (running ? Math.abs(Math.sin(t * 6)) * .25 : Math.sin(t * 1.3) * .02), deerState.z);
    deer.lookAt(camera.position.x, deer.position.y, camera.position.z);
    deer.scale.x = dz < 0 || !running ? 1 : -1;
    // 走到街尽头：交给冰原
    if (ending && onDone && t - endT > 4.5) { const f = onDone; onDone = null; f(); }
    composer.render();
  }
  raf = requestAnimationFrame(frame);
  camTarget = STATIONS[0].z + 9.5;

  return {
    canvas: el,
    get station() { return station; },
    /** 调试：点亮这一站所有的窗 */
    lightAll() { const s = STATIONS[station]; if (s) { s.wins.forEach(w => (w.target = 1)); setTimeout(advance, 1300); } },
    dispose() { cancelAnimationFrame(raf); removeEventListener('resize', resize); renderer.dispose(); el.remove(); },
  };
}
