// 原型 B · 带真实配乐的节奏预演。入口：/tree-b.html
//   ?peak=19|21   高潮落在第几小节（默认 19；21 是现有编曲里鼓"咚"、弦乐旋律、人声全开的那一小节）
//   ?form=T01|T02|T03   树形（默认 T02）
//   ?hud=0        不显示左上角的小节号与镜头名
// 时间轴统一用"小节"（从 1 数起，可以是小数）：音乐开始之前用钟表时间换算成负的小节，
// 音乐进行中用配乐自己报告的位置（AudioContext 的时钟），音乐结束后再接着用钟表时间。
// 所有镜头、生长、点亮、五团火都写成"小节"的函数 —— 掉帧时画面跳到音乐所在的位置，不会落后。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, radiusAt } from './world.js';
import { createScore } from '../../music.js';
import { FIG } from './art.js';

const qs = new URLSearchParams(location.search);
const PEAK = +(qs.get('peak') || 19);
const form = (qs.get('form') || 'T02').toUpperCase();
const mobile = matchMedia('(pointer: coarse)').matches;
const quality = qs.has('q') ? +qs.get('q') : mobile ? 1 : 2;
const BAR_S = .43 * 6;                       // 一小节的秒数（渐慢之前）
const PRE = 5.6;                             // 音乐之前的小节数（约 14 秒：第 5 关结尾 → 窗前 → 解结 → 开门）
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- 渲染 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][quality]));
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(50, 1, .05, 2000);
const world = buildWorld(renderer, { quality, form });
const { scene } = world;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality >= 1 ? 4 : 0 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------- 窗（占位）：一面墙、金色窗框、两扇门、窗台、灯、星、蝴蝶结、第 5 关的穹顶 ---------- */
const WZ = 76, WY = 4.2, WW = 6.4, WH = 8.6;      // 窗在树前 76，窗洞中心高 4.2
const room = new THREE.Group(); scene.add(room);
{
  const wallS = new THREE.Shape(); wallS.moveTo(-14, -6); wallS.lineTo(14, -6); wallS.lineTo(14, 22); wallS.lineTo(-14, 22); wallS.closePath();
  const hole = new THREE.Path(); hole.moveTo(-WW / 2, WY - WH / 2); hole.lineTo(-WW / 2, WY + WH / 2 - 1.2); hole.absarc(0, WY + WH / 2 - 1.2 - 0 + 0, WW / 2, Math.PI, 0, true); hole.lineTo(WW / 2, WY - WH / 2); hole.closePath();
  wallS.holes.push(hole);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(wallS, 24), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: .9, emissive: 0x1a0f08 }));
  wall.position.z = WZ; room.add(wall);
  const gold = new THREE.MeshStandardMaterial({ color: 0xc8984e, metalness: .3, roughness: .4, emissive: 0x6a4012 });
  const bar = (w, h, x, y, z = WZ) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .3), gold); m.position.set(x, y, z); room.add(m); return m; };
  bar(.35, WH - .6, -WW / 2 - .1, WY - .3); bar(.35, WH - .6, WW / 2 + .1, WY - .3); bar(WW + .9, .45, 0, WY - WH / 2 - .1);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(WW / 2 + .1, .18, 8, 40, Math.PI), gold); arch.position.set(0, WY + WH / 2 - 1.2, WZ); room.add(arch);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(WW + 2.4, .35, 1.8), new THREE.MeshStandardMaterial({ color: 0x5a3c26, roughness: .7 })); sill.position.set(0, WY - WH / 2 - .35, WZ + .8); room.add(sill);
  room.userData.sillY = WY - WH / 2 - .17;
  // 屋里的一点暖光
  const lamp = new THREE.PointLight(0xffa860, 30, 18, 1.6); lamp.position.set(-3, 3, WZ + 6); room.add(lamp);
}
// 两扇门：铰链在窗框两侧，往外（朝树）推开；门上是画出来的一棵树（暗）
const doorTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 680; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 680); gr.addColorStop(0, '#16223a'); gr.addColorStop(1, '#0c1424'); g.fillStyle = gr; g.fillRect(0, 0, 256, 680);
  g.strokeStyle = '#c8984e'; g.lineWidth = 7; g.strokeRect(10, 10, 236, 660); g.lineWidth = 4; g.beginPath(); g.moveTo(128, 10); g.lineTo(128, 670); g.moveTo(10, 340); g.lineTo(246, 340); g.stroke();
  return new THREE.CanvasTexture(c); })(); doorTex.colorSpace = THREE.SRGBColorSpace;
const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: .3, metalness: .1, emissive: 0xffffff, emissiveMap: doorTex, emissiveIntensity: .35 });
const doors = [-1, 1].map(sd => {
  const pivot = new THREE.Group(); pivot.position.set(sd * WW / 2, WY - .3, WZ - .05); room.add(pivot);
  const d = new THREE.Mesh(new THREE.BoxGeometry(WW / 2, WH - .6, .12), doorMat); d.position.x = -sd * WW / 4; pivot.add(d);
  return pivot;
});
const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(.22, .07, 48, 8, 2, 3), new THREE.MeshStandardMaterial({ color: 0xb0222e, roughness: .5, emissive: 0x300508 }));
bow.position.set(0, WY - .5, WZ + .15); room.add(bow);
const winStar = new THREE.Mesh(new THREE.CircleGeometry(.32, 8), new THREE.MeshBasicMaterial({ color: 0x302010 })); winStar.position.set(0, WY + WH / 2 - .9, WZ + .2); room.add(winStar);
const lantern = new THREE.Group(); room.add(lantern);
{ const b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, .55, 8), new THREE.MeshStandardMaterial({ color: 0xb88a48, metalness: 1, roughness: .35, emissive: 0x3a1a06 })); lantern.add(b);
  const f = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffc070 })); f.position.y = .05; lantern.add(f); lantern.userData.flame = f;
  const l = new THREE.PointLight(0xffa050, 6, 8, 1.6); lantern.add(l); }
const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x80c0a0, wireframe: true, transparent: true, opacity: .5 }));
dome.position.set(0, room.userData.sillY + .18, WZ + 1.1); room.add(dome);
const domeTree = new THREE.Mesh(new THREE.ConeGeometry(.45, 1.1, 8), new THREE.MeshBasicMaterial({ color: 0x2aa860 })); domeTree.position.copy(dome.position).add(V(0, .55, 0)); room.add(domeTree);

/* ---------- 地平线上的五个小布景（占位：五个亮着的小剪影）与五团火 ---------- */
const DIO = [
  { name: '纸剧场', az: -Math.PI / 2 + .16, fig: 'house' },
  { name: '皮影', az: -Math.PI / 2 + .08, fig: 'deer' },
  { name: '雪景球', az: -Math.PI / 2 + .0, fig: 'fir' },
  { name: '毛毡', az: -Math.PI / 2 - .08, fig: 'cat' },
  { name: '玻璃穹顶', az: -Math.PI / 2 - .16, fig: 'chapel' },
];
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
DIO.forEach((d, i) => {
  const r = 104; d.pos = V(Math.cos(d.az) * r, 2.2, Math.sin(d.az) * r);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 70); g.scale(.75, .75); g.fillStyle = '#ffcf8a'; g.strokeStyle = '#ffcf8a'; g.lineCap = 'round'; FIG[d.fig](g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  d.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0x000000, transparent: true, depthWrite: false })); d.sprite.scale.set(4, 4, 1); d.sprite.position.copy(d.pos); scene.add(d.sprite);
  d.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); d.halo.scale.set(9, 9, 1); d.halo.position.copy(d.pos); scene.add(d.halo);
});

// 每团火：出发的小节、到达涡旋的小节，以及它的"性格"（同一种暖金色，只在运动上区分）
const FL = [
  { dep: 5, arr: 10.2, kind: 'paper' },      // 纸：翻飞的折线，时快时慢
  { dep: 6, arr: 10.9, kind: 'shadow' },     // 皮影：贴着冰面奔跑，一跳一跳（鹿的步子）
  { dep: 7, arr: 11.5, kind: 'globe' },      // 雪景球：紧紧的螺旋，拖着雪
  { dep: 8, arr: 12.6, kind: 'felt' },       // 毛毡：慢、软、大的光晕
  { dep: 8.5, arr: 11.9, kind: 'glass' },    // 玻璃：直、快、带棱光，最后出发却先到
];
const TRAIL = 70;
const flames = FL.map((f, i) => {
  const d = DIO[i];
  const n = TRAIL; const pos = new Float32Array(n * 3), a = new Float32Array(n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uPix: { value: renderer.getPixelRatio() }, uSize: { value: f.kind === 'felt' ? 2.2 : f.kind === 'glass' ? 1.1 : 1.5 }, uSharp: { value: f.kind === 'glass' ? 1 : 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aA; uniform float uPix, uSize; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPix * uSize * (6.0 + 26.0 * aA) * 12.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uSharp; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float core = exp(-d * d * 5.0); float cross_ = uSharp * (exp(-abs(q.x) * 40.0) + exp(-abs(q.y) * 40.0)) * (1.0 - d);
      gl_FragColor = vec4(vec3(1.0, .66, .3) * (core + cross_ * .8) * vA * 1.4, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  return { ...f, i, d, pts, pos, a, hist: [] };
});
// 涡旋：五团火绕着树、一起往上爬；它们爬到哪里，枝就长到哪里
function growAt(B) { return B < 12.6 ? -6 : lerp(-2, world.FOLIAGE1 + 4, Math.min(1, (B - 12.6) / (PEAK - .2 - 12.6))); }
function vortexY(B) { return B < 12.6 ? 1.2 : Math.min(world.FOLIAGE1 + 1.4, Math.max(1.2, growAt(B) - 1)); }
function flamePos(f, B, out) {
  const start = f.d.pos, entry = V(Math.cos(f.d.az + .9) * 13, 1.4, Math.sin(f.d.az + .9) * 13);
  if (B < f.dep) return out.copy(start);
  if (B < f.arr) {
    let p = (B - f.dep) / (f.arr - f.dep);
    p = f.kind === 'glass' ? p * p * (3 - 2 * p) : f.kind === 'felt' ? Math.pow(p, .85) : p;
    const mid = start.clone().lerp(entry, .5); mid.y += f.kind === 'shadow' ? 0 : 9;
    out.copy(start).multiplyScalar((1 - p) * (1 - p)).addScaledVector(mid, 2 * (1 - p) * p).addScaledVector(entry, p * p);
    const dir = entry.clone().sub(start).normalize(), side = V(-dir.z, 0, dir.x);
    if (f.kind === 'paper') { out.addScaledVector(side, Math.sin(p * Math.PI * 9) * 3 * (1 - p)); out.y += Math.abs(Math.sin(p * Math.PI * 4.5)) * 2 * (1 - p); }
    if (f.kind === 'shadow') { out.y = .4 + Math.abs(Math.sin(p * Math.PI * 7)) * 2.6 * (1 - .5 * p); }
    if (f.kind === 'globe') { const a = p * Math.PI * 18; out.addScaledVector(side, Math.cos(a) * 1.8); out.y += Math.sin(a) * 1.8; }
    if (f.kind === 'felt') { out.addScaledVector(side, Math.sin(p * Math.PI * 2) * 1.5); out.y += Math.sin(p * Math.PI * 3) * .8; }
    return out;
  }
  // 涡旋：五团火在同一个旋转里，相位各差 1/5 圈；越往上越靠近
  const y = Math.max(1.4, vortexY(B) - (4 - f.i) * .25);
  const h = Math.min(1, Math.max(0, (y - 2.9) / (world.FOLIAGE1 - 2.9)));
  const r = (radiusAt(h) + 1.4) * (1 - ss(PEAK - 1, PEAK, B) * .9);
  const enter = ss(f.arr, f.arr + .8, B);
  const th = f.d.az + .9 + (B - f.arr) * 1.25 + f.i * 1.2566 * enter;
  out.set(Math.cos(th) * r, y, Math.sin(th) * r);
  if (B < f.arr + .8) out.lerp(V(Math.cos(f.d.az + .9) * 13, 1.4, Math.sin(f.d.az + .9) * 13), 1 - enter);
  return out;
}
const tmp = V(0, 0, 0);
function updateFlames(B) {
  for (const f of flames) {
    // 拖尾：在时间上往回取样（不是逐帧记录），所以拖尾也只是"小节"的函数
    const alive = B >= f.dep - .3 && B < PEAK + .05;
    for (let k = 0; k < TRAIL; k++) {
      const bk = B - k * (f.kind === 'felt' ? .012 : f.kind === 'glass' ? .004 : .008);
      flamePos(f, Math.max(f.dep, bk), tmp);
      f.pos[k * 3] = tmp.x; f.pos[k * 3 + 1] = tmp.y; f.pos[k * 3 + 2] = tmp.z;
      const fade = Math.pow(1 - k / TRAIL, f.kind === 'felt' ? 1.2 : 2.2);
      f.a[k] = alive ? fade * ss(f.dep - .3, f.dep + .2, B) * (k === 0 ? 1.4 : .6) : 0;
    }
    f.pts.geometry.attributes.position.needsUpdate = true; f.pts.geometry.attributes.aA.needsUpdate = true;
    f.d.halo.material.opacity = .9 * ss(f.dep - 1, f.dep - .1, B) * (1 - ss(f.dep, f.dep + 1.5, B) * .85);
    f.d.sprite.material.color.setScalar(.25 + .75 * ss(f.dep - 1, f.dep - .1, B) * (1 - ss(f.dep, f.dep + 2, B) * .7));
  }
}

/* ---------- 镜头：每个镜头 {名, 起小节, 止小节, 起机位, 止机位} ---------- */
const P = PEAK;
const frondMacro = (() => {   // 特写用的那根枝：正面朝窗、高度 6–9 的一根带画框的主枝
  const f = world.fronds.find(f => f.main && f.cell < 6 && f.y > 6 && f.y < 10 && Math.abs(Math.atan2(Math.sin(f.az - Math.PI / 2), Math.cos(f.az - Math.PI / 2))) < .6) || world.fronds[0];
  const m = V(.45, 0, -f.droop * .2).applyMatrix4(f.matrix), out = V(Math.cos(f.az), 0, Math.sin(f.az));
  return { m, out, f };
})();
// 特写跟着一根最低一轮、朝窗这一侧的主枝：它的梢在镜头前从垂着收起，到抬起展开
const angTo = az => Math.abs(Math.atan2(Math.sin(az - Math.PI / 2), Math.cos(az - Math.PI / 2)));
const lowF = world.fronds.filter(f => f.main && f.y < 4.6).sort((a, b) => angTo(a.az) - angTo(b.az))[0] || world.fronds[0];
function frondPoint(f, lx, B) {
  const g = Math.min(1, Math.max(0, (growAt(B) - f.y) / 3.5)), gg = g * g * (3 - 2 * g), k = lerp(.3, 1, gg);
  return V(lx * k, 0, -f.droop * lx * lx - (1 - gg) * 1.6 * lx * lx).applyMatrix4(f.matrix);
}
function macroShot(B) {
  const look = frondPoint(lowF, .85, B).lerp(frondPoint(lowF, .85, 14.6), .55);
  const out = V(Math.cos(lowF.az), 0, Math.sin(lowF.az));
  const pos = V(0, 0, 0).addScaledVector(out, lowF.len + 4.5).add(V(0, lowF.y - 1.2 + (B - 13) * .3, 0)).addScaledVector(V(-out.z, 0, out.x), 1.2);
  return { pos, look, fov: 30 };
}
const SHOTS = [
  { name: '第 5 关结尾（占位）', b0: -PRE, b1: -PRE + 1.2, a: { pos: V(.6, 2.2, WZ + 4.2), look: V(0, room.userData.sillY + .6, WZ + 1), fov: 38 }, c: { pos: V(.3, 2.0, WZ + 4.6), look: V(0, room.userData.sillY + .7, WZ + 1), fov: 38 } },
  { name: '窗前：灯举到星上', b0: -PRE + 1.2, b1: -1.4, a: { pos: V(0, 4.2, WZ + 17), look: V(0, WY + 1, WZ), fov: 50 }, c: { pos: V(0, 4.4, WZ + 16), look: V(0, WY + 1.2, WZ), fov: 50 } },
  { name: '解开蝴蝶结', b0: -1.4, b1: -.6, a: { pos: V(0, 4.4, WZ + 16), look: V(0, WY + 1.2, WZ), fov: 50 }, c: { pos: V(0, 4.2, WZ + 13.5), look: V(0, WY + .6, WZ), fov: 50 } },
  { name: '门开 · 穿过窗', b0: -.6, b1: 1, a: { pos: V(0, 4.2, WZ + 13.5), look: V(0, WY + .6, WZ), fov: 50 }, c: { pos: V(0, 3.2, WZ - 4), look: V(0, 6, 0), fov: 56 } },
  { name: 'S1 建立：雪原与收起的树', b0: 1, b1: 5, a: { pos: V(0, 3.2, WZ - 4), look: V(0, 6, 0), fov: 56 }, c: { pos: V(0, 2.2, 44), look: V(0, 9, 0), fov: 52 } },
  { name: 'S2 五盏远灯', b0: 5, b1: 9, a: { pos: V(9, 2.6, -13), look: V(0, 4, -104), fov: 56 }, c: { pos: V(9.5, 4.8, -14), look: V(0, 5, -104), fov: 56 } },
  { name: 'S3 掠过 · 汇聚', b0: 9, b1: 13, a: { pos: V(16, 1.3, -50), look: V(0, 3, -10), fov: 50 }, c: { pos: V(20, 2.4, -20), look: V(0, 5, 0), fov: 50 } },
  { name: 'S4a 特写：结霜的枝展开（Shot A）', b0: 13, b1: 14.8, dyn: B => macroShot(B) },
  { name: 'S4b 拉开：原来只是巨树的一小部分', b0: 14.8, b1: P - 2, dyn: B => { const s = macroShot(14.8), t = ss(14.8, P - 2, B) ; const e = 1 - Math.pow(1 - t, 2.4);
      return { pos: s.pos.clone().lerp(V(34, 16, 50), e), look: s.look.clone().lerp(V(0, 14, 0), e), fov: lerp(s.fov, 52, e) }; } },
  { name: 'S5 影子的世界（Shot B）', b0: P - 2, b1: P, a: { pos: V(34, 6, 40), look: V(-36, 7, 145), fov: 46 }, c: { pos: V(29, 7.5, 44), look: V(-36, 8, 145), fov: 44 } },
  { name: 'S6 标志性全景（Shot C）', b0: P, b1: P + 3.6, a: { pos: V(0, 1.1, 64), look: V(0, 3, 0), fov: 58 }, c: { pos: V(0, 1.6, 61), look: V(0, 3.4, 0), fov: 58 } },
  { name: 'S7 退回窗里', b0: P + 3.6, b1: Math.max(P + 7, 26.2), a: { pos: V(0, 1.6, 61), look: V(0, 3.4, 0), fov: 58 }, c: { pos: V(0, 4.4, WZ + 15.5), look: V(0, 5.2, 0), fov: 50 }, ease: t => 1 - Math.pow(1 - t, 2.2) },
];
const END = SHOTS[SHOTS.length - 1].b1;
function cameraAt(B) {
  let s = SHOTS.find(s => B >= s.b0 && B < s.b1) || (B < SHOTS[0].b0 ? SHOTS[0] : SHOTS[SHOTS.length - 1]);
  if (s.dyn) { const v = s.dyn(B); camera.position.copy(v.pos); camera.lookAt(v.look); camera.fov = v.fov; camera.updateProjectionMatrix(); return s; }
  const t0 = Math.min(1, Math.max(0, (B - s.b0) / (s.b1 - s.b0))), t = (s.ease || (x => x * x * (3 - 2 * x)))(t0);
  camera.position.lerpVectors(s.a.pos, s.c.pos, t);
  camera.lookAt(tmp.lerpVectors(s.a.look, s.c.look, t));
  camera.fov = lerp(s.a.fov, s.c.fov, t); camera.updateProjectionMatrix();
  return s;
}

/* ---------- 世界的状态（小节的函数） ---------- */
function stateAt(B) {
  const grow = growAt(B);
  const vy = vortexY(B);
  const fill0 = .06 * ss(3.2, 4.6, B);                         // 引路的火进了底座：底座先亮
  const fill = Math.max(fill0, .25 * ss(10, 12.6, B) + .75 * ss(12.6, P, B));
  const fillY = B < 12.6 ? lerp(-3, 2.8, ss(3.2, 12.6, B)) : Math.max(2.8, vy - 1);
  return {
    grow, fill, fillY,
    proj: ss(14.5, P - .6, B),
    color: ss(P, P + 1.4, B),
    wave: ss(P + .4, P + 3.2, B),
    sky: ss(P - 1, P + 3, B),
    star: ss(P - .1, P + .4, B),
  };
}

/* ---------- 窗前的动作（占位：自动播放，代表玩家把灯举到星上、点蝴蝶结） ---------- */
function roomAt(B) {
  room.visible = B < 3.2 || B > P + 3;
  const sy = room.userData.sillY;
  dome.material.opacity = .5 * (1 - ss(-PRE + .6, -PRE + 1.4, B)); domeTree.visible = B < -PRE + 1.3;
  const up = ss(-PRE + 1.6, -1.6, B);
  lantern.position.set(lerp(1.6, 0, up), lerp(sy + .3, WY + WH / 2 - 1.5, up) + Math.sin(B * 3) * .05 * up, WZ + lerp(1.2, .5, up));
  lantern.visible = B < -.2;
  const lit = ss(-1.7, -1.3, B);
  winStar.material.color.setRGB(.19 + 1.6 * lit, .12 + 1.2 * lit, .06 + .6 * lit);
  bow.scale.setScalar((1 + .12 * Math.sin(B * 9) * ss(-1.4, -1, B)) * (1 - ss(-.9, -.6, B)));
  const open = ss(-.6, .8, B);
  doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * -open * 1.9; });
  // 最后的定格：门开着，窗框框住远处的树
}

/* ---------- 声音：配乐 + 少量材料声（噪声合成） ---------- */
let ctx = null, score = null, sfxBus = null, wind = null;
function initAudio() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  score = createScore(ctx);
  sfxBus = ctx.createGain(); sfxBus.gain.value = .7; sfxBus.connect(ctx.destination);
  const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), dd = buf.getChannelData(0); for (let i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1;
  ctx.__noise = buf;
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; wind = ctx.createGain(); wind.gain.value = 0;
  s.connect(lp); lp.connect(wind); wind.connect(sfxBus); s.start();
}
function burst(kind) {
  if (!ctx) return; const t = ctx.currentTime + .01;
  const s = ctx.createBufferSource(); s.buffer = ctx.__noise; const f = ctx.createBiquadFilter(), g = ctx.createGain();
  const P_ = { paper: ['highpass', 2600, .7, .09, .35], shadow: ['lowpass', 260, .7, .22, .5], globe: ['bandpass', 1800, 6, .05, .25], felt: ['lowpass', 520, .5, .3, .7], glass: ['bandpass', 4200, 14, .04, .6], door: ['lowpass', 700, .6, .25, 1.6] }[kind];
  f.type = P_[0]; f.frequency.value = P_[1]; f.Q.value = P_[2];
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(P_[3], t + .015); g.gain.setTargetAtTime(0, t + .03, P_[4] / 4);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + P_[4] + .3);
}

/* ---------- 时钟 ---------- */
const clock = { started: false, t0: 0, musicAt: null, endWall: null };
function barNow() {
  const now = performance.now() / 1000;
  if (!clock.started) return -PRE;
  const t = now - clock.t0;
  if (score && clock.musicAt != null && t >= clock.musicAt) {
    if (score.bar >= score.BARS && score.pos >= 23.999) { clock.endWall ??= now; return 25 + (now - clock.endWall) / BAR_S; }
    return 1 + score.pos;
  }
  return -PRE + t / BAR_S;
}

/* ---------- 界面 ---------- */
const hud = document.createElement('div'); hud.className = 'hud'; if (qs.get('hud') === '0') hud.style.display = 'none'; document.body.appendChild(hud);
const start = document.createElement('div'); start.className = 'start';
start.innerHTML = `<div>大树 · 节奏预演</div><small>有声音 · 约 ${Math.round((PRE + 24 + 3) * BAR_S)} 秒 · 高潮在第 ${PEAK} 小节 · 树形 ${form}</small><button>点按开始</button>
  <div class="opts">高潮：<a href="?peak=19&form=${form}">19</a> · <a href="?peak=21&form=${form}">21</a>　树形：<a href="?peak=${PEAK}&form=T01">T01</a> · <a href="?peak=${PEAK}&form=T02">T02</a> · <a href="?peak=${PEAK}&form=T03">T03</a></div>`;
document.body.appendChild(start);
start.querySelector('button').onclick = () => {
  initAudio(); ctx.resume();
  clock.started = true; clock.t0 = performance.now() / 1000; clock.musicAt = PRE * BAR_S;
  start.remove();
};
const fade = document.createElement('div'); fade.className = 'fade'; document.body.appendChild(fade);

/* ---------- 帧 ---------- */
let last = performance.now(), musicStarted = false, lastB = -99;
const t0 = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  // 音乐在门完全打开的那一刻开始（第 1 小节）
  if (clock.started && !musicStarted && (now / 1000 - clock.t0) >= clock.musicAt - .05) { musicStarted = true; score.start(ctx.currentTime + .05); }
  score && score.update(dt);
  const B = barNow();
  // 一次性的声音
  const cross = x => lastB < x && B >= x;
  if (cross(-.6)) burst('door');
  FL.forEach(f => { if (cross(f.dep)) burst(f.kind); });
  if (wind) wind.gain.setTargetAtTime(B < -.6 ? .02 : B < 1 ? .12 : B < P ? .07 : .04, ctx.currentTime, .6);
  lastB = B;

  roomAt(B);
  world.setState(stateAt(B));
  updateFlames(B);
  const shot = cameraAt(B);
  world.update((now - t0) / 1000, camera);
  // 结尾：定格后停 4 小节，淡出，标出"这里接现有谢幕"
  const endFade = ss(END + 2.5, END + 4, B);
  fade.style.opacity = endFade; fade.textContent = endFade > .9 ? '（此处接现有谢幕：这一帧成为纸剧场台上的布景）' : '';
  hud.textContent = `${B < 1 ? '音乐前' : '第 ' + Math.min(24, Math.floor(B)) + ' 小节'} · ${shot.name}`;
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__anim = { world, camera, barNow, SHOTS, seek(b) { clock.started = true; clock.musicAt = 1e9; clock.t0 = performance.now() / 1000 - (b + PRE) * BAR_S; start.remove?.(); } };
