// 原型 B 第二版 · 神迹：完整音画预演。入口：/tree-c.html
//   ?at=秒      从某一秒开始（带声音），便于直接看某一段
//   ?q=0|1|2    画质档；?hud=0 隐藏左上角说明；?form=T01|T02|T03
// 时间轴：t = 音轨的秒数（AudioContext 时钟）。t<0 是窗前序幕（约 19 秒），t=0 门完全打开、音乐开始。
// 所有画面都只是 t 的函数，并且读 cue.json（与音轨同一次渲染导出），所以画面永远和声音对齐。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, radiusAt } from './world.js';
import { FIG } from './art.js';
import { buildDeer } from './deer3d.js';
import { buildVillage } from './village3d.js';
import { buildDioramas } from './dioramas3d.js';
import { PLAQUE_STROKES } from '../../art/scene.js';
import { buildWindowFrame } from './window3d.js';
import { buildCottageExterior } from './cottage3d.js';
import { buildChristmas } from './christmas3d.js';
import { buildLantern } from '../../slice/world.js';
import { greenMaterials, evergreen, wreath } from './greenery3d.js';
import cueA from './cue-A.json';
import cueB from './cue-B.json';
import cueC from './cue-C.json';

const qs = new URLSearchParams(location.search);
const form = (qs.get('form') || 'T02').toUpperCase();
// C2 = 冻结的 C ＋ 静止段不再一刀切、重击前有预告、叠一层自然声；时间点与 C 完全相同
const MUS = ({ A: 'A', B: 'B', C: 'C', C2: 'C2' })[(qs.get('mus') || 'C2').toUpperCase()] || 'C2';
const cue = { A: cueA, B: cueB, C: cueC, C2: cueC }[MUS];
// 回放时把"止"前后拉长（音乐文件本身一个字节都不动，只在解码后拼接）：
//   ?roll=1（默认；?roll=0 关掉）：28 小节——最后一个心跳小节（A 和弦＋定音鼓/大鼓/钹的滚奏）——多奏一遍，铺垫更长，渐强一路往上
//   ?hush=0.4（默认，秒）：声音完全停住的那一段中间多停一会儿
// 所有时间点（小节、心跳、镜头、段落）一起往后挪，画面和声音始终对齐；XT(原始秒数) = 拉长后的秒数
const EXT = (MUS === 'C' || MUS === 'C2') ? (() => { const r = qs.has('roll') ? +qs.get('roll') : 1, h = qs.has('hush') ? +qs.get('hush') : .4;
  return { at: cueC.bar[28], len: r ? cueC.bar[29] - cueC.bar[28] : 0, hushAt: 71.7, hush: Math.max(0, h) }; })() : null;   // 71.7：门控余音落尽之后、钹的渐强起来之前，真正的零
const XT = x => !EXT || x <= EXT.at + 1e-6 ? x : x + EXT.len + (x >= EXT.hushAt ? EXT.hush : 0);
if (EXT && !cueC.__ext) {
  const dup = cueC.beats.filter(b => b.t >= EXT.at - 1e-6 && b.t < EXT.at + EXT.len - 1e-6).map(b => ({ ...b }));   // 多奏的那一遍里的心跳
  const walk = (o, key) => { if (typeof o === 'number') return key === 'v' || key === 'k' ? o : XT(o);
    if (Array.isArray(o)) return o.map(x => walk(x, key)); if (o && typeof o === 'object') { for (const k of Object.keys(o)) o[k] = walk(o[k], k); return o; } return o; };
  for (const k of Object.keys(cueC)) if (k !== 'variant' && k !== 'beats') cueC[k] = walk(cueC[k], k);
  for (const b of cueC.beats) if (b.t >= EXT.at - 1e-6) b.t += EXT.len + (b.t >= EXT.hushAt ? EXT.hush : 0);   // 原来的心跳挪到第二遍（含小节第一拍那一下）
  cueC.beats.push(...dup); cueC.beats.sort((a, b) => a.t - b.t); cueC.__ext = true;
}
// 解码后的音轨按同样的规则拼接
function extendBuffer(ac, b) {
  if (!EXT) return b;
  const sr = b.sampleRate, E = Math.round(EXT.at * sr), L = Math.round(EXT.len * sr), H = Math.round(EXT.hushAt * sr), HN = Math.round(EXT.hush * sr), X = Math.round(.35 * sr);
  const out = ac.createBuffer(b.numberOfChannels, b.length + L + HN, sr), dB = x => Math.pow(10, x / 20);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const s = b.getChannelData(c), o = out.getChannelData(c);
    o.set(s.subarray(0, E), 0);
    if (L) for (let i = 0; i < L + X; i++) {   // 第一遍：原样（尾巴带着门控的自然衰减再淡出 0.35 秒，盖在第二遍的那一记心跳下面）
      const k = i < L ? 1 : Math.cos((i - L) / X * Math.PI / 2) ** 2; o[E + i] += s[E + i] * k * dB(-1 + .5 * Math.min(1, i / L)); }
    for (let j = E; j < H; j++) { const u = Math.min(1, (j - E) / Math.max(1, L)); o[j + L] += s[j] * dB(L ? -.5 + 1 * u : 0); }   // 第一遍 −1→−0.5 dB，第二遍 −0.5→+0.5 dB：两遍连起来一路往上，但不抢重击的响度
    o.set(s.subarray(H), H + L + HN);                                                                              // 中间是 HN 个采样的真正的静
    for (let i = E; i < H + L; i++) { const v = o[i], a = Math.abs(v); if (a > .9) o[i] = Math.sign(v) * (.9 + .09 * Math.tanh((a - .9) / .09)); }   // 软限幅，不会削波
  }
  return out;
}
const mobile = matchMedia('(pointer: coarse)').matches;
const quality = qs.has('q') ? +qs.get('q') : mobile ? 1 : 2;
const PRO = 19, PULL0 = -15.6, PULL1 = -9.6, LAMP0 = -8.4;   // 序幕：NOËL 特写静静停 3.4 秒 → 退开看整扇窗（停稳）→ 停 1.2 秒 → 灯才开始升
const LOW = .55;                                   // 仰视：镜头真实上仰的比例（其余靠移轴补），竖线对称地往上收，显得高大                                   // 序幕秒数
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 关键帧：[[t, v], …]，段内平滑
const kf = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ss(k[i - 1][0], k[i][0], t)); return k[k.length - 1][1]; };
const C = cue, BAR = C.bar;                       // BAR[b] = 第 b 小节开始的秒数
const T = (b, e = 0) => { const i = Math.floor(b); return BAR[i] + (b - i + e / 6) * (BAR[i + 1] - BAR[i]); };
C.big.forEach(b => { b.light = Math.max(b.light, b.sound - .04); });   // 光和鼓点同时落下（第 1 跳原来早 0.4 秒，先白一下才听到）
const STILL0 = C.stillFrom, STRIKE = C.strike, FAR = 2000;

/* ---------- 渲染 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][quality]));
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(50, 1, .05, FAR);
const world = buildWorld(renderer, { quality, form, peaks: true });
const { scene, U } = world;
world.snow.visible = false;
U.uMistAz.value = 3.5; U.uMistV.value = 7; U.uMistK.value = .2;   // 雾：横向的、淡的，不再是竖的污痕
// 对岸：立体的村庄与松林，替换平面剪影
world.billboard.forEach(b => { if (b !== world.deer) b.visible = false; });
scene.add(buildVillage({ envMap: world.envMap, quality, avoid: [{ x: 0, z: 89, r: 22 }, ...[.16, .08, 0, -.08, -.16].map(o => ({ x: Math.cos(-Math.PI / 2 + o) * 104, z: Math.sin(-Math.PI / 2 + o) * 104, r: 15 }))] }).group);   // 窗所在的那间屋子周围不种树                       // 换成下面可以停住、倒流的雪
const xmas = buildChristmas({ world, quality }); world.tree.add(xmas.group);   // 圣诞的红：红球、红丝绒带、蝴蝶结
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality >= 1 ? 4 : 0 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* ================= 窗（占位）：序幕与最后的回望 ================= */
// 尺寸直接取正式版开场那扇窗的设计稿（390×844，窗洞 310 宽、半圆拱），1 设计单位 = WS 米
const WZ = 76, WW = 6.4, WS = WW / 310, WBOT = 2.85, WH = 684 * WS, WY = WBOT + WH / 2, ARCH_Y = WY + WH / 2 - WW / 2;
const ay = yd => WBOT + (744 - yd) * WS;            // 设计稿的 y → 世界 y
const room = new THREE.Group(); scene.add(room);
let sillY, windowFrame = null;
const gold = new THREE.MeshStandardMaterial({ color: 0xc8984e, metalness: .9, roughness: .3, envMap: world.envMap, emissive: 0x3a2008 });
{
  // 窗：立体的工艺品画框（轮廓沿用正式版的窗）；墙上给它留出位置
  const frame3 = buildWindowFrame({ envMap: world.envMap, quality, plaqueStrokes: PLAQUE_STROKES, open: { w: WW, h: WH } });
  frame3.group.position.set(0, WBOT, WZ); room.add(frame3.group); windowFrame = frame3;
  const FX = frame3.outer.x, FY0 = WBOT + frame3.outer.bottom, FY1 = WBOT + frame3.outer.top;
  const wallS = new THREE.Shape(); wallS.moveTo(-15, -1); wallS.lineTo(15, -1); wallS.lineTo(15, 22); wallS.lineTo(-15, 22); wallS.closePath();
  const hole = new THREE.Path(); hole.moveTo(-FX, FY0); hole.lineTo(-FX, FY1); hole.lineTo(FX, FY1); hole.lineTo(FX, FY0); hole.closePath();
  wallS.holes.push(hole);
  // 屋里的灯：暖的，从侧上方照着铜框，让线脚和卷须有高光
  const key = new THREE.PointLight(0xffb070, 22, 30, 1.5); key.position.set(-4.5, WBOT + 11, WZ + 7); room.add(key);
  const fillL = new THREE.PointLight(0xffa060, 8, 24, 1.5); fillL.position.set(5, WBOT + 3, WZ + 6); room.add(fillL);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(wallS, 24), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: .9, emissive: 0x1a0f08, side: THREE.DoubleSide }));
  wall.position.z = WZ; room.add(wall);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(WW + .6, .16, .9), new THREE.MeshStandardMaterial({ color: 0x3e1219, roughness: .6, metalness: .1, emissive: 0x12040a })); sill.position.set(0, WBOT - .08, WZ + .45); room.add(sill);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(WW + .7, .05, .05), gold); lip.position.set(0, WBOT + .005, WZ + .9); room.add(lip);
  sillY = WBOT;
  // 屋子本身：没有前墙的盒子（前墙就是上面那面带窗的墙）；从湖上看进窗里，是一间点着灯的暖屋
  const roomMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: .9, emissive: 0x140a05 });
  const RW = 30, RH = 22, RD = 26;
  for (const [w, h, x, y, z, ry, rx] of [[RW, RH, 0, RH / 2, WZ + RD, Math.PI, 0], [RD, RH, -RW / 2, RH / 2, WZ + RD / 2, Math.PI / 2, 0], [RD, RH, RW / 2, RH / 2, WZ + RD / 2, -Math.PI / 2, 0], [RW, RD, 0, RH, WZ + RD / 2, 0, Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), roomMat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); room.add(m);
  }
  // 屋里的地板：深色的木头，窗下一块暖的光
  const floorC = document.createElement("canvas"); floorC.width = 512; floorC.height = 512; { const g = floorC.getContext("2d"); g.fillStyle = "#1a0e09"; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#1f110b" : "#170c08"; g.fillRect(i * 32, 0, 31, 512); g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(i * 32 + 31, 0, 1, 512); } }
  const floorTex = new THREE.CanvasTexture(floorC); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .55, metalness: .1 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, .04, WZ + 15); room.add(floor);

  const lamp = new THREE.PointLight(0xffa860, 10, 18, 1.6); lamp.position.set(-3, WBOT + 1.5, WZ + 6); room.add(lamp);
  // 屋里深处的一面暖墙：从湖上望进窗，看到的是点着灯的屋子，不是一个黑洞（屋里往外看时这面墙在身后，看不见）
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(RW, RH), new THREE.MeshBasicMaterial({ map: (() => {
    // 一池暖光，四周暗下去；下半截是壁炉台那样一道更亮的光带
    const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d');
    g.fillStyle = '#1c0d06'; g.fillRect(0, 0, 256, 192);
    let r = g.createRadialGradient(128, 140, 4, 128, 130, 150); r.addColorStop(0, 'rgba(255,170,90,.95)'); r.addColorStop(.35, 'rgba(170,85,35,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 192);
    for (const [x, y, s] of [[60, 70, 40], [196, 70, 40]]) { r = g.createRadialGradient(x, y, 1, x, y, s); r.addColorStop(0, 'rgba(255,190,110,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 192); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() })); backGlow.position.set(0, RH / 2, WZ + RD - .05); backGlow.rotation.y = Math.PI; room.add(backGlow);
  room.add(buildCottageExterior({ envMap: world.envMap, W: RW, H: RH, D: RD, z: WZ, win: { w: WW, bot: WBOT, h: WH } }));
}
// 窗扇：铅条镶的玻璃（和正式版的窗同一种金），开门之前玻璃上有一层薄霜
const DOOR_H = WH - WW / 2;                         // 窗扇只到拱的起点；拱上那块是固定的
// （画到 1024 宽、所有线和点按比例加粗：原来 320 宽时，交点上的小金点和铅条只有一两个像素，镜头一动就闪）
const doorTex = (() => { const K = 3.2, w = Math.round(320 * K), h = Math.round(w * DOOR_H / (WW / 2)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.scale(K, K); const W0 = 320, H0 = h / K;
  const fr = g.createRadialGradient(W0 * .5, H0 * .55, W0 * .1, W0 * .5, H0 * .5, H0 * .6); fr.addColorStop(0, 'rgba(200,220,240,.05)'); fr.addColorStop(1, 'rgba(210,225,240,.32)'); g.fillStyle = fr; g.fillRect(0, 0, W0, H0);
  g.strokeStyle = '#e3c77c'; g.lineWidth = 3.6; const step = W0 / 4;
  g.save(); g.beginPath(); g.rect(14, 14, W0 - 28, H0 - 28); g.clip();
  for (let k = -H0 / step; k < W0 / step + H0 / step; k++) { g.beginPath(); g.moveTo(k * step, 0); g.lineTo(k * step + H0, H0); g.stroke(); g.beginPath(); g.moveTo(k * step, 0); g.lineTo(k * step - H0, H0); g.stroke(); }
  g.restore(); g.fillStyle = '#e3c77c'; for (let y = step / 2; y < H0; y += step * .5) for (let x = (Math.round(y / (step * .5)) % 2) * step / 2; x <= W0; x += step) { g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); }
  g.lineWidth = 12; g.strokeStyle = '#c9a24e'; g.strokeRect(6, 6, W0 - 12, H0 - 12); g.lineWidth = 2; g.strokeStyle = '#7d5f27'; g.strokeRect(13, 13, W0 - 26, H0 - 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; })();
const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, transparent: true, depthWrite: false, roughness: .55, metalness: .25, emissive: 0xffffff, emissiveMap: doorTex, emissiveIntensity: .22, side: THREE.DoubleSide });
const doors = [-1, 1].map(sd => {
  const pivot = new THREE.Group(); pivot.position.set(sd * WW / 2, WBOT + DOOR_H / 2, WZ + .06); room.add(pivot);
  const d = new THREE.Mesh(new THREE.PlaneGeometry(WW / 2, DOOR_H), doorMat); d.position.x = -sd * WW / 4; pivot.add(d); return pivot;
});
// 系住两扇窗的丝绒蝴蝶结：两个耳、一个结、两条飘带
const bow = new THREE.Group(), bowP = { loops: [], tails: [], knot: null };
{ const velvet = new THREE.MeshPhysicalMaterial({ color: 0x8a1420, roughness: .6, sheen: 1, sheenColor: new THREE.Color(0xff6070), sheenRoughness: .4, emissive: 0x200306 });
  for (const sd of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(.2, .055, 10, 32), velvet); loop.scale.set(1.25, .8, .45); loop.position.set(sd * .24, .04, 0); loop.rotation.z = sd * .25; bow.add(loop); bowP.loops.push(loop);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, .02), V(sd * .1, -.25, .05), V(sd * .06, -.5, .03), V(sd * .14, -.75, .06)]), 20, .045, 8), velvet); tail.scale.z = .45; bow.add(tail); bowP.tails.push(tail); }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), velvet); knot.scale.set(1, 1.2, .7); bow.add(knot); bowP.knot = knot; }
bow.position.set(0, WBOT + DOOR_H * .55, WZ + .2); room.add(bow);
const winStarPos = V(0, ay(146), WZ + .12);         // 正式版窗里那颗星的位置
const winStar = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 16 }, (_, k) => { const a = k / 16 * Math.PI * 2 - Math.PI / 2, r = (k % 2 ? .42 : k % 4 ? .78 : 1) * .5; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }))), new THREE.MeshBasicMaterial({ color: 0x302010 })); winStar.position.copy(winStarPos); room.add(winStar);
// 提灯：用前面五关里那盏同一款灯（黄铜底座、四根细柱、玻璃罩、穹顶盖和提环、会颤的水滴形火苗）
const lantern = new THREE.Group(), lanModel = buildLantern(), lanLight = lanModel.light; room.add(lantern);
lanModel.group.scale.setScalar(1.25 * 2.6); lantern.add(lanModel.group); lanLight.intensity = 6; lanLight.distance = 8;
// 窗台上：第 5 关留下的那棵十字交叉的小树，罩在玻璃罩里（序幕开头玻璃罩淡去、小树收起）
const globe = new THREE.Group(); globe.position.set(-1.5, sillY, WZ + .45); room.add(globe);
const domeMat = new THREE.MeshStandardMaterial({ color: 0xcfe0ff, transparent: true, opacity: .16, roughness: .05, metalness: .9, envMap: world.envMap, envMapIntensity: 2, depthWrite: false });
const dome = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.position.y = .12; dome.scale.y = 1.35; globe.add(dome);
globe.add(new THREE.Mesh(new THREE.CylinderGeometry(.46, .5, .12, 32), new THREE.MeshStandardMaterial({ color: 0x3e1219, roughness: .5, emissive: 0x12040a })));
{ const rim = new THREE.Mesh(new THREE.TorusGeometry(.44, .02, 6, 48), gold); rim.rotation.x = Math.PI / 2; rim.position.y = .1; globe.add(rim); }
const domeTree = new THREE.Group(); domeTree.position.y = .1; globe.add(domeTree);
{ const c = document.createElement('canvas'); c.width = 128; c.height = 192; const g = c.getContext('2d'); g.translate(64, 100); g.scale(.95, 1.4); g.fillStyle = '#e3c77c'; FIG.fir(g);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tx, alphaTest: .5, side: THREE.DoubleSide, metalness: .8, roughness: .3, envMap: world.envMap, emissive: 0x3a2008 });
  for (const a of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.5, .75), m); p.position.y = .37; p.rotation.y = a; domeTree.add(p); } }
// 屋里：窗台后沿躺着一条松枝与冬青（不挡铭牌），两头各一个小红结；窗左边墙上挂一个花环
{ const gm = greenMaterials(world.envMap);
  const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(V(lerp(-WW / 2 - .1, WW / 2 + .1, u), sillY + .12 + .05 * Math.sin(u * 19), WZ + .16 + .05 * Math.sin(u * 13))); }
  room.add(evergreen(new THREE.CatmullRomCurve3(pts), { r: .16, density: 70, berries: .9, seed: 21, mats: gm }));
  const w = wreath(1.25, gm, { thick: .26, seed: 23, bowScale: .8 }); w.position.set(-(windowFrame.outer.x + 2.4), WBOT + 7.5, WZ + .12); room.add(w);
  const w2 = wreath(1.25, gm, { thick: .26, seed: 25, bowScale: .8 }); w2.position.set(windowFrame.outer.x + 2.4, WBOT + 7.5, WZ + .12); room.add(w2); }
function roomAt(t) {
  domeMat.opacity = .16 * (1 - ss(PULL0 - .9, PULL0 + .6, t)); dome.visible = t < PULL0 + .6; domeTree.scale.setScalar(1 - ss(PULL0 - .2, PULL0 + .4, t) + 1e-3);
  // 提灯升到星的正下方停住，然后整盏灯轻轻往上一送、收成一点，融进星里（星同时亮起）；不在星前面晃，不会一遮一露地闪
  const up = ss(LAMP0, -4.8, t), mg = ss(-4.7, -3.6, t);
  lantern.position.set(lerp(1.6, 0, up), lerp(lerp(sillY + .3, winStarPos.y - .95, up), winStarPos.y, mg) + Math.sin(t * 1.2) * .05 * up * (1 - ss(-5.6, -4.8, t)), WZ + lerp(lerp(.55, .5, up), .2, mg));
  lantern.scale.setScalar(Math.max(1e-3, 1 - mg)); lanLight.intensity = 6 * (1 - mg); lanModel.flame.material.uniforms.uTime.value = t;
  const lit = Math.max(ss(-4.4, -3.4, t), ss(C.windowArrive - .4, C.windowArrive + .6, t));
  winStar.material.color.setRGB(.19 + 1.6 * lit, .12 + 1.2 * lit, .06 + .6 * lit);
  // 蝴蝶结被解开：右边的飘带被轻轻一拉、拉长，两个耳先后从结里抽出来、缩没；结松成一个小折；
  // 然后整条带子从窗扇上滑下来，带着空气阻力飘落（左右轻摆、慢慢翻转），落到窗台上平躺。窗扇随后打开
  { const pu = 1 + .1 * Math.sin(t * 3.5) * ss(-3.6, -3.0, t) * (1 - ss(-3.0, -2.7, t));
    const pull = ss(-3.0, -2.1, t);
    bowP.loops.forEach((l, i) => { const sd = i ? 1 : -1, u = ss(-3.0 + i * .3, -2.35 + i * .3, t);
      l.position.set(sd * .24 * (1 - u), .04 - .03 * u, 0); l.scale.set(1.25 * (1 - .92 * u) + .01, .8 * (1 - .9 * u) + .01, .45); l.rotation.z = sd * (.25 + .6 * u); });
    bowP.tails.forEach((tl, i) => { const sd = i ? 1 : -1; tl.scale.y = 1 + (sd > 0 ? .7 : .25) * pull; tl.rotation.z = sd * .18 * pull; });
    bowP.knot.scale.set(1 - .45 * pull, 1.2 - .6 * pull, .7);
    // 飘落像一片叶子/一条丝带：左右滑翔、往运动方向侧倾，摆到两头时几乎停住、经过中间时下落最快；两条飘带一直在抖
    const T0 = -2.0, y0 = WBOT + DOOR_H * .55, yl = WBOT + .08, w = 1.7, vt = 1.7;
    bowP.tails.forEach((tl, i) => { tl.rotation.x = 0; });
    if (t <= T0) { bow.position.set(0, y0, WZ + .2); bow.rotation.set(0, 0, 0); }
    else { const dt = t - T0; let y = y0, x = 0, tl = -1, k = 0, n = Math.ceil(dt / .02);
      for (let j = 1; j <= n; j++) { const tt = Math.min(dt, j * .02), h = tt - k; k = tt; const ramp = 1 - Math.exp(-tt * 2.2);
        y -= vt * ramp * (.65 + .35 * Math.abs(Math.cos(w * tt))) * h; if (y <= yl) { y = yl; tl = tt; break; } }
      const dd = tl > 0 ? tl : dt, amp = .22 * (1 - Math.exp(-dd * 1.2)), sw = Math.sin(w * dd), cw = Math.cos(w * dd), flat = tl > 0 ? ss(0, .5, dt - tl) : 0;
      bow.position.set(amp * sw, y, WZ + .2 + .5 * ss(0, 3, dd));
      bow.rotation.set(lerp(.08 * Math.sin(w * 2 * dd), -Math.PI / 2, flat), .18 * dd, lerp(.32 * cw * (1 - Math.exp(-dd * 1.5)), .3, flat));
      bowP.tails.forEach((tl2, i) => { const sd = i ? 1 : -1, fl = (1 - flat) * Math.min(1, dd * 2);
        tl2.rotation.z = sd * .18 + fl * (.12 * Math.sin(dd * 3.1 + i * 1.7) + .1 * cw);
        tl2.rotation.x = fl * .1 * Math.sin(dd * 2.6 + i * 2.3); }); }
    bow.scale.setScalar(pu); }
  const open = ss(-1.5, 2, t) * (1 - ss(CLOSE0, CLOSE1, t));
  doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * -open * 1.9; });
}

/* ================= 地平线上的五个小布景与五团火 ================= */
const DIO = [
  { az: -Math.PI / 2 + .16, fig: 'house', kind: 'paper' }, { az: -Math.PI / 2 + .08, fig: 'deer', kind: 'shadow' },
  { az: -Math.PI / 2, fig: 'fir', kind: 'globe' }, { az: -Math.PI / 2 - .08, fig: 'cat', kind: 'felt' }, { az: -Math.PI / 2 - .16, fig: 'chapel', kind: 'glass' },
];
const DIOR = buildDioramas({ envMap: world.envMap, FIG });
DIO.forEach(d => {
  d.pos = V(Math.cos(d.az) * 104, 2.2, Math.sin(d.az) * 104);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 70); g.scale(.75, .75); g.fillStyle = '#ffcf8a'; g.strokeStyle = '#ffcf8a'; g.lineCap = 'round'; FIG[d.fig](g);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  { const dm = DIOR.make(d.kind); dm.root.position.set(d.pos.x, 0, d.pos.z); dm.root.rotation.y = Math.atan2(-d.pos.x, -d.pos.z); scene.add(dm.root); d.model = dm; }
  d.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0x000000, transparent: true, depthWrite: false })); d.sprite.scale.set(4, 4, 1); d.sprite.position.copy(d.pos); scene.add(d.sprite);
  d.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); d.halo.scale.set(9, 9, 1); d.halo.position.copy(d.pos); scene.add(d.halo);
});
// 出发时间来自音轨；到达树脚时间错开；最后都被底座吞没
const ARR = [C.flames.merge + .3, C.flames.merge + 1.4, C.flames.merge + 2.4, C.flames.merge + 3.6, C.flames.merge - .2];
const SWALLOW = C.flames.swallowed;
const TRAIL = 70;
// 五团火：同一族暖光，但各带一点自己材料的色温（纸偏奶油、影偏深琥珀、雪偏冷白、毡偏玫瑰、玻璃偏金）
const FCOL = { paper: [1.0, .76, .46], shadow: [1.0, .5, .2], snow: [.9, .88, .95], felt: [1.0, .56, .42], glass: [1.0, .72, .3] };
const flames = DIO.map((d, i) => {
  const fc = FCOL[d.kind] || [1.0, .66, .3]; d.halo.material.color.setRGB(fc[0], fc[1] * .92, fc[2] * .8);
  const pos = new Float32Array(TRAIL * 3), a = new Float32Array(TRAIL);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uPix: { value: renderer.getPixelRatio() }, uSize: { value: d.kind === 'felt' ? 2.2 : d.kind === 'glass' ? 1.1 : 1.5 }, uSharp: { value: d.kind === 'glass' ? 1 : 0 }, uCol: { value: new THREE.Color(...fc) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aA; uniform float uPix, uSize; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(uPix * uSize * (6.0 + 26.0 * aA) * 12.0 / -mv.z, 140.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uSharp; uniform vec3 uCol; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float core = exp(-d * d * 5.0); float cross_ = uSharp * (exp(-abs(q.x) * 40.0) + exp(-abs(q.y) * 40.0)) * (1.0 - d);
      gl_FragColor = vec4(uCol * (core + cross_ * .8) * vA * 1.4, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  return { i, d, kind: d.kind, dep: C.flames.depart[i], arr: ARR[i], pts, pos, a };
});
function flamePos(f, t, out) {
  const start = f.d.pos, entry = V(Math.cos(f.d.az + .9) * 13, 1.4, Math.sin(f.d.az + .9) * 13);
  if (t < f.dep) return out.copy(start);
  if (t < f.arr) {
    let p = (t - f.dep) / (f.arr - f.dep);
    p = f.kind === 'glass' ? p * p * (3 - 2 * p) : f.kind === 'felt' ? Math.pow(p, .85) : p;
    const mid = start.clone().lerp(entry, .5); mid.y += f.kind === 'shadow' ? 0 : 9;
    out.copy(start).multiplyScalar((1 - p) * (1 - p)).addScaledVector(mid, 2 * (1 - p) * p).addScaledVector(entry, p * p);
    const dir = entry.clone().sub(start).normalize(), side = V(-dir.z, 0, dir.x);
    if (f.kind === 'paper') { out.addScaledVector(side, Math.sin(p * Math.PI * 9) * 3 * (1 - p)); out.y += Math.abs(Math.sin(p * Math.PI * 4.5)) * 2 * (1 - p); }
    if (f.kind === 'shadow') out.y = .4 + Math.abs(Math.sin(p * Math.PI * 7)) * 2.6 * (1 - .5 * p);
    if (f.kind === 'globe') { const a = p * Math.PI * 18; out.addScaledVector(side, Math.cos(a) * 1.8); out.y += Math.sin(a) * 1.8; }
    if (f.kind === 'felt') { out.addScaledVector(side, Math.sin(p * Math.PI * 2) * 1.5); out.y += Math.sin(p * Math.PI * 3) * .8; }
    return out;
  }
  // 到了树脚：带着惯性绕底座越转越紧、越转越低，最后被底座吞没
  const u = Math.min(1, (t - f.arr) / Math.max(.5, SWALLOW - f.arr));
  const r = lerp(13, 1.2, Math.pow(u, .7)), th = f.d.az + .9 + (t - f.arr) * (1.1 + 2.6 * u) + f.i * 1.2566 * ss(0, .3, u);
  return out.set(Math.cos(th) * r, lerp(1.4, 1.6, u) + Math.sin(u * 9 + f.i) * .5 * (1 - u), Math.sin(th) * r);
}
const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
function updateFlames(t) {
  for (const f of flames) {
    const alive = t >= f.dep - .8 && t < SWALLOW + .05;
    for (let k = 0; k < TRAIL; k++) {
      const tk = t - k * (f.kind === 'felt' ? .03 : f.kind === 'glass' ? .01 : .02);
      flamePos(f, Math.max(f.dep, tk), tmp);
      f.pos.set([tmp.x, tmp.y, tmp.z], k * 3);
      f.a[k] = alive ? Math.pow(1 - k / TRAIL, f.kind === 'felt' ? 1.2 : 2.2) * ss(f.dep - .8, f.dep + .5, t) * (k === 0 ? 1.4 : .6) : 0;
    }
    f.pts.geometry.attributes.position.needsUpdate = true; f.pts.geometry.attributes.aA.needsUpdate = true;
    // 光晕按离镜头的远近缩放：远看是地平线上的一点暖光，近景里不能把整个布景糊成一片
    const cd = camera.position.distanceTo(f.d.pos), near = Math.min(1, Math.max(.22, cd / 45));
    f.d.halo.scale.setScalar(9 * near);
    f.d.halo.material.opacity = .9 * ss(f.dep - 2.5, f.dep - .2, t) * (1 - ss(f.dep, f.dep + 4, t) * .85) * Math.min(1, Math.max(.08, (cd - 5) / 25));
    f.d.sprite.visible = false; f.d.model.setLit(ss(f.dep - 2.5, f.dep - .2, t) * (1 - ss(f.dep, f.dep + 5, t) * .7));
  }
}

/* ================= 冰下的根（贴图：从树脚分叉奔向湖岸，五条主根指向五团火来的方向） ================= */
{
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  const r = rng(77), k = N / 180;                 // 1 米 = k 像素；湖半径 90 → 512
  const segs = [];
  function grow(x, z, a, len, w, depth) {
    let px = x, pz = z;
    const n = Math.max(3, Math.floor(len / 3));
    for (let i = 0; i < n; i++) {
      a += (r() - .5) * .5; const st = len / n;
      const nx = px + Math.cos(a) * st, nz = pz + Math.sin(a) * st;
      if (Math.hypot(nx, nz) > 88) break;
      segs.push([px, pz, nx, nz, w]); px = nx; pz = nz;
      if (depth < 4 && r() < .22) grow(px, pz, a + (r() < .5 ? -1 : 1) * (.4 + r() * .6), len * (.35 + r() * .3), w * .6, depth + 1);
    }
  }
  DIO.forEach(d => grow(Math.cos(d.az) * 2.5, Math.sin(d.az) * 2.5, d.az, 92, 1.0, 0));
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .3; grow(Math.cos(a) * 2.5, Math.sin(a) * 2.5, a, 60 + r() * 30, .7, 1); }
  for (const [pass, col, wm] of [[0, 'rgba(255,0,0,.10)', 7], [1, 'rgba(255,0,0,.35)', 2.6], [2, 'rgba(255,0,0,1)', .9]]) {
    g.strokeStyle = col; for (const [x0, z0, x1, z1, w] of segs) { g.lineWidth = Math.max(.8, w * wm * k * .5); g.beginPath(); g.moveTo((x0 / 180 + .5) * N, (z0 / 180 + .5) * N); g.lineTo((x1 / 180 + .5) * N, (z1 / 180 + .5) * N); g.stroke(); }
  }
  // 细的毛细（G 通道）
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(0,255,0,.5)'; g.lineWidth = 1;
  for (let i = 0; i < 900; i++) { const s = segs[Math.floor(r() * segs.length)]; const a = r() * Math.PI * 2, l = 1 + r() * 3; g.beginPath(); g.moveTo((s[2] / 180 + .5) * N, (s[3] / 180 + .5) * N); g.lineTo(((s[2] + Math.cos(a) * l) / 180 + .5) * N, ((s[3] + Math.sin(a) * l) / 180 + .5) * N); g.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; tx.needsUpdate = true;
  U.uRootTex.value = tx;
}

/* ================= 雪：能停住、能倒流的雪（远场一套，镜头穿过的近场一套） ================= */
// 雪的"时钟"：下落量与上升量都是速度对时间的积分，预先算成表，任意时刻都能直接查（拖动、跳转也对）
const DT = 1 / 30, TBL0 = -PRO - 2, TBL1 = C.end + 20, NT = Math.ceil((TBL1 - TBL0) / DT);
const fallCum = new Float32Array(NT), upCum = new Float32Array(NT);
const H3 = C.big[2].sound;
function fallSpeed(t) {
  if (t >= STILL0 && t < STRIKE) return 0;
  if (t < STRIKE) return 1 - .9 * ss(H3, STILL0 - .2, t);     // 第 3 跳之后，雪越落越慢（重力在松开）
  return .55 * ss(C.snowFalls, C.snowFalls + 4, t);            // 慈：重新慢慢落下
}
function upSpeed(t) { return t < STRIKE ? 0 : 2.4 * ss(STRIKE, STRIKE + 1.2, t) * (1 - ss(C.snowFalls - 1.5, C.snowFalls + 1.5, t)); }
for (let i = 1; i < NT; i++) { const t = TBL0 + i * DT; fallCum[i] = fallCum[i - 1] + fallSpeed(t) * DT; upCum[i] = upCum[i - 1] + upSpeed(t) * DT; }
const look = (arr, t) => { const x = (t - TBL0) / DT, i = Math.max(0, Math.min(NT - 2, Math.floor(x))), f = Math.min(1, Math.max(0, x - i)); return arr[i] + (arr[i + 1] - arr[i]) * f; };
// "世界的时钟"：静止的时候连星星的闪烁、火苗的抖动都停
const wclock = t => t < STILL0 ? t : t < STRIKE ? STILL0 : t - (STRIKE - STILL0);

function snowSet(n, box, H, size, seed) {
  const p = new Float32Array(n * 3), s = new Float32Array(n), r = rng(seed);
  for (let i = 0; i < n; i++) { const b = box(r); p.set(b, i * 3); s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uFall: { value: 0 }, uUp: { value: 0 }, uDrift: { value: 0 }, uH: { value: H }, uSize: { value: size }, uPix: { value: renderer.getPixelRatio() }, uWarm: { value: 0 }, uA: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; uniform float uFall, uUp, uDrift, uH, uSize, uPix, uWarm; varying float vA; varying float vW; varying float vSz;
      void main(){ vec3 p = position;
        float y0 = p.y;
        p.y = mod(y0 - uFall * (.55 + aS * .8) + uUp * (.6 + aS * .9), uH);
        p.x += sin(uDrift * .4 + aS * 30.0) * 1.2 + uDrift * .25; p.z += cos(uDrift * .3 + aS * 20.0) * .8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = smoothstep(0.0, .6, p.y) * smoothstep(uH, uH * .85, p.y) * smoothstep(220.0, 8.0, -mv.z) * smoothstep(.15, .8, -mv.z);
        vW = uWarm * (.35 + .65 / (1.0 + pow(length(p.xz) / 30.0, 2.0)));
        gl_PointSize = min(uSize * uPix * (.45 + 1.7 * aS * aS * aS) * 34.0 / -mv.z, 64.0); vSz = gl_PointSize / uPix; gl_Position = projectionMatrix * mv; }`,   // 大小不一：多数细小，少数大片
    fragmentShader: `varying float vA; varying float vW; varying float vSz; uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      vec3 col = mix(vec3(.75,.8,.9), vec3(1.0,.78,.5) * 1.6, vW);
      float soft = mix(1.0 - d * d, smoothstep(1.0, .0, d) * .5, smoothstep(10.0, 36.0, vSz));   // 镜头前的大片是虚的：更软、更淡
      gl_FragColor = vec4(col, soft * vA * uA * (.55 + .5 * vW)); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
}
const SN = [7000, 14000, 24000][quality];
const snowFar = snowSet(SN, r => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 120; return [Math.cos(a) * d, r() * 70, Math.sin(a) * d]; }, 70, 1.6, 4);
// 近场：镜头在"静止"那一镜穿过的地方（鹿和树之间），密一些、片大一些
const snowNear = snowSet([1500, 3000, 4500][quality], r => [-9 + r() * 14, r() * 12, 4 + r() * 26], 12, 1.0, 9);

/* ================= 树冠上的浑天仪：三道铜环，合着时藏在星后像花苞，显现时张开、各自慢慢转 ================= */
const brass = new THREE.MeshStandardMaterial({ color: 0xc89a52, metalness: 1, roughness: .3, envMap: world.envMap, emissive: 0x2a1004 });
const beadMat = new THREE.MeshBasicMaterial({ color: 0xffb060 });
const starY = world.star.position.y;
const RINGS = [{ r: 2.5, tilt: [1.25, 0], spin: .07 }, { r: 3.1, tilt: [.85, 1.05], spin: -.05 }, { r: 3.7, tilt: [.45, 2.1], spin: .035 }];
const armi = new THREE.Group(); armi.position.y = starY; world.tree.add(armi);
RINGS.forEach((R, i) => {
  const pivot = new THREE.Group(); armi.add(pivot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R.r, .065, 8, 96), brass); pivot.add(ring);
  // 环上的细铜枝：和树枝同一种语言（短的弯钩），不是机械刻度
  for (let k = 0; k < 18; k++) {
    const a = k / 18 * Math.PI * 2, curl = new THREE.Mesh(new THREE.TorusGeometry(.22, .025, 5, 12, Math.PI * 1.3), brass);
    curl.position.set(Math.cos(a) * R.r, Math.sin(a) * R.r, 0); curl.rotation.z = a + Math.PI / 2; curl.scale.setScalar(.8 + .4 * (k % 3) / 2); ring.add(curl);
    if (k % 3 === 0) { const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), beadMat.clone()); b.position.set(Math.cos(a) * (R.r + .25), Math.sin(a) * (R.r + .25), 0); ring.add(b); }
  }
  R.pivot = pivot; R.ring = ring;
});
// 环和星之间的连接：两根弯的铜枝，从星的尖上长出来托住环
function updateArmillary(t) {
  const open = ss(STRIKE + .2, STRIKE + 3.2, t) * (1 - ss(C.collapse, C.collapse + 4.5, t));
  armi.visible = open > .002;
  const wt = Math.max(0, t - STRIKE);
  RINGS.forEach((R, i) => {
    // 合着：环面与星同面、缩到 .3；张开：倾斜到各自的角度，并且绕竖轴慢慢进动
    R.pivot.rotation.set(lerp(0, R.tilt[0], open), lerp(0, R.tilt[1], open) + wt * R.spin * open, 0);
    R.pivot.scale.setScalar(lerp(.3, 1, Math.pow(open, .7)));
    R.ring.rotation.z = wt * R.spin * 2.2;
    R.ring.children.forEach(c => c.material === beadMat || !c.material.color ? 0 : c.material.color.setRGB(1, .7 + .3 * open, .38 + .4 * open));
  });
}
// 轨道上的雪：只在树冠附近，沿三道环的平面排成细带
const ORB = [600, 1200, 2000][quality];
const orbMat = (() => {
  const p = new Float32Array(ORB * 3), r = rng(21);
  for (let i = 0; i < ORB; i++) p.set([i % 3, r() * Math.PI * 2, 4 + r() * 3.2 + (i % 3) * .8], i * 3);   // [环序号, 起始角, 半径]
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uK: { value: 1 }, uPix: { value: renderer.getPixelRatio() }, uM0: { value: new THREE.Matrix4() }, uM1: { value: new THREE.Matrix4() }, uM2: { value: new THREE.Matrix4() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT, uPix, uK; uniform mat4 uM0, uM1, uM2; varying float vA;
      void main(){ int k = int(position.x + .5); float a = position.y + uT * (.12 + .05 * float(k)) * (mod(position.y * 7.0, 2.0) > 1.0 ? 1.0 : 1.08);
        float r = position.z * uK; vec4 q = vec4(cos(a) * r, sin(a) * r, sin(position.y * 31.0) * .18, 1.0);
        mat4 M = k == 0 ? uM0 : k == 1 ? uM1 : uM2; vec4 w = M * q; vec4 mv = viewMatrix * w;
        vA = .5 + .5 * sin(position.y * 53.0 + uT * 2.0);
        gl_PointSize = min(uPix * 14.0 / -mv.z, 6.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vec3(1.0,.78,.5) * (1.0 - d) * vA * uA, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
})();

/* ================= 冲击：贴着冰面散开的雪尘环；远处森林被抖落的雪浪 ================= */
function dustRing(n, seed) {
  const p = new Float32Array(n * 3), r = rng(seed);
  for (let i = 0; i < n; i++) p.set([r() * Math.PI * 2, r(), r()], i * 3);       // [角, 径向抖动, 高度种子]
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uR: { value: 0 }, uW: { value: 3 }, uHt: { value: 1.2 }, uA: { value: 0 }, uSize: { value: 1 }, uPix: { value: renderer.getPixelRatio() }, uWarm: { value: .5 } },
    transparent: true, depthWrite: false,
    vertexShader: `uniform float uR, uW, uHt, uSize, uPix; varying float vA;
      void main(){ float r = uR - position.y * uW; vec3 p = vec3(cos(position.x) * r, .1 + position.z * position.z * uHt * (1.0 - position.y * .5), sin(position.x) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = (1.0 - position.y) * step(1.0, uR);
        gl_PointSize = min(uSize * uPix * 40.0 / -mv.z, 48.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA, uWarm; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(mix(vec3(.8,.85,.95), vec3(1.0,.75,.5), uWarm), (1.0 - d * d) * vA * uA * .5); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
}
const ring1 = dustRing([1500, 3000, 5000][quality], 31), ring2 = dustRing([2000, 4000, 7000][quality], 32), ring3 = dustRing([2500, 5000, 8000][quality], 33);
function updateRings(t) {
  const [b1, b2, b3] = C.big;
  const u1 = lin(b1.light, b1.light + 4, t); ring1.uniforms.uR.value = 3 + 50 * Math.pow(u1, .55); ring1.uniforms.uA.value = (1 - u1) * (t > b1.light ? 1 : 0); ring1.uniforms.uHt.value = 1.5 + 2 * u1; ring1.uniforms.uSize.value = 1.4;
  const u2 = lin(b2.light, b2.light + 4.5, t); ring2.uniforms.uR.value = 4 + 90 * Math.pow(u2, .6); ring2.uniforms.uA.value = (1 - u2) * (t > b2.light ? 1 : 0); ring2.uniforms.uHt.value = 2 + 3 * u2; ring2.uniforms.uW.value = 5; ring2.uniforms.uSize.value = 1.8;
  // 第 3 跳：在湖外的森林里，一圈被抖落的雪浪往外推（更远、更高、更慢）
  const u3 = lin(b3.light, b3.light + 7, t); ring3.uniforms.uR.value = 92 + 170 * Math.pow(u3, .7); ring3.uniforms.uA.value = (1 - u3) * (t > b3.light ? 1 : 0) * .9; ring3.uniforms.uHt.value = 6 + 10 * u3; ring3.uniforms.uW.value = 14; ring3.uniforms.uSize.value = 5;
}

/* ================= 霜壳剥落：特写那根枝上的霜晶随着心跳崩开、升起 ================= */
const angTo = az => Math.abs(Math.atan2(Math.sin(az - Math.PI / 2), Math.cos(az - Math.PI / 2)));
const macroF = world.fronds.filter(f => f.main && f.y > 3.5 && f.y < 8).sort((a, b) => angTo(a.az) - angTo(b.az))[0] || world.fronds[0];
const macroPt = V(.45, 0, -macroF.droop * .2).applyMatrix4(macroF.matrix);
const macroN = V(0, 0, 1).transformDirection(macroF.matrix); if (macroN.y < 0) macroN.negate();
const frostMat = (() => {
  const n = [700, 1400, 2200][quality], p = new Float32Array(n * 3), r = rng(55);
  const ax = V(1, 0, 0).transformDirection(macroF.matrix), ay = V(0, 1, 0).transformDirection(macroF.matrix);
  // 霜壳：铺在镜头看到的这一片下层枝上（不只一根枝）
  for (let i = 0; i < n; i++) { const a = Math.atan2(macroPt.z, macroPt.x) + (r() - .5) * 1.1, y = 1.2 + r() * 9, rr = radiusAt(Math.max(0, Math.min(1, (y - 2.9) / (world.FOLIAGE1 - 2.9)))) * (.7 + r() * .35); p.set([Math.cos(a) * rr, y, Math.sin(a) * rr], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uAge: { value: 99 }, uN: { value: macroN }, uPix: { value: renderer.getPixelRatio() }, uA: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uAge, uPix; uniform vec3 uN; varying float vA;
      void main(){ float s = fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5); float age = uAge - s * .35;
        vec3 p = position + uN * max(0.0, age) * (.35 + s * .6) + vec3(0.0, 1.0, 0.0) * max(0.0, age) * max(0.0, age) * .5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = age < 0.0 ? .35 : exp(-age * 1.2);
        gl_PointSize = min(uPix * (1.0 + s * 2.0) * 46.0 / -mv.z, 26.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; uniform float uA; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float star = exp(-abs(q.x) * 30.0) + exp(-abs(q.y) * 30.0); gl_FragColor = vec4(vec3(.85,.92,1.0) * (exp(-d * d * 6.0) + star * .5) * vA * uA, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
})();

/* ================= 神变小：一小团火 ================= */
const small = new THREE.Group(); scene.add(small);
const smallGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); smallGlow.scale.set(.9, .9, 1); small.add(smallGlow);
const smallCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); smallCore.scale.set(.22, .22, 1); small.add(smallCore);
const smallLight = new THREE.PointLight(0xffa050, 0, 9, 1.6); small.add(smallLight);
const LEAVE = C.flameLeaves, ARRIVE = C.windowArrive;
const CLOSE0 = ARRIVE + 8.3, CLOSE1 = CLOSE0 + 4.2;   // 回望之后：窗扇慢慢合上，合上的窗就是谢幕的布景
const DOWN1 = LEAVE + 4.2;                         // 沿着枝条流到树脚
function smallPos(t, out) {
  if (t < LEAVE) return out.set(0, starY, 0);
  if (t < DOWN1) {   // 像一滴蜜：沿树的外表面绕着往下，有停顿（碰到枝就慢一下）
    const u = (t - LEAVE) / (DOWN1 - LEAVE), uu = u + Math.sin(u * Math.PI * 7) * .025;
    const h = 1 - uu, y = lerp(.6, world.FOLIAGE1 + 1, h);
    const r = (h > .97 ? lerp(0, radiusAt(.97) * .3, (1 - h) / .03) : radiusAt(Math.max(0, Math.min(1, (y - 2.9) / (world.FOLIAGE1 - 2.9)))) * .62 + .6);
    const a = Math.PI / 2 + .3 - uu * Math.PI * 2.2;
    return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  // 贴着冰面飞向窗，最后抬起来落到窗上的星
  const u = Math.min(1, (t - DOWN1) / (ARRIVE - DOWN1)), e = u * u * (3 - 2 * u);
  const a0 = Math.PI / 2 + .3 - Math.PI * 2.2, p0 = V(Math.cos(a0) * (radiusAt(0) * .62 + .6), .6, Math.sin(a0) * (radiusAt(0) * .62 + .6));
  out.copy(p0).lerp(winStarPos, e); out.y = lerp(.6, winStarPos.y, Math.pow(e, 3)) + Math.sin(u * Math.PI) * 1.2;
  out.x += Math.sin(u * Math.PI * 3) * 1.4 * (1 - u);
  return out;
}

/* ================= 状态：一切都是 t 的函数 ================= */
const F1 = world.FOLIAGE1, [B1, B2, B3] = C.big;
const DUBS = C.beats.filter(b => b.kind === 'dub' && b.t >= B1.sound - .01 && b.t < STILL0);
// 树怎么"醒"：两种方案对比（?grow=A / ?grow=B）
//   A：开始是收着的枝（朴素），第一下大心跳起，枝从下往上一根根发芽、蓬开（每根有先后、张开时冲过头一点再回落），约 9 秒到顶
//   B：一开始就是完整蓬松的神树（除了红球、丝带、光晕），心跳起红球一颗颗跳出来
const GROW = (new URLSearchParams(location.search).get('grow') || 'B').toUpperCase(), GA0 = B1.light, GA1 = B1.light + 9, GTOP = F1 - 1;
// 树"醒"：第一下大心跳前是一棵发黑的旧铁树（不是金色、不发光）；心跳起，金色和里面的光从树脚往上走，约 4.5 秒到顶
function wakeAt(t) { return GROW === 'A' ? 999 : lerp(-4, F1 + 4, ss(B1.light, B1.light + 4.5, t)); }
function growAt(t) {
  const g = GROW === 'A' ? (t < GA0 ? -6 : lerp(-6, GTOP, (x => x * x * (3 - 2 * x))(lin(GA0, GA1, t)) * .35 + lin(GA0, GA1, t) * .65)) : GTOP;
  return lerp(g, F1 + 4, ss(STRIKE, STRIKE + 1.5, t));
}
// 红球一颗颗跳出来的时刻
{ const rr = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(91);
  if (GROW === 'A') {
    const front = y => { let lo = GA0, hi = GA1 + 2; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (growAt(m) >= y) hi = m; else lo = m; } return hi; };
    xmas.setPop(b => front(Math.min(GTOP, b.y + 4.2)) + .15 + rr() * .9);
  } else {
    const order = xmas.balls.map((b, i) => ({ i, k: b.y * .3 + rr() * F1 })).sort((a, b) => a.k - b.k), T = new Map();
    order.forEach((o, j) => T.set(o.i, B1.light + .4 + 11 * Math.pow(j / (order.length - 1), .95)));
    xmas.setPop((b, i) => T.get(i));
  } }
// 第一下霜晶崩开的那个特写里，正好长出一颗：挂在特写那根枝的枝梢下，和第一声"咚"同时冒出来
const HERO_T = (t0 => C.beats.filter(b => b.kind === 'dub' && b.t > t0)[0].t)(C.shots.find(s => s.id === 'S07').t0);   // 选哪根枝见 frame() 之前
function beatBand(t) {     // 树液一样的光带：最近一次心跳从底往上走
  if (t < B1.light - .5 || t > STILL0 + .05) return [-50, 0, 3];
  let b = null; for (const e of C.beats) if (e.t <= t) b = e; else break;
  const big = C.big.find(x => x.light <= t && t - x.light < 2.5);
  if (big) { const a = t - big.light; return [1 + a * 16, 3.2 * Math.exp(-a * .9), 3.5]; }
  if (!b || t - b.t > 2.5) return [-50, 0, 3];
  const a = t - b.t; return [1.5 + a * (b.kind === 'dub' ? 14 : 8), (b.kind === 'dub' ? 1.4 : .6) * b.v * Math.exp(-a * 1.3), 2.2];
}
function stateAt(t) {
  const grow = growAt(t);
  const fill = kf(t, [[SWALLOW - 1, .0], [SWALLOW, .06], [SWALLOW + .25, 0], [B1.light, 0], [B1.light + .25, .55], [B1.light + 2.5, .22], [B2.light, .3], [B2.light + .3, .6], [B2.light + 3, .42], [B3.light, .5], [B3.light + .3, .8], [B3.light + 3, .65], [STRIKE, .68], [STRIKE + .3, 1], [C.collapse, 1], [C.collapse + 4.5, .35], [C.end, .3]]);
  const wakeY = wakeAt(t), fillY = t < STRIKE ? Math.min(grow - 1, wakeY) : t < C.collapse ? lerp(grow - 1, F1 + 6, ss(STRIKE, STRIKE + 2, t)) : F1 + 6;
  const color = kf(t, [[STRIKE, 0], [STRIKE + 3.2, 1], [C.collapse, 1], [C.collapse + 5, .55]]);
  // 颜色：高潮时从树顶往下流；神变小时又从下往上收回到星里
  let colorY = F1 + 4 - color * (F1 + 8);
  if (t > C.collapse) colorY = lerp(-4, F1 - 3, ss(C.collapse, C.collapse + 5, t));
  return {
    grow, fill, fillY, colorY, wakeY, color: t > C.collapse ? 1 : color,
    proj: kf(t, [[B2.light, 0], [B3.light + 2, .5], [STRIKE, .55], [STRIKE + 2, 1], [C.collapse, 1], [C.collapse + 5, .45]]),
    wave: kf(t, [[STRIKE + .3, 0], [STRIKE + 7, 1]]),
    sky: kf(t, [[B3.light, 0], [B3.light + 1, .35], [STRIKE, .4], [STRIKE + 4, 1], [C.resolve, 1], [C.resolve + 5, .7], [C.collapse, .65], [C.collapse + 5, .4]]),
    star: kf(t, [[STRIKE - .1, 0], [STRIKE + .5, 1]]),
    beat: beatBand(t),
    root: [kf(t, [[B1.light, 0], [B1.light + 1.2, 12], [B2.light, 12], [B2.light + 2.6, 92], [C.collapse, 92], [C.collapse + 4.5, 0]]), kf(t, [[B2.light, .2], [B2.light + 1, 1], [STRIKE, .8], [STRIKE + 1, 1], [C.collapse, 1], [C.collapse + 4.5, 0]])],
    cloudLit: kf(t, [[B3.light, 0], [B3.light + .4, .6], [STILL0, .4], [STRIKE, .4], [STRIKE + 3, .6], [C.collapse, .45], [C.collapse + 6, .15]]),
    cloudHole: kf(t, [[B3.light + .5, 0], [STILL0, .22], [STRIKE, .22], [STRIKE + 6, .55], [C.collapse, .55], [C.end, .5]]),
    dawn: kf(t, [[STRIKE + .5, 0], [STRIKE + 5, .6], [C.resolve, .6], [C.resolve + 5, .35], [C.collapse + 5, .1]]),
    starBoost: kf(t, [[B3.light, 0], [STRIKE + 6, 1]]),
    glow: kf(t, [[B1.light - .1, .1], [B1.light + .25, .42], [B1.light + 2.5, .16], [B2.light, .2], [B2.light + .3, .55], [B2.light + 3, .3], [B3.light, .34], [B3.light + .3, .7], [B3.light + 3, .42], [STILL0 - .6, .46], [STILL0, .16], [STRIKE - .03, .16], [STRIKE + .12, 1.4], [STRIKE + 3, .78], [C.peak - .1, .72], [C.peak + .15, .95], [C.resolve, .7], [C.resolve + 5, .46], [C.collapse, .42], [C.collapse + 5, .34]]),
  };
}
function applyState(s, t) {
  world.setState({ wakeY: s.wakeY, grow: s.grow, fill: s.fill, fillY: s.fillY, proj: s.proj, color: s.color, wave: s.wave, sky: s.sky, star: s.star });
  U.uColorY.value = s.colorY;
  U.uBeat.value.set(...s.beat);
  U.uRoot.value.set(...s.root);
  U.uGlow.value = s.glow; world.lights.warm.intensity *= Math.min(1, s.glow * 1.2); world.lights.warmLow.intensity *= Math.min(1, s.glow * 1.2);
  // 温柔段整体收一档曝光：情绪往回收，重击和最高点仍是全片最亮的
  renderer.toneMappingExposure = kf(t, [[STRIKE - .01, 1], [STRIKE + .1, 1.28], [STRIKE + 2.6, 1], [C.resolve, 1], [C.resolve + 4, .8], [C.resolve + 6, .72], [C.collapse + 1, .72], [LEAVE + 3, .95]]);
  bloom.strength = .3 + .55 * Math.exp(-Math.max(0, t - STRIKE) * 1.3) * (t >= STRIKE ? 1 : 0);
  // 丝带：五团光汇入、树开始长之后，从树脚沿螺旋缠上去；比树长得慢半拍（看得出是"缠"上去的），万物静止前缠到顶
  xmas.setTime(t);
  { const k = lin(B1.light + 1.5, STILL0 - 2.5, t); xmas.setRibbon(Math.pow(k * k * (3 - 2 * k), 1.15)); }
  const redOn = t > C.collapse; xmas.red.uRedY.value = redOn ? -100 : s.colorY; xmas.red.uRed.value = redOn ? 1 : s.color;
  // 高潮段每个小节强拍：树的光涌一下（和换镜同一拍），然后在半秒里退回去
  { let bp = 0; for (const b of [...BR, C.peak]) if (t >= b) bp = Math.max(bp, Math.exp(-(t - b) / .45)); U.uGlow.value += .25 * bp; bloom.strength += .12 * bp; }
  U.uCloudLit.value = s.cloudLit; U.uCloudHole.value = s.cloudHole; U.uDawn.value = s.dawn; U.uStarBoost.value = s.starBoost;
  // 星的光：神变小时先涨满、再收成一点
  const gather = ss(C.collapse, C.collapse + 4, t) * (1 - ss(LEAVE - .2, LEAVE + .4, t));
  // （涨得太大会把整个画面蒙成一层米色：只涨一半，透明度也收一点）
  world.star.userData.halo.scale.setScalar(7 * (1 - .3 * gather) * (1 - .75 * ss(LEAVE - 1.2, LEAVE, t)) + .01);
  world.star.userData.halo.material.opacity *= 1 - .7 * gather;
  // 树里的光精灵：被收向星
  // （16 团大光晕叠在星上会把画面蒙成米色：越靠近星越小、越淡，像被吸进去）
  world.innerGlow.forEach((sp, i) => {
    sp.userData.y0 ??= sp.position.y; sp.userData.s0 ??= sp.scale.clone();
    const k = ss(C.collapse + i * .08, C.collapse + 3.5 + i * .08, t);
    sp.position.y = lerp(sp.userData.y0, starY, k);
    sp.scale.copy(sp.userData.s0).multiplyScalar(1 - .8 * k); sp.material.opacity *= 1 - .9 * k;
  });
}

/* ================= 鹿：抬头、低头屈膝、走到树下（占位：同一张剪影，用倾斜与压低表示） ================= */
const deer = world.deer, DEER0 = deer.position.clone(), DEER1 = V(-3.0, .78, 12.8);
const deer3 = buildDeer({ envMap: world.envMap, quality }); scene.add(deer3.root);
deer.material.colorWrite = false; deer.material.depthWrite = false;   // 平面剪影只留给地上的影子用
const WALK0 = T(38) + 2.2, WALK1 = WALK0 + 10; let deerWalkP = 0;
const cruise = (x, a, b) => { x = Math.min(1, Math.max(0, x)); const v = 1 / (1 - a / 2 - b / 2); return x < a ? v * x * x / (2 * a) : x < 1 - b ? v * (x - a / 2) : 1 - v * (1 - x) ** 2 / (2 * b); };
const CALL_T = C.bar[28] + .35;   // 28 小节第一遍、那一记心跳刚过：小鹿抬头叫一声（真录音），然后才慢慢卧下
function deerAt(t) {
  // 万物静止前后：「仰望」那一镜里，铺垫刚进 28 小节，小鹿先挺起脖子、口鼻朝天叫一声；叫完就开始慢慢卧下（约 6 秒：先前膝、再后身、最后微微侧靠、转过头来）——
  // 音乐停住时它正跪在前膝上，静默里卧定，重击前半秒落稳；整个高潮里它就这么安静地卧着；
  // 到它自己的那一镜（38 小节）先慢慢站起来（先后腿、再前腿），站稳了才走向树
  const call = ss(CALL_T - .6, CALL_T + .05, t) * (1 - ss(CALL_T + 1.3, CALL_T + 2.2, t));   // 先抬头叫一声
  const rest = lin(CALL_T + 1.1, STRIKE - .5, t), up = lin(T(38) + .2, T(38) + 2.5, t);
  const lie = rest > 0 ? Math.max(ss(.1, .84, rest) * (1 - ss(.3, .86, up)), 0) : 0;
  // 走：9 米走 10 秒（平均约 0.9 米/秒、最快 1.2 米/秒，慢步），起步、收步各有一段缓，中间匀速；6 个步态周期跟着走过的路程走，蹄子不打滑
  const wx = lin(WALK0, WALK1, t), walk = cruise(wx, .22, .28); deerWalkP = walk;
  deer.position.lerpVectors(DEER0, DEER1, walk); deer.position.y = .78 + Math.abs(Math.sin(walk * Math.PI * 6)) * .025 * (walk > 0 && walk < 1 ? 1 : 0);
  const lift = ss(B2.light + .4, B2.light + 1.6, t) * (1 - ss(STRIKE + 6, STRIKE + 8, t));   // 第 2 跳：抬头
  const bow = ss(T(34) + .8, T(35, 3), t) * (1 - ss(T(37), T(38), t)) * (1 - lie);              // 影子世界：低头、屈膝（卧着的时候不做）
  deer.scale.set(1, (1 + .06 * lift - .22 * bow) * (1 - .5 * lie), 1); deer.position.y -= .22 * bow + .39 * lie;
  U.uDeer.value.copy(deer.position);
  deer3.root.position.set(deer.position.x, 0, deer.position.z); deer3.root.rotation.y = Math.atan2(deer.position.z, -deer.position.x);
  const moving = wx > 0 && wx < 1 ? ss(0, .1, wx) * (1 - ss(.9, 1, wx)) : 0;
  deer3.pose({ lift, bow, walk: walk * 6, walkAmt: moving, look: .25 * Math.sin(wclock(t) * .3) * (1 - lift) * (1 - bow) * (1 - lie), rest, up,
    breath: lie * ss(STRIKE, STRIKE + 2, t) * Math.sin(t * 1.9), call });
}
// 树注意到它：小鹿经过时，最低一轮里离它最近的那盏枝灯亮一下
const nodLight = new THREE.PointLight(0xffb060, 0, 10, 1.6); scene.add(nodLight);
{ const f = world.fronds.filter(f => f.main && f.y < 5).sort((a, b) => V(0, 0, 0).set(Math.cos(a.az) * 8, 3, Math.sin(a.az) * 8).distanceTo(DEER1) - V(Math.cos(b.az) * 8, 3, Math.sin(b.az) * 8).distanceTo(DEER1))[0];
  nodLight.position.copy(V(.7, 0, -f.droop * .5).applyMatrix4(f.matrix)); }

/* ================= 镜头 ================= */
const SH = {};
C.shots.forEach(s => { if (s.t1 == null) s.t1 = C.end + 8; SH[s.id] = s; });
const lerpV = (a, b, t) => a.clone().lerp(b, t);
// 运镜的缓动：像真的轨道车/摇臂——速度是一个梯形：起步用 a 这一段加速到全速，最后 b 这一段减速；
// r0 / r1 = 镜头切进来、切出去时已有的速度（相对全速）。默认"在运动中切"：两头都还带着 40% 的速度，
// 起步比收尾短（收尾是在"找位置"，更长、更软）。返回 0..1 的位置。
function cine(r0 = .4, r1 = .4, a = .3, b = .45) {
  const area = a * (1 + r0) / 2 + (1 - a - b) + b * (1 + r1) / 2;
  return x => { x = Math.min(1, Math.max(0, x)); let p;
    if (x < a) { const u = x / a; p = a * (r0 * u + (1 - r0) * u * u / 2); }
    else if (x < 1 - b) p = a * (1 + r0) / 2 + (x - a);
    else { const u = (x - 1 + b) / b; p = a * (1 + r0) / 2 + (1 - a - b) + b * (u - (1 - r1) * u * u / 2); }
    return p / area; };
}
const HIT = cine(0, .1, .08, .8), BEAT = cine(.15, .1, .17, .72), CUT_ON_MOTION = cine(), SETTLE = cine(.4, 0, .25, .55), FROM_REST = cine(0, .4, .35, .4);
function seg(t, s, a, c, ease = CUT_ON_MOTION) { const u = ease(lin(s.t0, s.t1, t)); return { pos: lerpV(a.pos, c.pos, u), look: lerpV(a.look, c.look, u), fov: lerp(a.fov, c.fov, u) }; }
const glassF = flames[4];
// 跟一个运动的东西时，不死盯它的此刻位置，而是盯它最近 win 秒的平均位置：镜头像人一样"慢半拍"，不会被近处掠过的东西甩得乱转
// 从机位看向 target，但和最初的方向 d0 最多偏 maxDeg 度（东西从身边掠过时，镜头只转一点，让它自己出画）
function clampLook(cam, d0, target, maxDeg) { const d = target.clone().sub(cam).normalize(), a = d.angleTo(d0), m = maxDeg * Math.PI / 180;
  const dir = a > m ? d0.clone().lerp(d, m / a).normalize() : d; return cam.clone().addScaledVector(dir, 12); }
function avgPos(fn, t, win = .6, n = 8) { const a = V(0, 0, 0), q = V(0, 0, 0); for (let i = 0; i < n; i++) a.add(fn(t - win * i / (n - 1), q)); return a.multiplyScalar(1 / n); }
const CU0 = C.flames.depart[0] - .86;
const S15_0 = { pos: V(0, 58, 172), look: V(0, 10, 0), fov: 64 };   // 重击一口气拉到森林外的高空：整片湖、村子、远山全进画（内圈山在 200 米，不能越过）   // 重击一路拉到湖对岸的村子上空 = 标志性画面的起点   // 重击拉到的地方 = 标志性画面的起点
// 第二声钟 → 最高点：很远很高地斜着俯看整片湖；极慢地绕一点、降一点，视角慢慢收窄（长焦压缩，边上的平雪原出画）
function aerial(t) { const u = cine(.3, .3, .2, .3)(lin(C.bells[1], BR[3], t)), a = lerp(-.38, -.26, u), r = lerp(184, 174, u);
  return { name: 'S15 远远地俯看整片湖', pos: V(Math.sin(a) * r, lerp(152, 144, u), Math.cos(a) * r), look: V(0, 0, -6), fov: lerp(40, 34, u) }; }
// 伪一镜到底：按时间给几个机位，用三次 Hermite 曲线连起来（每个机位的速度取前后两点的平均），速度连续、不会"停一下再走"
// endV: 'zero' = 到最后一个机位时停稳；'keep' = 带着速度进切点
function take(keys, t, { endV = 'zero', startV = 'zero' } = {}) {
  const n = keys.length; let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
  const tan = (k, f) => { const a = keys[Math.max(0, k - 1)], b = keys[Math.min(n - 1, k + 1)];
    if (k === 0 && startV === 'zero' || k === n - 1 && endV === 'zero') return typeof f(a) === 'number' ? 0 : f(a).clone().multiplyScalar(0);
    const fb = f(b), fa = f(a), dt = b.t - a.t; return typeof fb === 'number' ? (fb - fa) / dt : fb.clone().sub(fa).multiplyScalar(1 / dt); };
  const k0 = keys[i], k1 = keys[i + 1], h = k1.t - k0.t, u = Math.min(1, Math.max(0, (t - k0.t) / h));
  const h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = -2 * u ** 3 + 3 * u * u, h11 = u ** 3 - u * u;
  const mix = f => { const a = f(k0), b = f(k1), ma = tan(i, f), mb = tan(i + 1, f);
    return typeof a === 'number' ? h00 * a + h10 * h * ma + h01 * b + h11 * h * mb : a.clone().multiplyScalar(h00).addScaledVector(ma, h10 * h).addScaledVector(b, h01).addScaledVector(mb, h11 * h); };
  return { pos: mix(k => k.pos), look: mix(k => k.look), fov: mix(k => k.fov) }; }
const BR = C.bar.filter(b => b > STRIKE + 1 && b < C.peak);   // 高潮段的小节强拍：76.46 / 79.66 / 82.66 / 85.96
// 希区柯克变焦：沿"仰望"最后一帧的视线往前推，视角按距离放宽，让小鹿那一层的大小保持不变
const DZ = (() => { const c0 = V(-9.2, 1.0, 49), dir = V(-5.2, 5.2, 21.5).sub(c0).normalize(), deerP = V(-5.4, 1.4, 21.5), d0 = deerP.clone().sub(c0).dot(dir);
  return { c0, dir, d0, d1: 9.5, k: d0 * Math.tan(21 * Math.PI / 360) }; })();
function dolly(d) { const pos = DZ.c0.clone().addScaledVector(DZ.dir, DZ.d0 - d); return { pos, look: pos.clone().addScaledVector(DZ.dir, 12), fov: 2 * Math.atan(DZ.k / d) * 180 / Math.PI }; }
const HOLD13 = C.breath + .15, STAR13 = { pos: V(-3.2, 6.2, 19.5), look: V(0, 10.5, 0), fov: 46 };   // 静止那一镜停在树身面前：整棵树发光的心口占满画面（不再突然去看树顶的星）
// 一镜：82.66 切到很高很远的俯看，先在湖上空慢慢滑；然后长长的一段弧线往下、往树靠（最高点 88.96 时最快），
// 进"慈"之后慢下来，最后停在树前偏左、略仰的位置（原来"温柔"那一镜），再切小鹿
const S18_0 = (() => { const d = V(DEER0.x, .78 - .39, DEER0.z); return { pos: d.clone().add(V(-7.5, 1.1, 10.5)), look: d.clone().add(V(2.2, 4.2, -10)), fov: 42 }; })();   // 小鹿卧着时 S18 的机位
const TAKE2 = [{ t: C.bells[1], ...aerial(C.bells[1]) }, { t: BR[3], pos: V(-52, 124, 160), look: V(0, 2, -5), fov: 38 },
  { t: C.peak, pos: V(-40, 64, 124), look: V(0, 13, -2), fov: 40 }, { t: C.resolve, pos: V(-28, 24, 78), look: V(0, 15, 0), fov: 44 },
  { t: SH.S18.t0, ...S18_0 }];   // 一镜直接落到小鹿那一镜的起幅上（小鹿卧着），不再切
function shotAt(t) {
  const sillLook = V(0, sillY + .3, WZ + 1.1);
  // 序幕一镜到底：从窗台 NOËL 的特写停一会儿，然后慢慢往后、往上退开，整扇窗进画；灯在退的途中升起；退到位时正好轻轻停住，接着门开
  if (t < -3.6) { const u = cine(0, 0, .35, .55)(lin(PULL0, PULL1, t)), h = ss(0, 1, u), cy = lerp(sillY - .35, WY - 5.5, h), cc = lerp(sillY - .35, WY - .5, h);
    return { name: 'S01 序幕：NOËL 特写 → 退开看整扇窗', pos: V(0, cy, WZ + lerp(4.8, 19.5, u)), look: V(0, cy + LOW * (cc - cy), WZ + lerp(1.1, 0, h)), center: V(0, cc, WZ), fov: lerp(40, 52, h) }; }   // 机位在窗中心以下（略微仰视，显得庄重），但镜头保持水平、用移轴把画面往上移：窗的竖边始终竖直，不会上窄下宽、看着像歪的
  if (t < 0) { const ud = cine(0, .2, .5, .3)(lin(-3.6, 0, t));
    return { name: 'S01 序幕：最后一个手势 · 门开', grp: 'door', ...seg(t, { t0: -3.6, t1: 0 }, { pos: V(0, WY - 5.5, WZ + 19.5), look: V(0, WY - 5.5 + LOW * 5, WZ), fov: 52 }, { pos: V(0, WY - 5.2, WZ + 12.5), look: V(0, WY - 5.2 + LOW * 4.8, WZ), fov: 54 }, cine(0, .2, .5, .3)), center: V(0, lerp(WY - .5, WY - .4, ud), WZ) }; }   // 从静止慢慢起步，结尾留一点速度交给门外那一镜
  // 开场：一个长镜头。先在五个布景斜后上方俯看，它们从右到左一个接一个亮起，火一团团升起来；
  // 然后镜头慢慢抬头、往后退到布景背后，最后看着五条光一起奔向远处还暗着的树
  if (t >= CU0 && t < SH.S04.t0) {
    const u = cine(.25, .35, .3, .4)(lin(CU0, SH.S04.t0, t)), tilt = ss(.1, 1, u), pu = ss(0, 1, u) * .7 + u * .3;   // 一开始就在极慢地移动，抬头分散到整个后半段
    const pos = V(lerp(22, 2, pu), lerp(24, 9, pu), lerp(-122, -114, pu));
    const look = V(lerp(-5.5, 4, tilt), lerp(0, 5, tilt), lerp(-98, -30, Math.pow(tilt, 1.5)));   // 起幅往左让一点：右下角那间灰盒小屋出画
    return { name: 'S03 五团火出发（俯拍 → 抬头看向树）', pos, look, fov: lerp(46, 48, u) };
  }
  const id = (C.shots.find(s => t >= s.t0 && t < s.t1) || C.shots[C.shots.length - 1]).id, s = SH[id];
  const nm = `${id} ${s.name}`;
  switch (id) {
    case 'S02': { const r = seg(t, s, { pos: V(0, WY - 5.2, WZ + 12.5), look: V(0, WY - .4, WZ), fov: 54 }, { pos: V(0, 2.2, 36), look: V(0, 16, 0), fov: 54 }, cine(.08, .3, .3, .45)), b = ss(0, 3.2, t);
      // 开头接着门开那一镜的"平视 + 移轴"，出了窗再慢慢换回普通的抬头
      const fz = Math.min(WZ, r.pos.z - 12.5), lvl = V(0, r.pos.y + LOW * (WY - .4 - r.pos.y), fz);   /* 起点和门前那一镜的视线、移轴点完全重合，接缝不跳 */ return { name: nm, grp: 'door', ...r, look: lerpV(lvl, r.look, b), center: V(0, WY - .4, fz), shiftK: 1 - b }; }   // 推得更近一些：这一段不再停着不动
    case 'S03': return { name: nm, ...seg(t, s, { pos: V(5, 2.6, -30), look: V(0, 3.2, -104), fov: 38 }, { pos: V(4, 3.4, -40), look: V(0, 3.6, -104), fov: 36 }) };
    case 'S04': { // 擦肩：机位在玻璃火的路上，它从镜头旁掠过
      const tp = (s.t0 + s.t1) / 2 + .4, p = flamePos(glassF, tp, V(0, 0, 0)), q = flamePos(glassF, tp + .3, V(0, 0, 0)), dir = q.clone().sub(p).normalize();
      const side = V(-dir.z, 0, dir.x), cam = p.clone().addScaledVector(dir, 7).addScaledVector(side, 3.4); cam.y = Math.max(.6, p.y - .6);
      // 看它最近 0.7 秒的平均位置，再和远处的树各占一半：它从镜头旁边擦过去，镜头只是跟着转一点，不被甩开
      // 不追它：镜头从"看它来"匀速地转到"看它去的方向"（转角限 22°），它自己从镜头旁掠过、出画——不再甩一下、顿一下、再甩一下
      const d0 = flamePos(glassF, s.t0 + .3, V(0, 0, 0)).sub(cam).normalize();
      const look = lerpV(cam.clone().addScaledVector(d0, 12), clampLook(cam, d0, flamePos(glassF, s.t1, V(0, 0, 0)), 22), cine(.2, .35, .35, .35)(lin(s.t0, s.t1, t)));
      return { name: nm, pos: cam, look, fov: 50 };
    }
    case 'S05': return { name: nm, ...seg(t, s, { pos: V(19.5, 1.2, 22.5), look: V(0, 2.4, 0), fov: 46 }, { pos: V(16, 1.7, 18.4), look: V(0, 2.8, 0), fov: 44 }, cine(.1, .9, .7, .05)) };   // 慢慢往树推、越推越快：观众先感觉到"要来了"，第 1 跳接着这个方向猛推   // 只推一点：不再钻进枝丛
    // 第 1 跳·唤醒自身：猛地往里一推（像意识到了什么）
    case 'S06': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(42, 2.8, 98), look: V(0, 8, 0), fov: 28 }, { pos: V(32, 2.3, 76), look: V(0, 10.8, 0), fov: 24 }, BEAT) };
    case 'S07': { // 霜壳：特写那根枝
      // 真的凑近：离枝梢几米，霜壳的亮点能一颗颗看清，心跳时一层层崩开；镜头沿着枝慢慢往上滑一点
      const out = V(Math.cos(macroF.az), 0, Math.sin(macroF.az)), side = V(-out.z, 0, out.x), r0 = macroF.len + .5;   // 枝梢的半径：机位一直在枝梢外面
      const p0 = V(0, macroPt.y - .6, 0).addScaledVector(out, r0 + 6.5).addScaledVector(side, 1.2), p1 = V(0, macroPt.y + .9, 0).addScaledVector(out, r0 + 4.2).addScaledVector(side, .4);
      const r = seg(t, s, { pos: p0, look: macroPt.clone().add(V(0, .6, 0)), fov: 36 }, { pos: p1, look: macroPt.clone().add(V(0, 1.6, 0)), fov: 32 });
      // 第二下"咚"（霜壳第二次崩开）：镜头被轻轻推开一点，看见更大一片枝上的霜一起崩开；第一下不动
      // 第一下"咚"崩完之后就开始慢慢往后退、同时往侧面移：观众先有预期；第二下崩开时镜头正在退，一边退一边看见更大一片霜崩开，一直退到看见树的中段
      const d1 = C.beats.filter(b => b.kind === 'dub' && b.t > s.t0)[0].t, k = cine(0, .2, .4, .35)(lin(d1 + .7, s.t1, t));
      r.pos.addScaledVector(out, 9 * k).addScaledVector(side, -3 * k).add(V(0, 2.6 * k, 0)); r.look.add(V(0, 2.4 * k, 0)); r.fov += 9 * k;
      return { name: nm, ...r };
    }
    case 'S08': return { name: nm, ...seg(t, s, { pos: V(-40, 24, 46), look: V(0, 13, 0), fov: 44 }, { pos: V(-33, 5.5, 41), look: V(0, 13.5, 0), fov: 46 }, cine(.4, .5, .3, .3)) };   // 从高处的斜侧慢慢降下来：和第 1 跳的正侧长焦不重复
    // 第 2 跳·唤醒大地：从树顶的高度猛地升上去，冰下的根在脚下铺开
    case 'S09': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(0, 30, 40), look: V(0, 2, -2), fov: 50 }, { pos: V(0, 80, 76), look: V(0, 0, -6), fov: 56 }, BEAT) };
    case 'S10': return { name: nm, ...seg(t, s, { pos: V(15, 4, 15), look: V(0, 7, 0), fov: 52 }, { pos: V(14, 24, 14), look: V(0, 25, 0), fov: 52 }) };
    // 第 3 跳·改变天地：从冰面猛地抬头、往后退，让天空进画
    case 'S11': return { name: nm, ...seg(t, { t0: s.t0 + .07, t1: s.t1 }, { pos: V(-30, 2.4, 52), look: V(0, 7, 0), fov: 46 }, { pos: V(-40, 3.8, 70), look: V(0, 24, 0), fov: 56 }, BEAT) };
    case 'S12': return { name: nm, ...seg(t, s, { pos: V(-9.5, 1.0, 52), look: V(-5.2, 4.5, 21.5), fov: 22 }, { pos: V(-9.2, 1.0, 49), look: V(-5.2, 5.2, 21.5), fov: 21 }) };
    case 'S13': { // 万物静止：不切。还是"仰望"那一镜——小鹿钉在原处、大小不变，镜头一边往它推、一边把视角放宽（希区柯克变焦）：
      // 声音一停就极慢地起步，越来越快，跟着重击前那一段渐强；重击前收住。世界在小鹿身后被拉开、变形，像时间停了
      const u = cine(0, .08, .5, .38)(lin(s.t0, STRIKE, t)), d = lerp(DZ.d0, DZ.d1, u);
      return { name: nm, ...dolly(d) };
    }
    // 重击：从变焦的终点，一把扯到高空远处——0.1 秒内到全速，视角同时猛地放宽，整片天地进画，然后长长地滑停
    case 'S14': return { name: nm, ...seg(t, { t0: s.t0 + .035, t1: s.t1 }, dolly(DZ.d1), S15_0, cine(0, 0, .035, .72)) };
    // 高潮段：每个小节的强拍（钟声）换一个画面，卡在拍子上
    case 'S15': {
      if (t >= C.bells[1]) return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };   // 82.66 第二声钟：唯一的一刀，切到很远很高的俯看；之后一镜到底
      // 82.66 之前保持原来的两个镜头（76.46 长焦 / 79.66 树下仰拍）
      if (t >= BR[1]) return { name: 'S15 树下仰拍 · 光扫过冰面', ...seg(t, { t0: BR[1], t1: C.bells[1] }, { pos: V(15, .9, 31), look: V(0, 15, 0), fov: 50 }, { pos: V(11, 3.2, 26), look: V(0, 17.5, 0), fov: 50 }, cine(.3, .4, .3, .3)) };   // 79.66
      return { name: nm, ...seg(t, { t0: s.t0, t1: BR[1] }, { pos: V(0, 9.5, 122), look: V(0, 15.5, 0), fov: 33 }, { pos: V(0, 9, 110), look: V(0, 16, 0), fov: 32 }, cine(.3, .4, .3, .3)) };   // 76.46 第一声钟：长焦，树和远山压在一起
    }
    case 'S16': return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };
    case 'S16_old': {
      if (t < C.peak) { const u = cine(.3, .3, .3, .3)(lin(s.t0, C.peak, t)), a = lerp(2.45, 2.1, u);   // 85.96：在半空绕着树滑一段，湖、根、村子一起转过来
        return { name: 'S16 半空绕树', pos: V(Math.cos(a) * 72, lerp(28, 24, u), Math.sin(a) * 72), look: V(0, 9, 0), fov: 44 }; }
      return { name: 'S16 最高点 · 一口气升到星', ...seg(t, { t0: C.peak + .05, t1: s.t1 }, { pos: V(9, 2.2, 30), look: V(0, 9, 0), fov: 46 }, { pos: V(5, starY + 1.5, 24), look: V(0, starY, 0), fov: 40 }, HIT) };
    }
    case 'S17': return { name: 'S15b 一镜：俯看整片湖 → 落到树前', grp: 'take2', ...take(TAKE2, t) };
    case 'S17_old': return { name: nm, ...seg(t, s, { pos: V(-22, 3, 42), look: V(0, 11, 0), fov: 52 }, { pos: V(-18, 3.4, 37), look: V(0, 11, 0), fov: 52 }) };
    case 'S18': { const d = deer.position; return { name: nm, grp: 'take2', pos: d.clone().add(V(-7.5, 1.1, 10.5)), look: d.clone().add(V(2.2, 4.2, -10)), fov: 42 }; }
    case 'S19': {
      // 收束分两镜（原来一镜十秒太长）：先在斜上方看光往星里收；光收到一半时切到星的另一侧，慢慢凑近那一点光
      const CUT19 = C.collapse + 2.6;
      if (t < CUT19) return { name: nm + '（收束 · 全树）', ...seg(t, { t0: s.t0, t1: CUT19 }, { pos: V(16, 7, 60), look: V(0, 15, 0), fov: 46 }, { pos: V(12, 9, 52), look: V(0, 17, 0), fov: 44 }) };   // 先看整棵树：颜色和光从下往上收回星里
      if (t < LEAVE) return { name: nm + '（收成一点）', ...seg(t, { t0: CUT19, t1: LEAVE }, { pos: V(-11, starY - 4, 15), look: V(0, starY - .3, 0), fov: 40 }, { pos: V(-6.5, starY - 1.6, 9.5), look: V(0, starY - .2, 0), fov: 38 }, cine(.4, .2, .25, .5)) };
      // 一小团火沿着树绕圈往下流：镜头不绕着追（那会转得飞快），站在树外 3/4 的位置不动，只随着它的高度慢慢低头
      const fy = lerp(starY, avgPos((x, o) => smallPos(x, o), t, 1.6, 12).y, ss(LEAVE, LEAVE + 1.8, t)), hy = lerp(4, 16, ss(1, world.FOLIAGE1, fy));   // 跟随慢慢接上，不一下子低头
      return { name: nm + '（一小团火）', pos: V(20, hy, 38), look: V(0, lerp(1.5, fy, .85), 2), fov: 40 };
    }
    case 'S20': {
      const p = smallPos(t, V(0, 0, 0));
      if (t < ARRIVE + 1) {
        // ① 冰上等它：火从树脚贴着冰面朝镜头飞来，从镜头右边擦过、出画（镜头只跟着转一点，最多 40°，不甩头）
        // ② 它一出画就切到它身后，跟着它飞向窗（同一个前进方向，切在运动中）
        const tp = DOWN1 + .53 * (ARRIVE - DOWN1), tcut = tp - .15;
        const pa = avgPos((x, o) => smallPos(x, o), t, .7);
        if (t < tcut) {
          // 整棵树在画里；镜头只是慢慢地、匀速地转向它来的方向（不追到切点），它自己从右边出画
          const wait = V(-8.5, 1.4, 44), tree0 = V(0, 12.5, 0), d0 = tree0.clone().sub(wait).normalize();
          const end = clampLook(wait, d0, smallPos(tcut - .4, V(0, 0, 0)), 9);
          return { name: nm + '（冰上等它）', pos: wait, look: lerpV(wait.clone().addScaledVector(d0, 12), end, cine(0, .3, .5, .3)(lin(s.t0, tcut, t))), fov: 40 };
        }
        // 落点：切到窗里，往外看；它从树那边飞来，越来越大，落到窗上的星上——停一会儿，镜头才往后退（= 回望）
        void pa; void p;
        return { name: nm + '（窗里看它回来）', pos: V(0, 10.5, WZ + 13), look: V(0, 12.5, WZ - 10), fov: 46 };   // 窗上的星在画面上部，远处的树从玻璃里看得见
      }
      const u2 = ss(ARRIVE + 2, ARRIVE + 8, t);
      return { name: nm + '（回望）', pos: V(0, lerp(10.5, 8.4, u2), WZ + lerp(13, 21, u2)), look: V(0, lerp(12.5, 8.6, u2), WZ - lerp(10, 1, u2)), fov: lerp(46, 48, u2) };
    }
  }
}

/* ================= 声音 ================= */
let ctx = null, buffer = null, src = null, startAt = 0, sfx = null;
const fetchAudio = fetch({ A: new URL('./godcue-A.wav', import.meta.url), B: new URL('./godcue-B.wav', import.meta.url), C: new URL('./godcue-C.wav', import.meta.url), C2: new URL('./godcue-C2.wav', import.meta.url) }[MUS]).then(r => r.arrayBuffer());
async function startAudio(fromT) {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  await ctx.resume();
  buffer = extendBuffer(ctx, await ctx.decodeAudioData((await fetchAudio).slice(0)));
  // 序幕里的风与开门（音轨从门开那一刻开始）
  sfx = ctx.createGain(); sfx.gain.value = .5; sfx.connect(ctx.destination);
  const n = ctx.sampleRate * 2, nb = ctx.createBuffer(1, n, ctx.sampleRate), d = nb.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
  const w = ctx.createBufferSource(); w.buffer = nb; w.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const wg = ctx.createGain(); wg.gain.value = 0;
  w.connect(lp); lp.connect(wg); wg.connect(sfx); w.start();
  const now = ctx.currentTime + .15;
  startAt = now - fromT;                           // t = ctx.currentTime - startAt
  if (fromT < PULL0) { wg.gain.setValueAtTime(0, now); wg.gain.setValueAtTime(0, startAt + PULL0); wg.gain.linearRampToValueAtTime(.05, startAt + PULL0 + 2.5); }   // NOËL 特写那几秒完全无声，镜头退开时风才慢慢进来
  else wg.gain.setValueAtTime(fromT < 0 ? .05 : 0, now); wg.gain.setTargetAtTime(0, Math.max(now, startAt + 1.5), 1.2);
  if (fromT < -1.5) { const dn = ctx.createBufferSource(); dn.buffer = nb; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650; const g = ctx.createGain(); const td = startAt - 1.5;
    g.gain.setValueAtTime(0, td); g.gain.linearRampToValueAtTime(.35, td + .05); g.gain.setTargetAtTime(0, td + .1, .5); dn.connect(f); f.connect(g); g.connect(sfx); dn.start(td); dn.stop(td + 3); }
  // 高潮段（重击之后到"慈"之前）整体轻轻收 2 dB：重击那一下保持原样，之后慢慢压下去，进"慈"再慢慢回来。音轨文件本身不动
  const duck = ctx.createGain(); duck.connect(ctx.destination);
  const DUCK = [[74.3, 1], [75.8, .8], [91.6, .8], [93.6, 1]].map(([x, v]) => [XT(x), v]), dv = x => { if (x <= DUCK[0][0]) return 1; for (let i = 1; i < DUCK.length; i++) if (x <= DUCK[i][0]) return lerp(DUCK[i - 1][1], DUCK[i][1], (x - DUCK[i - 1][0]) / (DUCK[i][0] - DUCK[i - 1][0])); return 1; };
  duck.gain.setValueAtTime(dv(Math.max(0, fromT)), now);
  for (const [tk, v] of DUCK) if (tk > fromT) duck.gain.linearRampToValueAtTime(v, startAt + tk);
  // 窗扇合上的那一声：很轻的一下木头碰木头（低通的噪声，短促、自然地衰减）
  if (fromT < CLOSE1) { const tc = startAt + CLOSE1 - .05; for (const [f0, g0, dk, dt] of [[260, .32, .12, 0], [900, .08, .03, .004]]) { const s2 = ctx.createBufferSource(); s2.buffer = nb; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = f0; const g = ctx.createGain();
      g.gain.setValueAtTime(0, tc + dt); g.gain.linearRampToValueAtTime(g0, tc + dt + .008); g.gain.setTargetAtTime(0, tc + dt + .01, dk); s2.connect(f); f.connect(g); g.connect(sfx); s2.start(tc + dt, Math.random()); s2.stop(tc + dt + 1); } }
  // 小鹿那一声（真录音，和序幕里远处那声是同一只梅花鹿的哨叫）：这次近一些，略带一点空间
  if (EXT && fromT < CALL_T + .1) (async () => { try { const cb = await ctx.decodeAudioData(await (await fetch(new URL('./deercall.wav', import.meta.url))).arrayBuffer());
    const cs = ctx.createBufferSource(); cs.buffer = cb; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    const g = ctx.createGain(); g.gain.value = .32; const dl = ctx.createDelay(1); dl.delayTime.value = .13; const fb = ctx.createGain(); fb.gain.value = .28; const dg = ctx.createGain(); dg.gain.value = .22;
    cs.connect(lp); lp.connect(g); g.connect(ctx.destination); g.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(dg); dg.connect(ctx.destination);
    cs.start(startAt + CALL_T + .1); } catch (e) { console.warn('deercall', e); } })();   // 不等它：音乐照常准点开始
  src = ctx.createBufferSource(); src.buffer = buffer; src.connect(duck);
  if (fromT >= 0) src.start(now, fromT); else src.start(startAt);
}
const clock = { mode: 'idle', wall0: 0, from: -PRO };
function tNow() {
  if (clock.mode === 'audio' && ctx) return ctx.currentTime - startAt - (ctx.outputLatency || 0);
  if (clock.mode === 'wall') return clock.from + (performance.now() / 1000 - clock.wall0);
  return clock.from;
}

/* ================= 界面 ================= */
const hud = document.createElement('div'); hud.className = 'hud'; if (qs.get('hud') === '0') hud.style.display = 'none'; document.body.appendChild(hud);
const fade = document.createElement('div'); fade.className = 'fade'; document.body.appendChild(fade);
const at = qs.has('at') ? +qs.get('at') : -PRO;
const start = document.createElement('div'); start.className = 'start';
const jump = Object.entries(C.sections).filter(([k]) => k !== '终').map(([k, v]) => `<a href="?mus=${MUS}&at=${Math.max(-PRO, v - 2).toFixed(1)}${quality !== (mobile ? 1 : 2) ? '&q=' + quality : ''}">${k}</a>`).join(' · ');
start.innerHTML = `<div>大树 · 神迹 · 完整音画预演</div><small>请打开声音 · 约 ${Math.round(C.end + PRO + 6)} 秒 · 占位几何体 + 正式编曲的原型音轨</small>
  <button>${at > -PRO ? `从第 ${at.toFixed(0)} 秒开始` : '点按开始'}</button><div class="opts">配乐：<a href="?mus=C2">C2 柔和过渡＋自然声</a> · <a href="?mus=C">C 冻结版</a> · <a href="?mus=A">A 自然神明</a> · <a href="?mus=B">B 宇宙神迹</a>（当前 ${MUS}）<br>跳到：<a href="?mus=${MUS}">序幕</a> · ${jump}</div>`;
document.body.appendChild(start);
start.querySelector('button').onclick = async () => {
  start.querySelector('button').textContent = '载入音轨…';
  try { await startAudio(at); clock.mode = 'audio'; } catch (e) { console.warn('音轨失败，改用钟表', e); clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = at; }
  start.remove();
};

/* ================= 显隐：灯的数量永远不变 ================= */
// three.js 里"看得见的灯"数量一变，所有材质都要重新编译着色器，画面会卡一下（开头提灯、屋子隐去、小火出现时都会撞上）。
// 所以屋子和提灯从不真的隐藏整组：只藏网格，灯一直在场，只把亮度调成 0。
const roomParts = [], roomLights = [];
{ const inLantern = o => { for (let p = o; p; p = p.parent) if (p === lantern) return true; return false; };
  room.traverse(o => { if (o.isLight) roomLights.push({ l: o, i0: o.intensity, lan: inLantern(o) }); else if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o !== dome) roomParts.push({ o, lan: inLantern(o) }); }); }
let roomShown = null;
function showRoom(on, lanOn) {
  const key = on * 2 + lanOn; if (key === roomShown) return; roomShown = key;
  for (const p of roomParts) p.o.visible = on && (!p.lan || lanOn);
  for (const L of roomLights) L.l.intensity = on && (!L.lan || lanOn) ? L.i0 : 0;
}
// 开播前把所有东西都编译、上传一遍（包括平时藏着的），省得第一次出现时卡
async function warmUp() {
  const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { await renderer.compileAsync(scene, camera); } catch (e) { renderer.compile(scene, camera); }
  const fc = []; scene.traverse(o => { if (o.frustumCulled) { fc.push(o); o.frustumCulled = false; } });
  composer.render();
  fc.forEach(o => o.frustumCulled = true); hidden.forEach(o => o.visible = false);
}
let ready = false;
const warmed = warmUp().catch(e => console.warn('预编译失败', e)).then(() => { ready = true; });
{ const b = start.querySelector('button'), label = b.textContent; b.disabled = true; b.textContent = '准备画面…'; warmed.then(() => { b.disabled = false; b.textContent = label; }); }

/* ================= 帧 ================= */
// 主角那颗：在第一下"咚"之后半秒的特写画面里，挑一根枝梢——它下面挂的球正好落在画面中间略偏上（离镜头 5~12 米）
{ const sh = shotAt(HERO_T + .5), fw = sh.look.clone().sub(sh.pos).normalize(); let best = null, bs = 1e9;
  for (const f of world.fronds) { if (!f.main) continue; const tp = V(.8, 0, -f.droop * .64).applyMatrix4(f.matrix), b = tp.clone().add(V(0, -.75, 0)), d = b.clone().sub(sh.pos), dist = d.length();
    if (dist < 5 || dist > 12) continue; d.normalize(); const ang = Math.acos(Math.min(1, d.dot(fw))) * 180 / Math.PI, up = Math.asin(d.y) - Math.asin(fw.y);
    const sc = ang + Math.abs(up * 180 / Math.PI - 2) * .5 + Math.abs(dist - 8) * .3; if (sc < bs) { bs = sc; best = f; } }
  xmas.setHero(best || macroF, HERO_T, { size: 1.15 }); }
function frame() {
  if (!ready) { requestAnimationFrame(frame); return; }
  const t = tNow();
  roomAt(t); windowFrame?.update(wclock(t)); showRoom(t < 4 || t > SH.S20.t0 - .5, t < -.5);
  const st = stateAt(t); applyState(st, t);
  updateRings(t); updateArmillary(t); deerAt(t);
  // 雪
  const fall = look(fallCum, t), up = look(upCum, t), wt = wclock(t);
  for (const m of [snowFar, snowNear]) { m.uniforms.uFall.value = fall; m.uniforms.uUp.value = up; m.uniforms.uDrift.value = wt; m.uniforms.uWarm.value = kf(t, [[STRIKE, 0], [STRIKE + 1.5, 1], [C.end, .8]]); }
  snowNear.uniforms.uA.value = kf(t, [[T(26), 0], [T(28), 1], [STRIKE + 4, 1], [STRIKE + 6, 0]]);
  // 轨道雪
  orbMat.uniforms.uT.value = Math.max(0, t - STRIKE); orbMat.uniforms.uA.value = ss(STRIKE + 1, STRIKE + 4, t) * (1 - ss(C.collapse + 1, C.collapse + 4, t));
  orbMat.uniforms.uK.value = 1 - .85 * ss(C.collapse, C.collapse + 4, t);
  RINGS.forEach((R, i) => { R.pivot.updateMatrixWorld(true); orbMat.uniforms['uM' + i].value.copy(R.pivot.matrixWorld); });
  // 霜壳：特写那一镜里，每次"咚"都崩开一层
  const dubs = C.beats.filter(b => b.kind === 'dub' && b.t <= t && b.t >= SH.S07.t0 - .5);
  frostMat.uniforms.uAge.value = dubs.length ? t - dubs[dubs.length - 1].t : -1; frostMat.uniforms.uA.value = t > SH.S07.t0 - .5 && t < SH.S08.t0 ? 1 : 0;
  // 小鹿与枝灯
  nodLight.intensity = 40 * ss(.55, .75, deerWalkP) * (1 - ss(WALK1 + .3, WALK1 + 3, t));   // 小鹿走到离那盏枝灯近处时亮起
  // 一小团火
  const sp = smallPos(t, tmp2); small.position.copy(sp);
  const sv = ss(LEAVE - .4, LEAVE + .2, t) * (1 - ss(ARRIVE + .2, ARRIVE + .8, t));
  smallGlow.visible = smallCore.visible = sv > .01; smallGlow.material.opacity = sv; smallCore.material.opacity = sv; smallLight.intensity = 14 * sv;
  // 镜头
  const dbg = !!window.__god?.cam, sh = dbg ? { name: "调试机位", ...window.__god.cam } : shotAt(t);
  // 朝向比机位晚 0.22 秒（同一镜之内）：真的摄影是两个人/两只手在控制，不会同时起停
  if (!dbg) {   // 视线慢半拍 0.22 秒；切镜后的前半秒里，这个"慢半拍"从零慢慢加上去（原来是切镜后视线先定住 0.22 秒、再突然开始跟，会顿一下）
    const gk = x => x.grp || x.name, gs = gk(sh);   // 同一个 grp 的几镜是一个连续的运动（例如推门进去），视线不重新起步
    let tb = -1e9; if (gk(shotAt(t - .5)) !== gs) { let lo = t - .5, hi = t; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (gk(shotAt(m)) === gs) hi = m; else lo = m; } tb = hi; }
    sh.look = shotAt(Math.max(tb, t - .22 * ss(tb, tb + .5, t))).look; }
  const k = camera.aspect < 1.2 ? Math.pow(1.2 / camera.aspect, .35) : 1;
  // 三次心跳：镜头被"推"一下（离目标 1% / 1.5% / 2.2% 的距离），0.8 秒弹回
  if (!dbg) for (const [i, b] of C.big.entries()) { const tau = t - b.sound; if (tau > 0 && tau < 2) { const f = (1 - Math.exp(-tau / .05)) * Math.exp(-tau / .35) * [.01, .015, .022][i] * 1.5; sh.pos = sh.pos.clone().lerp(sh.look, f); } }
  camera.position.copy(sh.pos); camera.lookAt(sh.look); camera.fov = 2 * Math.atan(Math.tan(sh.fov * Math.PI / 360) * k) * 180 / Math.PI;
  if (window.__deerCam) { const r = deer3.root, q = window.__deerCam, a = r.rotation.y + q.az; camera.position.set(r.position.x + Math.cos(a) * q.d, q.y, r.position.z - Math.sin(a) * q.d); camera.lookAt(r.position.x, .6, r.position.z); camera.fov = 30; sh.center = null; }   // 仅调试：近看小鹿
  // 移轴：镜头保持水平，把 center 那一点移到画面中心的高度（竖线不会汇聚）
  if (sh.center && (sh.shiftK ?? 1) > 1e-3) { const rel = sh.center.clone().sub(camera.position), up = V(0, 1, 0).applyQuaternion(camera.quaternion), fw = camera.getWorldDirection(V(0, 0, 0));
    const sy = rel.dot(up) / (Math.max(.1, rel.dot(fw)) * Math.tan(camera.fov * Math.PI / 360)) * (sh.shiftK ?? 1);
    camera.setViewOffset(innerWidth, innerHeight, 0, -sy * innerHeight / 2, innerWidth, innerHeight); } else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  updateFlames(t);                                   // 放在镜头之后：光晕要按这一帧的镜头远近缩放
  if (!dbg) {
    // 呼吸：几层慢的起伏（0.1° 上下），静止那一段渐渐收成 0；重击后 2 帧来一下震动，0.8 秒衰减
    const wt = wclock(t), br = .0018 * (1 - ss(STILL0 - .2, STILL0 + 1.2, t) * (1 - ss(STRIKE + .6, STRIKE + 2.5, t)));
    const tr = t > STRIKE + .06 ? Math.pow(Math.max(0, 1 - (t - STRIKE - .06) / .8), 2) * .007 : 0;
    camera.rotateY(br * (Math.sin(wt * 1.13) * .6 + Math.sin(wt * 2.31 + 1) * .3 + Math.sin(wt * .47 + 2) * .4) + tr * Math.sin(t * 61));
    camera.rotateX(br * (Math.sin(wt * .91 + .5) * .6 + Math.sin(wt * 1.87 + 2.2) * .3) + tr * Math.sin(t * 47 + 1));
    camera.rotateZ(br * .4 * Math.sin(wt * .63 + 4));
  }
  world.update(wclock(t), camera);
  // 结尾
  // 不黑屏：窗扇合上、停一会儿，这一帧（合上的窗）直接成为谢幕里纸剧场台上的布景
  const endNote = ss(CLOSE1 + .8, CLOSE1 + 1.6, t);
  fade.style.background = 'transparent'; fade.style.alignItems = 'flex-end';
  fade.style.opacity = endNote; fade.textContent = endNote > .01 ? '（此处接现有谢幕：合上的窗这一帧成为纸剧场台上的布景）' : '';
  const sec = Object.entries(C.sections).filter(([, v]) => v <= t).pop();
  hud.textContent = `${t < 0 ? '序幕' : (sec ? sec[0] : '')} · ${t.toFixed(1)} 秒 · ${sh.name}`;
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__god = { world, camera, C, tNow, V, deer3, room, seek(t) { clock.mode = 'wall'; clock.wall0 = performance.now() / 1000; clock.from = t; start.remove?.(); }, freeze(t) { clock.mode = 'idle'; clock.from = t; start.remove?.(); } };
