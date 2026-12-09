// 第 2 关的画面：皮影戏台。
// 幕布是一块着色器平面：每个像素朝灯连一条线，被哪件皮影挡住，就染上那件皮影的颜色并变暗（和判定用同一组多边形）。
// 皮影本身是贴在幕前的平面：彩色半透明的皮子，镂空的花纹和内轮廓是透光的缝；鹿是黑皮子做的，关节能动，下面有两根操纵杆。
import { FAR_TREE_GLSL } from './farTree.js';
import * as THREE from 'three';
import { X, Y } from './geom.js';
import { SHELF, FIG, MILL } from './logic2.js';

const U = 1 / 165;                      // 设计坐标 1 像素 = 多少三维单位
export const SCREEN = { x0: 4, x1: 386, y0: 22, y1: 690 };
const MAXE = 72, MAXO = 10;

// ---------- 镂空皮影的贴图 ----------
const PX = 7;                           // 每个设计像素画多少个贴图像素
function bboxOf(polys) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  polys.forEach(p => p.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
  return { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2 };
}
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.ceil(w)); c.height = Math.max(4, Math.ceil(h)); return c; };
function pathOf(g, polys, ox, oy) {
  g.beginPath();
  polys.forEach(p => p.forEach(([x, y], i) => i ? g.lineTo((x - ox) * PX, (y - oy) * PX) : g.moveTo((x - ox) * PX, (y - oy) * PX)));
  polys.forEach(() => g.closePath());
}
// 把形状往里收 inset 个设计像素后的遮罩
function eroded(polys, b, inset, w, h) {
  const c = canvasOf(w, h), g = c.getContext('2d');
  pathOf(g, polys, b.x0, b.y0); g.fillStyle = '#fff'; g.fill('evenodd');
  if (inset > 0) { g.globalCompositeOperation = 'destination-out'; g.lineWidth = inset * 2 * PX; g.lineJoin = 'round'; pathOf(g, polys, b.x0, b.y0); g.stroke(); }
  return c;
}
// 镂空花纹（设计坐标里画，按 PX 放大）
const PATTERNS = {
  dots(g, b) { for (let y = b.y0; y < b.y1; y += 6) for (let x = b.x0 + ((y / 6) % 2) * 3; x < b.x1; x += 6) { g.beginPath(); g.arc((x - b.x0) * PX, (y - b.y0) * PX, .9 * PX, 0, 7); g.fill(); } },
  flower(g, b) {
    for (let y = b.y0 + 4; y < b.y1; y += 9) for (let x = b.x0 + 4 + ((Math.round(y) / 9) % 2) * 4.5; x < b.x1; x += 9) {
      const cx = (x - b.x0) * PX, cy = (y - b.y0) * PX;
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.ellipse(cx + Math.cos(a) * 1.5 * PX, cy + Math.sin(a) * 1.5 * PX, 1.25 * PX, .55 * PX, a, 0, 7); g.fill(); }
    }
  },
  scale(g, b) { g.lineWidth = .55 * PX; for (let y = b.y0; y < b.y1 + 4; y += 4) for (let x = b.x0 + ((Math.round(y) / 4) % 2) * 3; x < b.x1 + 4; x += 6) { g.beginPath(); g.arc((x - b.x0) * PX, (y - b.y0) * PX, 2.6 * PX, .15 * Math.PI, .85 * Math.PI); g.stroke(); } },
  slits(g, b) { for (let y = b.y0 + 3; y < b.y1; y += 3.2) g.fillRect(0, (y - b.y0) * PX, (b.x1 - b.x0) * PX, .55 * PX); },
  chevron(g, b) { g.lineWidth = .6 * PX; for (let y = b.y0 + 4; y < b.y1; y += 5) for (let x = b.x0 + 2; x < b.x1; x += 6) { const cx = (x - b.x0) * PX, cy = (y - b.y0) * PX; g.beginPath(); g.moveTo(cx - 1.6 * PX, cy + 1.2 * PX); g.lineTo(cx, cy); g.lineTo(cx + 1.6 * PX, cy + 1.2 * PX); g.stroke(); } },
  curls(g, b) { g.lineWidth = .6 * PX; for (let y = b.y0 + 3; y < b.y1; y += 5.5) for (let x = b.x0 + 3 + ((Math.round(y) / 5.5) % 2) * 2.7; x < b.x1; x += 5.5) { g.beginPath(); g.arc((x - b.x0) * PX, (y - b.y0) * PX, 1.5 * PX, 0, Math.PI * 1.5); g.stroke(); } },
  none() {},
};
const STYLE = { box: 'flower', bottle: 'scale', crate: 'dots', tin: 'flower', books: 'slits', plank: 'slits', jar: 'curls', drawer: 'dots', base: 'flower', wand: 'chevron', bauble: 'curls', 羊: 'curls', 孩子: 'dots', 冷杉: 'chevron', shelf: 'flower' };

/** 一块镂空皮影的贴图：皮子（半透明有色）+ 内轮廓的刻缝 + 花纹的洞 */
function carvedTexture(polys, color, style, { leather = .82, edgeInk = .7, slit = true } = {}) {
  const b = bboxOf(polys), w = (b.x1 - b.x0) * PX, h = (b.y1 - b.y0) * PX;
  const c = canvasOf(w, h), g = c.getContext('2d');
  // 皮子
  pathOf(g, polys, b.x0, b.y0); g.fillStyle = color; g.globalAlpha = leather; g.fill('evenodd'); g.globalAlpha = 1;
  // 皮子的纹理：一点点深浅不匀
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const n = (Math.random() - .5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  // 外缘的墨线
  g.strokeStyle = `rgba(30,14,8,${edgeInk})`; g.lineWidth = .9 * PX; g.lineJoin = 'round'; pathOf(g, polys, b.x0, b.y0); g.save(); g.clip('evenodd'); g.stroke(); g.restore();
  // 要刻掉的部分：内轮廓的一圈缝 + 花纹（只在往里收过的区域里）
  const cut = canvasOf(w, h), cg = cut.getContext('2d');
  cg.fillStyle = '#fff'; cg.strokeStyle = '#fff';
  if (slit) { cg.drawImage(eroded(polys, b, 1.7, w, h), 0, 0); cg.globalCompositeOperation = 'destination-out'; cg.drawImage(eroded(polys, b, 2.3, w, h), 0, 0); cg.globalCompositeOperation = 'source-over'; }
  const pat = canvasOf(w, h), pg = pat.getContext('2d'); pg.fillStyle = '#fff'; pg.strokeStyle = '#fff';
  (PATTERNS[style] || PATTERNS.dots)(pg, b);
  pg.globalCompositeOperation = 'destination-in'; pg.drawImage(eroded(polys, b, 3.6, w, h), 0, 0);
  cg.drawImage(pat, 0, 0);
  g.globalCompositeOperation = 'destination-out'; g.drawImage(cut, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { tex, b };
}

// 皮影的材质：被幕后的灯透过来照亮（离灯越近越亮），颜色是皮子本身的颜色
const lampU = { uLamp: { value: new THREE.Vector2(200, 200) }, uLit: { value: 1 }, uDim: { value: 1 } };
function puppetMaterial(tex, { dark = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, uOp: { value: 1 }, uGlow: { value: 0 }, ...lampU },
    vertexShader: `varying vec2 vUv; varying vec2 vD;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vD = vec2(w.x * 165.0 + 195.0, 470.0 - w.y * 165.0); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec2 uLamp; uniform float uLit, uDim, uOp, uGlow; varying vec2 vUv; varying vec2 vD;
      void main(){
        vec4 t = texture2D(map, vUv);
        float d = length(vD - uLamp);
        float I = uLit * uDim * (1.55 / (1.0 + pow(d / 165.0, 2.0)));
        vec3 c = ${dark ? 't.rgb * (.5 + .5 * I)' : 't.rgb * (.12 + .95 * min(I, 1.05))'} + uGlow * vec3(1.0,.8,.5) * t.a;
        gl_FragColor = vec4(1.0 - exp(-c * 1.35), t.a * uOp);
        #include <colorspace_fragment>
      }`,
  });
}
function puppetMesh(polys, color, style, opts) {
  const { tex, b } = carvedTexture(polys, color, style, opts);
  const geo = new THREE.PlaneGeometry((b.x1 - b.x0) * U, (b.y1 - b.y0) * U);
  const m = new THREE.Mesh(geo, puppetMaterial(tex, opts));
  m.position.set(X((b.x0 + b.x1) / 2), Y((b.y0 + b.y1) / 2), 0);
  m.userData.home = m.position.clone();
  return m;
}

// ---------- 鹿：黑皮子，带关节 ----------
// 原点在脚底中点，朝右；单位是设计像素，y 向上为负（和画布一致）
function deerPart(draw, w, h, ox, oy, holes) {
  const S = 8, c = canvasOf(w * S, h * S), g = c.getContext('2d');
  g.translate(ox * S, oy * S); g.scale(S, S);
  g.fillStyle = '#17100c'; g.strokeStyle = '#17100c'; g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  if (holes) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000'; holes(g); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(w * U, h * U); geo.translate((w / 2 - ox) * U, -(h / 2 - oy) * U, 0);
  return new THREE.Mesh(geo, puppetMaterial(tex, { dark: true }));
}
function buildDeer() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // 身子 + 脖子 + 头 + 角（一整片）
  const torso = deerPart(g => {
    g.beginPath();
    g.moveTo(-14, -16); g.bezierCurveTo(-15, -22, -8, -24, 0, -23); g.bezierCurveTo(5, -23, 8, -24, 10, -27);
    g.lineTo(13, -33); g.bezierCurveTo(14, -36, 17, -37, 19, -35.5); g.lineTo(23.5, -33); g.bezierCurveTo(24.5, -32, 23.5, -30.5, 22, -30.8);
    g.lineTo(18, -31); g.bezierCurveTo(16, -27, 14, -21, 12, -16); g.bezierCurveTo(11, -12, 4, -11.5, -2, -12); g.bezierCurveTo(-8, -12, -14, -11, -14, -16); g.fill();
    g.beginPath(); g.moveTo(-14, -18); g.quadraticCurveTo(-18, -20, -17.5, -23); g.quadraticCurveTo(-15, -21, -13, -20); g.fill(); // 尾巴
    g.beginPath(); g.ellipse(15.5, -36.5, 3.2, 1.2, -.7, 0, 7); g.fill();                                                          // 耳朵
    g.lineWidth = 1.2; g.beginPath();                                                                                              // 角
    g.moveTo(17.5, -36); g.quadraticCurveTo(16, -42, 13, -47); g.moveTo(16, -41.5); g.quadraticCurveTo(12, -42, 10.5, -44.5); g.moveTo(14.5, -45); g.lineTo(16.5, -48.5);
    g.moveTo(19, -36); g.quadraticCurveTo(21, -42, 24, -46); g.moveTo(20.6, -41.5); g.quadraticCurveTo(24, -41, 26, -43); g.moveTo(22.8, -44.5); g.lineTo(21.8, -48.5);
    g.stroke();
  }, 46, 40, 20, 50, g => {
    g.lineWidth = .45; g.beginPath(); g.moveTo(-11, -17); g.bezierCurveTo(-10, -21, -3, -21.5, 3, -21); g.bezierCurveTo(7, -21, 9, -22, 10.5, -24.5); g.stroke(); // 内轮廓的刻缝
    g.beginPath(); g.moveTo(-11, -15); g.bezierCurveTo(-8, -13.5, 2, -13.5, 8, -14.5); g.stroke();
    g.beginPath(); for (let a = 0; a < 7; a += .25) { const r = .4 + a * .32; const x = -7 + Math.cos(a) * r, y = -17.5 + Math.sin(a) * r; a ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); // 臀上的漩涡
    [[-1, -18.5], [2.5, -17], [6, -18.5], [-3, -15.5], [4, -15]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, .65, 0, 7); g.fill(); });
    g.beginPath(); g.arc(19.6, -33.6, .7, 0, 7); g.fill();                                                                         // 眼睛
    g.beginPath(); g.moveTo(12.5, -27); g.lineTo(15.5, -30.5); g.stroke();
  });
  body.add(torso);
  // 四条腿（各自绕胯/肩转）
  const legs = [[-9, -14], [-6, -14], [7, -14], [10, -14]].map(([x, y], i) => {
    const pivot = new THREE.Group(); pivot.position.set(x * U, -y * U, i % 2 ? -.0005 : .0005);
    const leg = deerPart(g => {
      g.beginPath(); g.moveTo(-1.8, 0); g.lineTo(1.8, 0); g.lineTo(1.1, 7); g.lineTo(1.3, 12.5); g.lineTo(-.6, 14); g.lineTo(-1.1, 12.5); g.lineTo(-.9, 7); g.closePath(); g.fill();
    }, 6, 17, 3, 1.5, g => { g.beginPath(); g.arc(0, 1.2, .6, 0, 7); g.fill(); g.beginPath(); g.arc(.1, 7.2, .45, 0, 7); g.fill(); });
    pivot.add(leg); body.add(pivot); return pivot;
  });
  // 操纵杆：从脖子和背上斜着伸到幕的下面
  const rodM = new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: .85 });
  const rods = [[12, -24, 36], [-6, -20, 22]].map(([x, y, lean]) => {
    const len = 140, geo = new THREE.PlaneGeometry(.9 * U, len * U); geo.translate(0, -len / 2 * U, 0);
    const r = new THREE.Mesh(geo, rodM); r.position.set(x * U, -y * U, .001); r.rotation.z = -Math.atan2(lean, len); body.add(r); return r;
  });
  root.userData = { legs, torso, body, rods, rodM };
  return root;
}

// ---------- 雪景球（目标）：浅蓝的皮子，雕着雪花 ----------
function buildGlobe() {
  const g = new THREE.Group();
  const r = 15, disc = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; disc.push([Math.cos(a) * r, -22 + Math.sin(a) * r]); }
  const glass = puppetMesh([disc], '#9cc4e8', 'dots', { leather: .55, slit: true });          // 玻璃上镂空的点就是雪
  const base = puppetMesh([[[-12, 0], [-10, -8], [10, -8], [12, 0]]], '#b4572f', 'dots');
  const tree = puppetMesh([[[-7, -10], [-2.5, -18], [-4.5, -18], [0, -30], [4.5, -18], [2.5, -18], [7, -10]]], '#3f8a5a', 'chevron', { slit: false });
  [glass, base, tree].forEach(m => { m.userData.home = m.position.clone(); g.add(m); });
  // 雪花：几颗镂空的小六角
  return { group: g, glass, parts: [glass, base, tree] };
}

// ---------- 风车：铜杆 + 四片叶 ----------
function buildMill() {
  const g = new THREE.Group();
  const pole = puppetMesh([[[MILL.x - .9, 600], [MILL.x - .9, MILL.y], [MILL.x + .9, MILL.y], [MILL.x + .9, 600]]], '#c9a45a', 'none', { slit: false, leather: .95 });
  g.add(pole);
  const hub = new THREE.Group(); hub.position.set(X(MILL.x), Y(MILL.y), .002); g.add(hub);
  const blade = [[0, -1.6], [19, -4.2], [20, 1.5], [0, 1.6]];
  for (let k = 0; k < 4; k++) {
    const m = puppetMesh([blade.map(([x, y]) => [x + 195, y + 470])], '#d9b25a', 'slits', { leather: .9 });
    m.position.set((m.position.x), (m.position.y), 0); // 以 (195,470) 为原点画的，正好是三维原点
    const p = new THREE.Group(); p.rotation.z = k * Math.PI / 2; p.add(m); hub.add(p);
  }
  return { group: g, hub };
}

// ---------- 彩蛋：圣诞老人的雪橇剪影 ----------
// 不是道具，只是幕上一道影子：灯举到链子最高处停一会儿，雪橇和两头鹿从幕的上半截飞过去。不进挡光的多边形，不影响鹿能走的影子。
function sleighTexture() {
  const c = canvasOf(512, 192), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const deer = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.ellipse(0, 0, 30, 12, -.08, 0, 7); g.fill();                       // 身子
    g.beginPath(); g.moveTo(18, -6); g.quadraticCurveTo(30, -22, 36, -30); g.lineTo(44, -26); g.quadraticCurveTo(34, -12, 28, 4); g.fill();   // 脖子
    g.beginPath(); g.ellipse(42, -30, 10, 5.5, .35, 0, 7); g.fill();                    // 头
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(38, -34); g.quadraticCurveTo(34, -50, 26, -56); g.moveTo(35, -45); g.lineTo(42, -52); g.moveTo(31, -51); g.lineTo(28, -60); g.stroke();   // 鹿角
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(20, 6); g.lineTo(34, 16); g.lineTo(46, 14); g.moveTo(14, 8); g.lineTo(30, 22); g.lineTo(40, 24);      // 前腿往前伸
    g.moveTo(-20, 6); g.lineTo(-36, 14); g.lineTo(-50, 22); g.moveTo(-14, 8); g.lineTo(-30, 20); g.lineTo(-42, 30); g.stroke();   // 后腿往后蹬
    g.lineWidth = 4; g.beginPath(); g.moveTo(-28, -4); g.lineTo(-36, -10); g.stroke();   // 尾巴
    g.restore();
  };
  deer(430, 64, 1); deer(318, 84, .95);
  // 缰绳
  g.lineWidth = 2; g.beginPath(); g.moveTo(214, 104); g.quadraticCurveTo(270, 104, 300, 88); g.moveTo(330, 84); g.quadraticCurveTo(380, 80, 420, 66); g.stroke();
  // 雪橇：车身 + 前头卷起来的滑板
  g.beginPath(); g.moveTo(84, 92); g.lineTo(96, 140); g.lineTo(196, 140); g.quadraticCurveTo(222, 130, 220, 100); g.quadraticCurveTo(210, 92, 200, 104); g.lineTo(188, 112); g.lineTo(100, 112); g.closePath(); g.fill();
  g.lineWidth = 5; g.beginPath(); g.moveTo(70, 158); g.lineTo(212, 158); g.quadraticCurveTo(246, 156, 240, 136); g.quadraticCurveTo(234, 124, 226, 134); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(110, 140); g.lineTo(104, 158); g.moveTo(184, 140); g.lineTo(190, 158); g.stroke();
  // 礼物袋
  g.beginPath(); g.ellipse(106, 84, 26, 30, -.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(96, 58); g.lineTo(104, 44); g.lineTo(118, 50); g.lineTo(112, 60); g.fill();
  // 圣诞老人：身子、头、往后飘的帽子和绒球
  g.beginPath(); g.ellipse(160, 92, 24, 22, 0, 0, 7); g.fill();
  g.beginPath(); g.arc(170, 60, 12, 0, 7); g.fill();
  g.beginPath(); g.moveTo(160, 54); g.quadraticCurveTo(150, 34, 128, 40); g.lineTo(134, 46); g.quadraticCurveTo(150, 46, 180, 52); g.fill();
  g.beginPath(); g.arc(126, 42, 6, 0, 7); g.fill();
  g.beginPath(); g.ellipse(180, 68, 8, 10, .3, 0, 7); g.fill();                       // 胡子
  g.lineWidth = 5; g.beginPath(); g.moveTo(176, 88); g.lineTo(204, 96); g.stroke();   // 握缰绳的胳膊
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}

// ---------- 幕布 ----------
function buildScreen() {
  const w = (SCREEN.x1 - SCREEN.x0) * U, h = (SCREEN.y1 - SCREEN.y0) * U;
  const geo = new THREE.PlaneGeometry(w, h);
  const E = Array.from({ length: MAXE }, () => new THREE.Vector4()), O = Array.from({ length: MAXO }, () => new THREE.Vector4()), OB = Array.from({ length: MAXO }, () => new THREE.Vector4()), OC = Array.from({ length: MAXO }, () => new THREE.Color());
  const mat = new THREE.ShaderMaterial({
    uniforms: { uE: { value: E }, uO: { value: O }, uOB: { value: OB }, uOC: { value: OC }, uNO: { value: 0 }, uTime: { value: 0 }, uHeat: { value: 0 }, uMill: { value: new THREE.Vector2(MILL.x, MILL.y) }, uGoal: { value: new THREE.Vector3() }, uSl: { value: sleighTexture() }, uSlR: { value: new THREE.Vector4(-999, 0, 96, 36) }, uSlA: { value: 0 }, ...lampU },
    vertexShader: `varying vec2 vD; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vD = vec2(w.x * 165.0 + 195.0, 470.0 - w.y * 165.0); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec4 uE[${MAXE}]; uniform vec4 uO[${MAXO}]; uniform vec4 uOB[${MAXO}]; uniform vec3 uOC[${MAXO}]; uniform int uNO;
      uniform vec2 uLamp, uMill; uniform vec3 uGoal; uniform sampler2D uSl; uniform vec4 uSlR; uniform float uSlA; uniform float uLit, uDim, uTime, uHeat; varying vec2 vD;
      ${FAR_TREE_GLSL}
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
      bool segHit(vec2 p, vec2 q, vec2 a, vec2 b){
        vec2 r = q - p, s = b - a; float d = r.x * s.y - r.y * s.x; if (abs(d) < 1e-9) return false;
        vec2 ap = a - p; float t = (ap.x * s.y - ap.y * s.x) / d, u = (ap.x * r.y - ap.y * r.x) / d;
        return t > 1e-6 && t < 1.0 - 1e-6 && u >= 0.0 && u <= 1.0;
      }
      void main(){
        vec2 p = vD;
        // 灯光：油灯在幕后，越近越亮；火苗轻轻地跳
        float fl = 1.0 + .035 * sin(uTime * 13.0) + .025 * sin(uTime * 7.3 + 1.0);
        float d = length(p - uLamp);
        float I = uLit * uDim * fl * (1.35 / (1.0 + pow(d / 150.0, 2.0)));
        // 每件皮影：从这个像素到灯的线被它挡住，就染上它的颜色、变暗
        vec3 tr = vec3(1.0);
        vec2 lo = min(p, uLamp), hi = max(p, uLamp);
        for (int o = 0; o < ${MAXO}; o++) {
          if (o >= uNO) break;
          vec4 bb = uOB[o];
          if (hi.x < bb.x || lo.x > bb.z || hi.y < bb.y || lo.y > bb.w) continue;
          int s = int(uO[o].x), n = int(uO[o].y);
          bool hit = false, inside = false;
          for (int k = 0; k < ${MAXE}; k++) {
            if (k >= n) break;
            vec4 e = uE[s + k];
            if (!hit && segHit(p, uLamp, e.xy, e.zw)) hit = true;
            if ((e.y > p.y) != (e.w > p.y) && p.x < (e.z - e.x) * (p.y - e.y) / (e.w - e.y) + e.x) inside = !inside;
          }
          if (hit && !inside) tr *= uOC[o] * .42 + .01;
        }
        // 雪橇的剪影（彩蛋）
        vec2 su = (p - uSlR.xy) / uSlR.zw;
        // 朋友（手机）：雪橇飞过时有一个明显的矩形框。原来只在矩形里面才取贴图（取样写在 if 里），手机显卡在框的边上算不准该用多糊的那层贴图，
        //   框边一圈变暗。现在每个像素都取样（坐标夹在 0–1 里），再乘一个"在不在框里"的系数；贴图也不做多层缩小版
        vec2 sc = clamp(su, 0.0, 1.0); float sIn = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
        tr *= 1.0 - .88 * uSlA * sIn * texture2D(uSl, vec2(sc.x, 1.0 - sc.y)).a;
        // 幕布：粗布的经纬 + 一点油渍的深浅
        float weave = .9 + .06 * sin(p.x * 2.6) * sin(p.y * 2.6) + .05 * (n2(p * .9) - .5);
        float stain = .93 + .14 * n2(p * .02 + 3.0);
        vec3 paper = vec3(1.0, .4, .12) * weave * stain;            // 线性空间的琥珀色（输出时会再转 sRGB）
        vec3 col = paper * (I * tr) + vec3(.006, .004, .005);
        // 灯本身透过幕布的一团亮
        float hot = exp(-d * d / (2.0 * 13.0 * 13.0)) * 2.2 + exp(-d * d / (2.0 * 45.0 * 45.0)) * .45;
        col += vec3(1.0, .62, .25) * hot * uLit * uDim * fl;
        // 远处那棵大树：幕布后面很远的一点光，透过粗布只看得出一棵小树的轮廓和树顶的星（比纸剧场窗外近了一点）
        col += farTree(vec2(p.x, -p.y), vec2(338.0, -318.0), 46.0, .8 * uDim, uTime);
        // 链子的影子
        float ch = (1.0 - smoothstep(.5, 1.3, abs(p.x - uLamp.x))) * step(p.y, uLamp.y - 14.0) * (.6 + .4 * step(.5, fract(p.y / 5.0)));
        col *= 1.0 - .75 * ch;
        // 风车被烤热的一团暖光
        float hm = length(p - uMill); col += vec3(1.0, .45, .15) * uHeat * exp(-hm * hm / (2.0 * 26.0 * 26.0)) * .6 * uDim;
        // 目标的一圈光
        float gd = length(p - uGoal.xy), gs = 32.0 + 28.0 * max(0.0, uGoal.z - 1.5);
        col += vec3(.6, .78, 1.0) * uGoal.z * exp(-gd * gd / (2.0 * gs * gs)) * .5;
        // 幕的四边：烟熏过的暗边
        vec2 q = (p - vec2(${(SCREEN.x0 + SCREEN.x1) / 2}.0, ${(SCREEN.y0 + SCREEN.y1) / 2}.0)) / vec2(${(SCREEN.x1 - SCREEN.x0) / 2}.0, ${(SCREEN.y1 - SCREEN.y0) / 2}.0);
        col *= 1.0 - .55 * pow(max(abs(q.x), abs(q.y)), 6.0);
        gl_FragColor = vec4(1.0 - exp(-col * 1.35), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(X((SCREEN.x0 + SCREEN.x1) / 2), Y((SCREEN.y0 + SCREEN.y1) / 2), -.004);
  return m;
}

// ---------- 戏台的框 ----------
function buildBooth() {
  const g = new THREE.Group();
  const lac = new THREE.MeshStandardMaterial({ color: 0x5a1712, roughness: .45, metalness: .1 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a45a, roughness: .35, metalness: .7 });
  const cx = X((SCREEN.x0 + SCREEN.x1) / 2), w = (SCREEN.x1 - SCREEN.x0) * U, top = Y(SCREEN.y0), bot = Y(SCREEN.y1);
  const post = (x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.11, top - bot + .9, .12), lac); m.position.set(x, (top + bot) / 2 - .05, .02); g.add(m); const t = new THREE.Mesh(new THREE.BoxGeometry(.13, .03, .14), gold); t.position.set(x, top + .2, .02); g.add(t); const b = t.clone(); b.position.y = bot - .02; g.add(b); };
  post(cx - w / 2 - .055); post(cx + w / 2 + .055);
  // 顶上的横梁：漆红 + 金色的云头
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + .5, .26, .14), lac); beam.position.set(cx, top + .14, .03); g.add(beam);
  const c = canvasOf(1024, 128), cg = c.getContext('2d');
  cg.fillStyle = '#5a1712'; cg.fillRect(0, 0, 1024, 128); cg.strokeStyle = '#d8b56a'; cg.lineWidth = 5;
  for (let i = 0; i < 9; i++) { const x = 56 + i * 114; cg.beginPath(); cg.arc(x, 64, 26, Math.PI * .2, Math.PI * 1.9); cg.stroke(); cg.beginPath(); cg.arc(x + 14, 58, 11, Math.PI, Math.PI * 2.6); cg.stroke(); }
  cg.strokeRect(10, 10, 1004, 108);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w + .5, .26), new THREE.MeshStandardMaterial({ map: tex, roughness: .5, metalness: .2 })); face.position.set(cx, top + .14, .101); g.add(face);
  // 台口的横栏：架子以下全挡住（换景时道具沉到它后面，操纵杆的下半截也藏在它后面）
  const railH = Y(641) - (bot - .3);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w + .24, railH, .05), lac); rail.position.set(cx, Y(641) - railH / 2, .03); g.add(rail);
  const railTrim = new THREE.Mesh(new THREE.BoxGeometry(w + .26, .018, .055), gold); railTrim.position.set(cx, Y(641) - .012, .031); g.add(railTrim);
  // 下面的围布：深红，挡住操纵的人
  const skirtTex = (() => { const k = canvasOf(512, 256), kg = k.getContext('2d'); kg.fillStyle = '#3a0f0c'; kg.fillRect(0, 0, 512, 256); for (let x = 0; x < 512; x += 16) { kg.fillStyle = `rgba(0,0,0,${.15 + .1 * Math.sin(x)})`; kg.fillRect(x, 0, 8, 256); } kg.fillStyle = '#c9a45a'; for (let x = 16; x < 512; x += 64) { kg.beginPath(); kg.arc(x, 40, 9, 0, 7); kg.fill(); } kg.fillRect(0, 12, 512, 4); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(w + .5, 1.3), new THREE.MeshStandardMaterial({ map: skirtTex, roughness: .9 })); skirt.position.set(cx, bot - .65, .06); g.add(skirt);
  // 两边的帘子
  [-1, 1].forEach(s => { const cur = new THREE.Mesh(new THREE.PlaneGeometry(.5, top - bot + 1.6), new THREE.MeshStandardMaterial({ map: skirtTex, roughness: .9, side: THREE.DoubleSide })); cur.position.set(cx + s * (w / 2 + .36), (top + bot) / 2 - .2, .1); cur.rotation.y = -s * .35; g.add(cur); });
  // 地板与墙
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, bot - 1.3, 2); g.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshStandardMaterial({ color: 0x120e10, roughness: 1 })); wall.position.set(0, 1.5, -1.2); g.add(wall);
  return g;
}

export function buildDio2() {
  const group = new THREE.Group();
  const screen = buildScreen(); group.add(screen);
  const booth = buildBooth(); group.add(booth);
  const set = new THREE.Group(); group.add(set);       // 当前这一段的道具（换段时整组从下面退出、再升上来）
  const shelf = puppetMesh([[[8, 620], [382, 620], [382, 640], [8, 640]]], '#6b3a1f', 'flower'); group.add(shelf);
  // 幕顶的雕花檐：一排垂下来的云头（在灯能到的高度以上，不参与挡光）
  const fr = [[SCREEN.x0, SCREEN.y0]];
  for (let x = SCREEN.x0; x <= SCREEN.x1 + .1; x += 1.5) { const k = ((x - SCREEN.x0) % 32) / 32; fr.push([x, 44 + 14 * Math.sin(k * Math.PI) ** .7]); }
  fr.push([SCREEN.x1, SCREEN.y0]);
  const frieze = puppetMesh([fr], '#9a2e1f', 'flower', { leather: .9 }); frieze.position.z = .001; group.add(frieze);
  const deer = buildDeer(); deer.position.z = .006; group.add(deer);
  const globe = buildGlobe(); globe.group.position.z = .003; set.add(globe.group);
  const mill = buildMill(); mill.group.visible = false; set.add(mill.group);
  const figs = FIG.map(f => f.parts.length ? puppetMesh(f.parts, f.color, STYLE[f.name]) : new THREE.Group());
  figs.forEach(m => { m.visible = false; set.add(m); });
  // 幕前一盏暖光，照亮戏台的框
  const spill = new THREE.PointLight(0xffb070, 2, 6, 1.6); spill.position.set(0, 0, .6); group.add(spill);
  const amb = new THREE.AmbientLight(0x261c22, .6); group.add(amb);
  let props = [], stageI = -1, offset = 0;
  const sl = { hold: 0, t: -1, cool: 0, seen: false };   // 雪橇彩蛋：灯在最高处停了多久、飞到哪了、冷却
  const shelfPoly = [[8, 620], [382, 620], [382, 640], [8, 640]];

  function setStage(def, i) {
    props.forEach(m => { set.remove(m); m.geometry.dispose(); m.material.uniforms.map.value.dispose(); m.material.dispose(); });
    props = def.props.map(p => { const m = puppetMesh(p.parts, p.color, STYLE[p.kind]); m.position.z = .001; set.add(m); return m; });
    const [gx, gy] = def.globe;
    globe.group.position.set(X(gx) - X(0), Y(gy) - Y(0), .003);
    mill.group.visible = !!def.carousel;
    stageI = i;
  }

  // 每帧把挡光的多边形送进幕布的着色器
  const SU = screen.material.uniforms;
  function feed(occ) {
    let e = 0, o = 0;
    const push = (poly, color) => {
      if (o >= MAXO || e + poly.length > MAXE) return;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      poly.forEach(([x, y], i) => { const b = poly[(i + 1) % poly.length]; SU.uE.value[e + i].set(x, y + offset, b[0], b[1] + offset); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      SU.uO.value[o].set(e, poly.length, 0, 0); SU.uOB.value[o].set(x0, y0 + offset, x1, y1 + offset); SU.uOC.value[o].set(color);
      e += poly.length; o++;
    };
    occ.forEach(({ poly, color }) => push(poly, color));
    // 架子本身也挡光（架子下面是暗的），它不随换段移动
    const off = offset; offset = 0; push(shelfPoly, '#000'); offset = off;
    SU.uNO.value = o;
  }

  function update(lg, dt, t, { dim = 1, lit = 1, finale = 0, jump = 0 } = {}) {
    const S = lg.S, D = lg.deer;
    if (S.si !== stageI) setStage(S.def, S.si);
    lampU.uLamp.value.set(lg.L.x, lg.L.y); lampU.uLit.value = lit; lampU.uDim.value = dim;
    SU.uTime.value = t; SU.uHeat.value = Math.min(1, S.heat / 1.1) * (S.near ? 1 : .6);
    feed(lg.occluders());
    // 雪橇彩蛋：灯举到链子最高处停 0.6 秒，雪橇从左往右、往上斜着飞过幕的上半截（约 6 秒）；飞完 15 秒内不再来
    sl.cool -= dt;
    // 业主（2026-12-09）：让基本所有人都能看到。第一次：玩家动过灯以后，灯在幕的上半截（y < 190）停 0.3 秒就飞（各段的灯一开始都在这附近，
    //   一拖灯就会看到）；之后照旧是藏起来的彩蛋：举到链子最高处停 0.6 秒
    const high = sl.seen ? lg.L.y < 100 : lg.L.y < 190 && !!lg.L.live;
    sl.hold = high && dim > .9 && lit > .5 && !finale ? sl.hold + dt : 0;
    if (sl.t < 0 && sl.hold > (sl.seen ? .6 : .3) && sl.cool <= 0) { sl.t = 0; sl.seen = true; }
    if (sl.t >= 0) {
      sl.t += dt / 6; const k = sl.t;
      SU.uSlR.value.set(-150 + 690 * k, 190 - 100 * k + 6 * Math.sin(k * 14), 140, 52.5); SU.uSlA.value = dim;
      if (k >= 1) { sl.t = -1; sl.cool = 15; SU.uSlA.value = 0; }
    }
    set.position.y = -offset * U;
    // 转盘
    figs.forEach((m, i) => { m.visible = !!S.def.carousel && i === S.fig; });
    if (S.def.carousel) { const f = figs[S.fig]; if (f.userData.home) { const s = lg.figScale(); f.scale.x = Math.max(.05, Math.abs(s)); f.position.x = X(MILL.x) + (f.userData.home.x - X(MILL.x)) * f.scale.x; } }
    mill.hub.rotation.z = -S.spin;
    // 目标
    const [gx, gy] = S.def.globe; const gp = .35 + .65 * S.goalPulse + .25 * Math.sin(t * 2);
    // 终章：鹿跳进去之后，球从里面亮起来，蓝白的光铺满半块幕
    SU.uGoal.value.set(gx, gy - 22 + offset, gp * dim + finale * 4);
    globe.glass.material.uniforms.uGlow.value = S.goalPulse * .35 + (S.stageDone ? .3 : 0) + finale * 1.4;
    // 鹿
    const u = deer.userData;
    deer.position.x = X(D.x); deer.position.y = Y(SHELF + (D.hy || 0)) ;
    deer.scale.set((D.face < 0 ? -1 : 1) * 1.35, 1.35, 1);   // 皮影的鹿比灰盒里的剪影大一号，看得清关节和镂空
    const sw = Math.sin(D.walk) * (D.moving ? .5 : 0);
    u.legs.forEach((l, i) => { l.rotation.z = (i % 2 ? sw : -sw) * (i < 2 ? 1 : -1); });
    u.body.position.y = Math.abs(Math.sin(D.walk)) * (D.moving ? .6 : 0) * U;
    u.torso.rotation.z = D.look > 0 ? .05 * Math.min(1, D.look) : 0;
    const op = D.fade * Math.min(1, Math.max(0, (dim - .22) / .5));   // 换景时灯暗下去，鹿也隐进黑里
    // 鹿跳的时候缩小一点（跳进小小的球里）
    if (jump > 0) { const k = 1.35 * (1 - .6 * jump); deer.scale.set(k, k, 1); }
    deer.traverse(o => { if (o.material && o.material.uniforms) o.material.uniforms.uOp.value = op; });
    u.rodM.opacity = .85 * op;
    // 散掉：碎成几片往上飘（用缩放 + 透明来近似）
    u.body.scale.setScalar(.85 + .15 * op);
  }

  // 世界里的提示：目标亮一下、鹿抬头看；第 3 段转盘的风车自己抖一下
  function hint(n, lg) { lg.S.goalPulse = 1; lg.deer.look = 1.5; if (lg.S.def.carousel && n >= 2 && lg.S.fig !== 2) lg.S.spin += 6; }

  return {
    group, deer, globe, update, hint,
    set offset(v) { offset = v; }, get offset() { return offset; },
    screenCenter: { x: X((SCREEN.x0 + SCREEN.x1) / 2), y: Y((SCREEN.y0 + SCREEN.y1) / 2), w: (SCREEN.x1 - SCREEN.x0) * U, h: (SCREEN.y1 - SCREEN.y0) * U },
  };
}
