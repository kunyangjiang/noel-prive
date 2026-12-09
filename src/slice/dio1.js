// 第 1 关的画面：纸剧场（toy theatre）。
// 一层层印刷的纸板：台口、垂幔、墙（窗是镂空的）、窗外的夜景幕、画框、壁灯托、凳子、猫、鸟。
// 纸板上的图案是手画的矢量，带一圈白色的裁切边和印刷的颗粒；金色部分是半金属，灯走过会闪。
// 真的东西只有三样：布做的幕和窗帘、玻璃的雪景球、黄铜灯笼。灯笼是真的点光源，每层纸板在后一层上投出真实的影子。
import * as THREE from 'three';
import { X, Y } from './geom.js';
import { FLOOR, STOOL, PERCH, RING, GLOBE, SILL, CAT_HOME } from './logic1.js';
import { buildLantern } from './world.js';
import { paint } from '../impasto.js';

const U = 1 / 165;
export const Z = { sky: -.95, wall: -.56, deco: -.53, sill: -.42, globe: -.44, rod: -.24, curtain: -.21, ring: -.19, bird: -.17, stool: -.1, cat: -.04, lamp: .3, show: .42, valance: .5, arch: .56 };
const INK = '#21150f', PAPER = '#efe4c8';

// ---------- 印刷纸板 ----------
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.ceil(w)); c.height = Math.max(4, Math.ceil(h)); return c; };
let grainC = null;
function grain() {
  if (grainC) return grainC;
  grainC = canvasOf(256, 256); const g = grainC.getContext('2d'), img = g.createImageData(256, 256), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = 214 + Math.random() * 41 - (Math.random() < .04 ? 40 : 0); d[i] = v; d[i + 1] = v * .985; d[i + 2] = v * .955; d[i + 3] = 255; }
  g.putImageData(img, 0, 0); return grainC;
}
// 纸的纤维：一张灰度的起伏图（长短不一的纤维 + 细颗粒 + 少量压痕），做 bumpMap，灯斜照时纸面才有纹理
let fiberT = null;
function fiberTex() {
  if (fiberT) return fiberT;
  const N = 512, c = canvasOf(N, N), g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = 128 + (Math.random() - .5) * 34; d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 2600; k++) {                 // 纤维：短弯线，亮暗都有，绕边重复画以便平铺
    const x = Math.random() * N, y = Math.random() * N, L = 6 + Math.random() * 26, a = Math.random() * Math.PI, bend = (Math.random() - .5) * 8;
    const v = Math.random() < .5 ? 170 + Math.random() * 60 : 60 + Math.random() * 40;
    g.strokeStyle = `rgba(${v},${v},${v},${.25 + Math.random() * .35})`; g.lineWidth = .6 + Math.random() * 1.1;
    for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
      g.beginPath(); g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * L / 2 - Math.sin(a) * bend, y + oy + Math.sin(a) * L / 2 + Math.cos(a) * bend, x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke();
    }
  }
  g.filter = 'blur(.6px)'; g.drawImage(c, 0, 0); g.filter = 'none';
  fiberT = new THREE.CanvasTexture(c); fiberT.wrapS = fiberT.wrapT = THREE.RepeatWrapping; fiberT.colorSpace = THREE.NoColorSpace; fiberT.anisotropy = 8;
  return fiberT;
}
// 纸的旧：大块的深浅不匀（印刷墨色不匀、受潮、褪色），相乘在颜色上
let mottleC = null;
function mottle() {
  if (mottleC) return mottleC;
  const N = 256, c = canvasOf(N, N), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
  for (let k = 0; k < 90; k++) {
    const x = Math.random() * N, y = Math.random() * N, r = 12 + Math.random() * 50, v = 205 + Math.random() * 50;
    for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${v},${v * .97 | 0},${v * .9 | 0},.45)`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
    }
  }
  return (mottleC = c);
}
/**
 * 一张印刷纸板。bbox 用设计像素（y 向下），draw(g) 在设计坐标里画。
 * margin：裁切时留下的白边宽度（设计像素）；0 表示不留（整幅的布景）。
 */
function card({ x0, y0, x1, y1, px = 4, margin = 1.3, draw, gold = true, grainA = .5, self = 0, mottleA = .55, warp = 0 }) {
  const m = margin + 1, w = (x1 - x0 + 2 * m) * px, h = (y1 - y0 + 2 * m) * px;
  const art = canvasOf(w, h), g = art.getContext('2d');
  g.scale(px, px); g.translate(-x0 + m, -y0 + m); g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  const out = canvasOf(w, h), o = out.getContext('2d');
  if (margin > 0) {
    // 白色的裁切边：把剪影往外扩一圈，外缘再压一道很淡的暗线（纸的切口）
    const sil = canvasOf(w, h), s = sil.getContext('2d');
    s.drawImage(art, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = PAPER; s.fillRect(0, 0, w, h);
    const dark = canvasOf(w, h), dg = dark.getContext('2d'); dg.drawImage(art, 0, 0); dg.globalCompositeOperation = 'source-in'; dg.fillStyle = 'rgba(70,48,30,.9)'; dg.fillRect(0, 0, w, h);
    const r = margin * px;
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; o.drawImage(dark, Math.cos(a) * (r + px * .35), Math.sin(a) * (r + px * .35)); }
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; o.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
  }
  o.drawImage(art, 0, 0);
  // 印刷颗粒（相乘），再按原来的形状收回透明
  const keep = canvasOf(w, h); keep.getContext('2d').drawImage(out, 0, 0);
  o.globalCompositeOperation = 'multiply'; o.globalAlpha = grainA; o.fillStyle = o.createPattern(grain(), 'repeat'); o.fillRect(0, 0, w, h);
  // 大块的深浅不匀：按设计坐标的尺度铺（一块约 60–200 设计像素），各张纸板错开
  o.globalAlpha = mottleA; const mp = o.createPattern(mottle(), 'repeat'); mp.setTransform(new DOMMatrix().scale(px * 1.4).translate(x0 * 3.1, y0 * 1.7)); o.fillStyle = mp; o.fillRect(0, 0, w, h);
  o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in'; o.drawImage(keep, 0, 0); o.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(out); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // 金色的地方是半金属、更亮滑：从颜色里挑出来做一张金属/粗糙度贴图（G = 粗糙度，B = 金属度）
  let mr = null;
  if (gold) {
    const d = o.getImageData(0, 0, out.width, out.height).data, mc = canvasOf(out.width, out.height), mg = mc.getContext('2d'), mi = mg.createImageData(out.width, out.height), md = mi.data;
    for (let i = 0; i < d.length; i += 4) {
      const r_ = d[i], g_ = d[i + 1], b_ = d[i + 2], isGold = r_ > 120 && g_ / r_ > .72 && b_ / r_ < .45;
      md[i] = 0; md[i + 1] = isGold ? 95 : 235; md[i + 2] = isGold ? 150 : 0; md[i + 3] = 255;
    }
    mg.putImageData(mi, 0, 0); mr = new THREE.CanvasTexture(mc);
  }
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, roughness: 1, metalness: mr ? 1 : 0, roughnessMap: mr, metalnessMap: mr, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  if (self) { mat.emissive = new THREE.Color(0xffe0c0); mat.emissiveMap = tex; mat.emissiveIntensity = self; }   // 台口在灯笼前面，灯照不到：当作被观众席的光照着
  // 纸的纤维起伏：纹理在世界里大约 0.3 米一块，纸板大小不同也一样细
  const bump = fiberTex().clone(); bump.needsUpdate = true; bump.repeat.set(w / px * U / .3, h / px * U / .3); bump.offset.set(x0 * .013 % 1, y0 * .017 % 1);
  mat.bumpMap = bump; mat.bumpScale = 4;
  const seg = warp ? 16 : 1;
  const geo = new THREE.PlaneGeometry(w / px * U, h / px * U, seg, seg);
  if (warp) {                                     // 大张的纸不是绝对平的：中间微微鼓起，边上有一点起伏，灯一照就有明暗过渡
    const pa = geo.attributes.position, W2 = w / px * U / 2, H2 = h / px * U / 2;
    for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / W2, v = pa.getY(i) / H2; pa.setZ(i, warp * ((1 - u * u) * (1 - v * v) * .8 + .2 * Math.sin(u * 5.3 + v * 2.1))); }
    geo.computeVertexNormals();
  }
  geo.translate(((x0 + x1) / 2) * U, -((y0 + y1) / 2) * U, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: tex, alphaTest: .5 });
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  return mesh;
}
/** 把一张以设计坐标画的纸板放回它在台上的位置 */
const placeFlat = (mesh, z) => { mesh.position.set(X(0), Y(0), z); return mesh; };

// ---------- 画图的小工具 ----------
const P = (g, pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (close) g.closePath(); };
function inkFill(g, fill, ink = INK, lw = .7) { g.fillStyle = fill; g.fill(); if (ink) { g.strokeStyle = ink; g.lineWidth = lw; g.stroke(); } }
function hatch(g, clipFn, [bx0, by0, bx1, by1], { gap = 1.6, angle = .8, lw = .35, color = 'rgba(33,21,15,.55)' } = {}) {
  g.save(); clipFn(); g.clip();
  g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
  const ca = Math.cos(angle), sa = Math.sin(angle), cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, R = Math.hypot(bx1 - bx0, by1 - by0) / 2 + 2;
  for (let s = -R; s < R; s += gap) { g.moveTo(cx + ca * -R - sa * s, cy + sa * -R + ca * s); g.lineTo(cx + ca * R - sa * s, cy + sa * R + ca * s); }
  g.stroke(); g.restore();
}
const lin = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
const goldV = (g, y0, y1) => lin(g, 0, y0, 0, y1, [[0, '#f6dc8a'], [.45, '#d1a24a'], [.55, '#a87a2c'], [1, '#e8c470']]);
const goldH = (g, x0, x1) => lin(g, x0, 0, x1, 0, [[0, '#a87a2c'], [.35, '#f3d67f'], [.6, '#c89640'], [1, '#8c6222']]);
function scroll(g, x, y, r, dir = 1, lw = 1.6) {          // 一个金色的卷草
  g.beginPath(); for (let a = 0; a < 9; a += .2) { const rr = r * (1 - a / 10); const px = x + dir * Math.cos(a) * rr, py = y + Math.sin(a) * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); }
  g.strokeStyle = '#7a5418'; g.lineWidth = lw + .9; g.stroke(); g.strokeStyle = '#e9c46c'; g.lineWidth = lw; g.stroke();
}
function holly(g, x, y, s = 1, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  [[-1, -.5], [1, .4]].forEach(([d, r]) => {
    g.save(); g.rotate(r * d);
    g.beginPath(); g.moveTo(0, 0);
    for (let i = 0; i <= 4; i++) { const t = i / 4; g.quadraticCurveTo(d * (2 + 9 * t), -3.2 + (i % 2 ? -1.6 : 1.4), d * (3 + 9 * t), (i % 2 ? -3.6 : -.2)); }
    g.quadraticCurveTo(d * 7, 4, 0, 0); inkFill(g, '#2f5a36', INK, .45); g.restore();
  });
  [[0, -1.5], [2.3, .2], [-2, .6]].forEach(([bx, by]) => { g.beginPath(); g.arc(bx, by, 1.6, 0, 7); inkFill(g, '#c8262a', INK, .35); g.beginPath(); g.arc(bx - .5, by - .5, .45, 0, 7); g.fillStyle = '#ffd9c0'; g.fill(); });
  g.restore();
}

// ---------- 台口（最前面的一层）----------
const OPEN = { x0: 4, x1: 386, y0: 36, y1: 800, arc: 62 };
function archPath(g) {           // 台口的洞：上边是一道浅拱
  g.moveTo(OPEN.x0, OPEN.y1); g.lineTo(OPEN.x0, OPEN.y0 + OPEN.arc);
  g.bezierCurveTo(OPEN.x0 + 10, OPEN.y0 + 8, OPEN.x1 - 10, OPEN.y0 + 8, OPEN.x1, OPEN.y0 + OPEN.arc);
  g.lineTo(OPEN.x1, OPEN.y1); g.closePath();
}
function buildArch() {
  return card({
    x0: -78, y0: -96, x1: 468, y1: 905, px: 2.6, margin: 1.6, self: .3, draw: g => {
      // 外轮廓：两根壁柱 + 顶上的山花
      g.beginPath();
      const outline = () => {
        g.moveTo(-74, 905); g.lineTo(-74, -2); g.lineTo(-58, -14); g.lineTo(60, -14);
        g.bezierCurveTo(100, -14, 130, -58, 195, -88); g.bezierCurveTo(260, -58, 290, -14, 330, -14);
        g.lineTo(448, -14); g.lineTo(464, -2); g.lineTo(464, 905); g.closePath();
      };
      outline(); archPath(g);
      g.fillStyle = lin(g, 0, -90, 0, 905, [[0, '#8e1a22'], [.5, '#7a1219'], [1, '#5c0c12']]); g.fill('evenodd');
      // 深红的面上压一层细细的竖纹（像丝绒的印刷）
      // 业主（2026-12-09 精致化）：原来竖纹按整个长方形裁，山花两肩外面透明的地方也画上了，台口顶上两角是一片密密的竖纹。现在只画在台口的面上
      g.save(); g.beginPath(); outline(); archPath(g); g.clip('evenodd');
      for (let x = -80; x < 470; x += 2.2) { g.fillStyle = `rgba(0,0,0,${.05 + .04 * Math.sin(x * 1.7)})`; g.fillRect(x, -100, 1, 1010); }
      g.restore();
      // 洞口一圈金色的线脚
      g.save(); g.beginPath(); g.moveTo(-6, 806); g.lineTo(-6, OPEN.y0 + OPEN.arc - 4); g.bezierCurveTo(4, OPEN.y0 - 6, 386, OPEN.y0 - 6, 396, OPEN.y0 + OPEN.arc - 4); g.lineTo(396, 806); g.closePath(); archPath(g);
      g.fillStyle = '#d3a44c'; g.fill('evenodd'); g.strokeStyle = '#6e4a14'; g.lineWidth = .8; g.stroke(); g.restore();
      g.strokeStyle = '#f7e09a'; g.lineWidth = 1; g.beginPath(); g.moveTo(-3, 803); g.lineTo(-3, OPEN.y0 + OPEN.arc - 2); g.bezierCurveTo(7, OPEN.y0 - 2, 383, OPEN.y0 - 2, 393, OPEN.y0 + OPEN.arc - 2); g.lineTo(393, 803); g.stroke();
      // 珠串线
      for (let y = OPEN.y0 + OPEN.arc + 8; y < 796; y += 7) [-9.5, 399.5].forEach(x => { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fillStyle = '#e8c36a'; g.fill(); g.strokeStyle = '#6e4a14'; g.lineWidth = .4; g.stroke(); });
      // 两根壁柱：凹槽 + 柱头 + 柱础
      [[-66, -18], [408, 452]].forEach(([a, b]) => {
        const w = b - a;
        P(g, [[a, 70], [b, 70], [b, 790], [a, 790]]); g.fillStyle = lin(g, a, 0, b, 0, [[0, '#5c0c12'], [.3, '#9a2028'], [.7, '#86161e'], [1, '#4c080e']]); g.fill();
        for (let k = 1; k < 5; k++) { const x = a + w * k / 5; g.fillStyle = goldH(g, x - 1.6, x + 1.6); g.fillRect(x - 1.4, 84, 2.8, 694); }
        P(g, [[a - 6, 48], [b + 6, 48], [b + 2, 70], [a - 2, 70]]); inkFill(g, goldV(g, 48, 70), '#6e4a14', .6);
        scroll(g, a + 6, 60, 7, 1, 1.4); scroll(g, b - 6, 60, 7, -1, 1.4);
        P(g, [[a - 4, 790], [b + 4, 790], [b + 8, 806], [a - 8, 806]]); inkFill(g, goldV(g, 790, 806), '#6e4a14', .6);
      });
      // 山花：金色的边、卷草、中间一颗星和冬青
      g.beginPath(); g.moveTo(-58, -10); g.lineTo(60, -10); g.bezierCurveTo(100, -10, 130, -54, 195, -84); g.bezierCurveTo(260, -54, 290, -10, 330, -10); g.lineTo(448, -10);
      g.strokeStyle = '#6e4a14'; g.lineWidth = 5.4; g.stroke(); g.strokeStyle = '#e2b95c'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#fbe7a6'; g.lineWidth = .9; g.stroke();
      [[90, 6, 1], [300, 6, -1], [140, -20, 1], [250, -20, -1]].forEach(([x, y, d]) => { scroll(g, x, y, 11, d, 2); scroll(g, x + d * 22, y + 4, 7, -d, 1.5); });
      g.beginPath(); g.ellipse(195, -38, 30, 24, 0, 0, 7); g.fillStyle = '#1d2f4c'; g.fill(); g.strokeStyle = '#6e4a14'; g.lineWidth = 4.6; g.stroke(); g.strokeStyle = '#e2b95c'; g.lineWidth = 3.2; g.stroke();
      for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; g.beginPath(); g.moveTo(195 + Math.cos(a) * 5, -38 + Math.sin(a) * 5); g.lineTo(195 + Math.cos(a) * (k % 2 ? 13 : 19), -38 + Math.sin(a) * (k % 2 ? 13 : 19)); g.strokeStyle = 'rgba(246,220,140,.7)'; g.lineWidth = .7; g.stroke(); }
      g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4.5 : 11; g.lineTo(195 + Math.cos(a) * r, -38 + Math.sin(a) * r); } g.closePath(); inkFill(g, goldV(g, -50, -26), '#6e4a14', .6);
      holly(g, 160, -26, 1.6, -.3); holly(g, 230, -26, 1.6, .3);
      // 两角的小灯台（印刷的，不亮）
      [[-40, -14], [430, -14]].forEach(([x, y]) => { P(g, [[x - 9, y], [x + 9, y], [x + 5, y - 10], [x - 5, y - 10]]); inkFill(g, goldV(g, y - 10, y), '#6e4a14', .6); g.beginPath(); g.ellipse(x, y - 18, 7, 8, 0, 0, 7); inkFill(g, '#f4e2b0', '#6e4a14', .6); g.beginPath(); g.ellipse(x, y - 26, 2.4, 4, 0, 0, 7); g.fillStyle = '#e8a040'; g.fill(); });
      // 下面的台唇：一块画着花环的板
      P(g, [[-74, 806], [464, 806], [464, 905], [-74, 905]]); g.fillStyle = lin(g, 0, 806, 0, 905, [[0, '#6a0f16'], [1, '#3e070b']]); g.fill();
      g.fillStyle = goldV(g, 806, 816); g.fillRect(-74, 806, 538, 9); g.strokeStyle = '#6e4a14'; g.lineWidth = .6; g.strokeRect(-74, 806, 538, 9);
      g.strokeStyle = '#d3a44c'; g.lineWidth = 1.2; g.strokeRect(-40, 828, 470, 60);
      g.beginPath(); for (let x = -30; x <= 420; x += 2) g.lineTo(x, 846 + 16 * Math.abs(Math.sin((x + 30) / 450 * Math.PI * 3))); g.strokeStyle = '#2f5a36'; g.lineWidth = 4.5; g.stroke();
      for (let x = -30; x <= 420; x += 9) holly(g, x, 846 + 16 * Math.abs(Math.sin((x + 30) / 450 * Math.PI * 3)), .7, x * .7);
      [[-30, 846], [120, 846], [270, 846], [420, 846]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y + 2, 5, 0, 7); inkFill(g, '#c8262a', '#6e4a14', .6); });
    },
  });
}

// ---------- 垂幔：一排扇形的布褶 + 金流苏（印刷的）----------
function buildValance() {
  return card({
    x0: -10, y0: 20, x1: 400, y1: 112, px: 3, margin: 1.2, self: .22, draw: g => {
      const sw = 410 / 5;
      g.beginPath(); g.moveTo(-10, 20); g.lineTo(400, 20); g.lineTo(400, 70);
      for (let i = 5; i > 0; i--) { const a = -10 + i * sw, b = a - sw; g.quadraticCurveTo((a + b) / 2, 118, b, 70); }
      g.closePath();
      g.fillStyle = lin(g, 0, 20, 0, 100, [[0, '#5a0a10'], [.6, '#9a1c24'], [1, '#6c0f16']]); g.fill();
      for (let i = 0; i < 5; i++) {
        const a = -10 + i * sw, b = a + sw, m = (a + b) / 2;
        for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(a + 4, 70 - k * 7); g.quadraticCurveTo(m, 104 - k * 9, b - 4, 70 - k * 7); g.strokeStyle = `rgba(0,0,0,${.18 + k * .03})`; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = 'rgba(255,140,140,.12)'; g.lineWidth = .6; g.stroke(); }
        // 流苏
        g.beginPath(); g.moveTo(a, 70); g.quadraticCurveTo(m, 118, b, 70); g.strokeStyle = '#6e4a14'; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = '#e2b95c'; g.lineWidth = 2.4; g.stroke();
        for (let t = .02; t < 1; t += .035) { const x = (1 - t) * (1 - t) * a + 2 * (1 - t) * t * m + t * t * b, y = (1 - t) * (1 - t) * 70 + 2 * (1 - t) * t * 118 + t * t * 70; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6); g.strokeStyle = '#c9963c'; g.lineWidth = .7; g.stroke(); }
        if (i) { g.beginPath(); g.ellipse(a, 76, 3.4, 4.5, 0, 0, 7); inkFill(g, goldV(g, 72, 81), '#6e4a14', .5); P(g, [[a - 3, 80], [a + 3, 80], [a + 4.5, 98], [a - 4.5, 98]]); inkFill(g, '#d3a44c', '#6e4a14', .5); for (let x = a - 4; x <= a + 4; x += 1.3) { g.beginPath(); g.moveTo(x, 84); g.lineTo(x * 1.02 - a * .02, 98); g.strokeStyle = '#8a6420'; g.lineWidth = .35; g.stroke(); } }
      }
      g.fillStyle = goldV(g, 20, 27); g.fillRect(-10, 20, 410, 6);
    },
  });
}

// ---------- 墙：墙纸、护墙板、窗（窗格是镂空的）----------
const WIN = { x0: 95, x1: 295, y0: 150, y1: 400, mx: 195, my: 275 };
function fleur(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.moveTo(0, -9); g.bezierCurveTo(3, -5, 3, -1, 0, 3); g.bezierCurveTo(-3, -1, -3, -5, 0, -9);
  g.moveTo(0, 0); g.bezierCurveTo(5, -6, 10, -2, 7, 3); g.bezierCurveTo(5, 1, 3, 1, 1, 3);
  g.moveTo(0, 0); g.bezierCurveTo(-5, -6, -10, -2, -7, 3); g.bezierCurveTo(-5, 1, -3, 1, -1, 3);
  g.moveTo(-4, 4); g.lineTo(4, 4); g.lineTo(3, 6); g.lineTo(-3, 6); g.closePath();
  g.moveTo(0, 6); g.bezierCurveTo(2, 9, 1, 11, 0, 12); g.bezierCurveTo(-1, 11, -2, 9, 0, 6);
  g.fill(); g.restore();
}
function buildWall() {
  return card({
    x0: -70, y0: 0, x1: 460, y1: 790, px: 2.4, margin: 0, gold: true, warp: .018, draw: g => {
      // 墙纸：深青绿的底，金色的鸢尾纹（错位排）+ 细竖条
      g.fillStyle = '#183634'; g.fillRect(-70, 0, 530, 610);
      for (let x = -70; x < 460; x += 13) { g.fillStyle = 'rgba(10,30,28,.55)'; g.fillRect(x, 0, 4, 610); g.fillStyle = 'rgba(80,120,96,.12)'; g.fillRect(x + 6, 0, 1, 610); }
      // 金色的鸢尾纹：两次套印（暗的一版偏一点），每朵的墨量不一样
      let sd = 3; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let y = 18, r = 0; y < 600; y += 34, r++) for (let x = -64 + (r % 2) * 19; x < 460; x += 38) {
        const ink = .35 + rr() * .3 - (y < 140 ? .1 : 0);
        g.fillStyle = `rgba(110,78,30,${(ink * .7).toFixed(3)})`; fleur(g, x + .9, y + .6, 1.15);
        g.fillStyle = `rgba(196,156,74,${ink.toFixed(3)})`; fleur(g, x + (rr() - .5) * .5, y + (rr() - .5) * .5, 1.15);
      }
      g.fillStyle = 'rgba(190,150,70,.3)';
      for (let y = 35, r = 0; y < 600; y += 34, r++) for (let x = -45 + (r % 2) * 19; x < 460; x += 38) { g.beginPath(); g.arc(x, y, 1.2, 0, 7); g.fill(); }
      // 窗外框的阴影 + 窗框
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(WIN.x0 - 14, WIN.y0 - 12, WIN.x1 - WIN.x0 + 30, WIN.y1 - WIN.y0 + 26);
      g.fillStyle = lin(g, WIN.x0 - 12, 0, WIN.x1 + 12, 0, [[0, '#d9cba6'], [.5, '#efe3c2'], [1, '#c8b88e']]); g.fillRect(WIN.x0 - 12, WIN.y0 - 12, WIN.x1 - WIN.x0 + 24, WIN.y1 - WIN.y0 + 14);
      g.strokeStyle = INK; g.lineWidth = .8; g.strokeRect(WIN.x0 - 12, WIN.y0 - 12, WIN.x1 - WIN.x0 + 24, WIN.y1 - WIN.y0 + 14); g.strokeRect(WIN.x0 - 5, WIN.y0 - 5, WIN.x1 - WIN.x0 + 10, WIN.y1 - WIN.y0 + 5);
      // 窗框的木纹细线
      for (let k = 0; k < 6; k++) { g.strokeStyle = 'rgba(120,96,60,.35)'; g.lineWidth = .35; g.beginPath(); g.moveTo(WIN.x0 - 10, WIN.y0 - 9 + k * 1.5); g.lineTo(WIN.x1 + 10, WIN.y0 - 9 + k * 1.5); g.stroke(); }
      // 窗格：镂空（四块玻璃），中间的十字窗棂留着
      g.save(); g.globalCompositeOperation = 'destination-out';
      [[WIN.x0, WIN.y0, WIN.mx - 3, WIN.my - 3], [WIN.mx + 3, WIN.y0, WIN.x1, WIN.my - 3], [WIN.x0, WIN.my + 3, WIN.mx - 3, WIN.y1], [WIN.mx + 3, WIN.my + 3, WIN.x1, WIN.y1]].forEach(([a, b, c, d]) => g.fillRect(a, b, c - a, d - b));
      g.restore();
      g.strokeStyle = INK; g.lineWidth = .7; g.strokeRect(WIN.mx - 3, WIN.y0, 6, WIN.y1 - WIN.y0); g.strokeRect(WIN.x0, WIN.my - 3, WIN.x1 - WIN.x0, 6);
      // 护墙板
      g.fillStyle = lin(g, 0, 600, 0, 612, [[0, '#7a4e2a'], [.5, '#b07a44'], [1, '#4a2a14']]); g.fillRect(-70, 600, 530, 12); g.strokeStyle = INK; g.lineWidth = .6; g.strokeRect(-70, 600, 530, 12);
      g.fillStyle = '#4a2c18'; g.fillRect(-70, 612, 530, 160);
      for (let x = -60; x < 460; x += 66) {
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 6, 626, 54, 132); g.fillStyle = '#5a361d'; g.fillRect(x + 8, 628, 50, 128);
        g.strokeStyle = 'rgba(220,170,110,.35)'; g.lineWidth = .6; g.beginPath(); g.moveTo(x + 8, 756); g.lineTo(x + 8, 628); g.lineTo(x + 58, 628); g.stroke();
        for (let k = 0; k < 9; k++) { g.strokeStyle = 'rgba(30,16,8,.35)'; g.lineWidth = .3; g.beginPath(); g.moveTo(x + 10 + k * 5.4, 630); g.bezierCurveTo(x + 12 + k * 5.4, 680, x + 8 + k * 5.4, 710, x + 10 + k * 5.4, 754); g.stroke(); }
      }
      g.fillStyle = lin(g, 0, 772, 0, 790, [[0, '#2a170b'], [.3, '#5a361d'], [1, '#1a0e06']]); g.fillRect(-70, 772, 530, 18);
      // 墙纸上部褪色一点，护墙板上沿积了点灰
      g.fillStyle = lin(g, 0, 0, 0, 260, [[0, 'rgba(200,190,160,.13)'], [1, 'rgba(200,190,160,0)']]); g.fillRect(-70, 0, 530, 260);
      g.fillStyle = lin(g, 0, 560, 0, 600, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.28)']]); g.fillRect(-70, 560, 530, 40);
      // 窗下的墙暗一点（窗台的影子是真的，这里只是印刷的旧痕）
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(WIN.x0 - 20, WIN.y1 + 2, WIN.x1 - WIN.x0 + 40, 60);
    },
  });
}

// ---------- 窗外的夜景幕 ----------
// 窗格（竖格在 x=195、横格在 y≈275）把夜景分成四块：村子分在竖格两边，谁也不被窗格挡住；
// 每座房子都立在雪地的线上（同一个 groundY），屋顶压着厚雪、檐口挂着雪，窗里亮着暖光，烟囱冒一缕烟。
function buildSky() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const groundY = x => 349 - 7 * (x - 60) / 270 + 2.4 * Math.sin((x - 60) / 37);
  return card({
    x0: 60, y0: 110, x1: 330, y1: 440, px: 5, margin: 0, gold: false, grainA: .3, mottleA: .35, draw: g => {
      // 夜空：上深下浅，靠近地平线泛一点雪地反上来的青
      g.fillStyle = lin(g, 0, 110, 0, 440, [[0, '#070f22'], [.42, '#13264a'], [.68, '#24406a'], [1, '#3d5c88']]); g.fillRect(60, 110, 270, 330);
      // 印刷的网点：很淡的一层，近看才看得出是纸上印的
      g.fillStyle = 'rgba(160,190,240,.028)';
      for (let y = 112; y < 330; y += 2.2) for (let x = 60 + (y * 7 % 2.2); x < 330; x += 2.2) { const k = (y - 110) / 220; g.beginPath(); g.arc(x, y, .35 + .4 * k, 0, 7); g.fill(); }
      // 星：大多是细点，几颗亮的带十字星芒
      for (let i = 0; i < 110; i++) {
        const x = 60 + rnd() * 270, y = 112 + rnd() * rnd() * 200, big = rnd() < .08, r = big ? .9 : .25 + rnd() * .45;
        g.fillStyle = `rgba(255,246,220,${.45 + rnd() * .5})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        if (big) { g.strokeStyle = 'rgba(255,246,220,.55)'; g.lineWidth = .3; g.beginPath(); g.moveTo(x - 3.2, y); g.lineTo(x + 3.2, y); g.moveTo(x, y - 3.2); g.lineTo(x, y + 3.2); g.stroke(); }
      }
      // 月亮：一圈圈印刷的光晕，月面有浅浅的环形山
      const mx = 252, my = 196;
      for (let k = 6; k > 0; k--) { g.beginPath(); g.arc(mx, my, 14 + k * 5.5, 0, 7); g.fillStyle = `rgba(200,220,255,${.028 * (7 - k)})`; g.fill(); }
      g.beginPath(); g.arc(mx, my, 14, 0, 7); g.fillStyle = (() => { const r = g.createRadialGradient(mx - 4, my - 5, 2, mx, my, 15); r.addColorStop(0, '#fffdf0'); r.addColorStop(.7, '#f1ead0'); r.addColorStop(1, '#d9cfa8'); return r; })(); g.fill();
      g.strokeStyle = 'rgba(140,128,90,.55)'; g.lineWidth = .35; g.stroke();
      [[-5, -3, 3.2, .3], [5, 4, 2.4, .28], [-1, 7, 1.6, .22], [6, -6, 1.3, .2], [-7, 5, 1.1, .18]].forEach(([a, b, r, al]) => {
        g.beginPath(); g.arc(mx + a, my + b, r, 0, 7); g.fillStyle = `rgba(170,158,118,${al})`; g.fill();
        g.beginPath(); g.arc(mx + a + .3, my + b + .3, r, Math.PI * 1.1, Math.PI * 1.9); g.strokeStyle = `rgba(255,255,245,${al + .2})`; g.lineWidth = .3; g.stroke();
      });
      // 远山：两层，山脊上一条被月光照亮的雪边
      const ridge = (pts, fill, edge) => {
        g.beginPath(); g.moveTo(60, 440); pts.forEach(([x, y], i) => i ? g.bezierCurveTo(...x, ...y) : g.lineTo(x, y)); g.lineTo(330, 440); g.closePath(); g.fillStyle = fill; g.fill();
        g.beginPath(); pts.forEach(([x, y], i) => i ? g.bezierCurveTo(...x, ...y) : g.moveTo(x, y)); g.strokeStyle = edge; g.lineWidth = .5; g.stroke();
      };
      ridge([[60, 318], [[90, 300, 120, 296], [150, 308, 150, 308]], [[178, 318, 208, 290], [240, 298, 240, 298]], [[270, 304, 300, 286], [330, 300, 330, 300]]], lin(g, 0, 286, 0, 340, [[0, '#33507a'], [1, '#2a4268']]), 'rgba(200,220,245,.16)');
      // 远处那棵大树：第一次露面，只是远山之间一点暖光和一颗小星（一关比一关近，最后真的走到它跟前）
      { const tx = 146, ty = 329, th = 28; let s2 = 11; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;   // 自己的随机数：不打乱后面村子、树的摆位
        const hz = g.createRadialGradient(tx, ty - 8, 0, tx, ty - 8, 22); hz.addColorStop(0, 'rgba(255,196,110,.30)'); hz.addColorStop(1, 'rgba(255,196,110,0)');
        g.fillStyle = hz; g.fillRect(tx - 24, ty - 32, 48, 44);
        g.fillStyle = 'rgba(214,160,86,.55)';
        for (let k = 0; k < 4; k++) { const y0 = ty - th * k / 4, y1 = ty - th * (k + 1.3) / 4, hw = 5.2 * (1 - k / 4.4); P(g, [[tx, Math.max(y1, ty - th)], [tx + hw, y0], [tx - hw, y0]]); g.fill(); }
        for (let i = 0; i < 16; i++) { const v = r2(), y = ty - v * th * .92, hw = 5 * (1 - v) * (r2() * 2 - 1); g.fillStyle = `rgba(255,226,160,${.5 + r2() * .5})`; g.beginPath(); g.arc(tx + hw, y, .45, 0, 7); g.fill(); }
        const sy = ty - th - 1.5; g.fillStyle = '#fff1cc'; g.beginPath(); g.arc(tx, sy, 1.1, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,236,190,.7)'; g.lineWidth = .3; g.beginPath(); g.moveTo(tx - 4, sy); g.lineTo(tx + 4, sy); g.moveTo(tx, sy - 4); g.lineTo(tx, sy + 4); g.stroke(); }
      ridge([[60, 334], [[110, 318, 150, 330], [195, 322, 195, 322]], [[240, 314, 280, 330], [330, 318, 330, 318]]], lin(g, 0, 314, 0, 350, [[0, '#4a6890'], [1, '#3a5680']]), 'rgba(220,232,250,.2)');
      // 山脚一排很远的小树（剪影）
      g.fillStyle = '#28406a';
      for (let x = 62; x < 330; x += 3.4 + rnd() * 3) { const y = groundY(x) - 2, h = 5 + rnd() * 6; P(g, [[x, y - h], [x + h * .32, y], [x - h * .32, y]]); g.fill(); }
      // 雪原
      g.beginPath(); g.moveTo(60, groundY(60)); for (let x = 60; x <= 330; x += 3) g.lineTo(x, groundY(x)); g.lineTo(330, 440); g.lineTo(60, 440); g.closePath();
      g.fillStyle = lin(g, 0, 338, 0, 440, [[0, '#e4ecf6'], [.35, '#c4d4e8'], [1, '#8ea6c6']]); g.fill();
      // 雪地上淡淡的起伏阴影和一条小路
      for (let k = 0; k < 6; k++) { const x = 70 + k * 46 + rnd() * 20, y = groundY(x) + 14 + rnd() * 50; g.beginPath(); g.ellipse(x, y, 26 + rnd() * 20, 3 + rnd() * 2, 0, 0, 7); g.fillStyle = 'rgba(120,150,190,.18)'; g.fill(); }
      g.beginPath(); g.moveTo(150, groundY(150) + 2); g.bezierCurveTo(160, 380, 120, 400, 140, 440); g.lineTo(158, 440); g.bezierCurveTo(140, 400, 172, 380, 158, groundY(158) + 2); g.closePath(); g.fillStyle = 'rgba(150,175,205,.35)'; g.fill();

      // 冷杉：三层枝，每层托着雪
      const fir = (x, s) => {
        const y = groundY(x) + 1;
        g.fillStyle = '#3a2a22'; g.fillRect(x - .8 * s, y - 3 * s, 1.6 * s, 3 * s);
        [[0, 9, 7.5], [-6, 7.5, 6], [-11.5, 6, 4.4]].forEach(([dy, w, h], i) => {
          const by = y - 3 * s + dy * s, ty = by - (h + 4) * s;
          g.beginPath(); g.moveTo(x, ty); g.quadraticCurveTo(x + w * .45 * s, by - h * .4 * s, x + w * s, by); g.quadraticCurveTo(x, by + 1.6 * s, x - w * s, by); g.quadraticCurveTo(x - w * .45 * s, by - h * .4 * s, x, ty); g.closePath();
          g.fillStyle = i % 2 ? '#1c3a38' : '#22443f'; g.fill();
          g.beginPath(); g.moveTo(x - w * .78 * s, by - .3 * s); g.quadraticCurveTo(x - w * .3 * s, by - 2.2 * s, x, by - 2.6 * s); g.quadraticCurveTo(x + w * .4 * s, by - 2.2 * s, x + w * .8 * s, by - .4 * s); g.quadraticCurveTo(x, by + .4 * s, x - w * .78 * s, by - .3 * s);
          g.fillStyle = 'rgba(236,243,250,.92)'; g.fill();
        });
        g.beginPath(); g.arc(x, y - (3 + 11.5 + 4.4 + 4) * s + .6 * s, .9 * s, 0, 7); g.fillStyle = 'rgba(240,246,252,.95)'; g.fill();
        g.beginPath(); g.ellipse(x, y + .5, 9.5 * s, 1.6 * s, 0, 0, 7); g.fillStyle = 'rgba(110,140,180,.3)'; g.fill();   // 脚下的影子
      };
      // 房子：墙、厚雪屋顶（檐口挂着雪）、烟囱和一缕烟、亮着的窗（有窗格）、门
      const house = (x, w, h, { roof = 8, door = true, smoke = true, wall = '#4c4560' } = {}) => {
        const y = groundY(x) + 1.2, L = x - w / 2, R = x + w / 2, top = y - h;
        g.fillStyle = wall; g.fillRect(L, top, w, h);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(R - w * .28, top, w * .28, h);           // 背月的一面
        // 屋顶：深色瓦，上面一层厚雪，檐口一排小冰挂
        P(g, [[L - 2, top + .5], [x, top - roof], [R + 2, top + .5]]); g.fillStyle = '#3c2a2a'; g.fill();
        g.beginPath(); g.moveTo(L - 2.6, top + .8); g.lineTo(x, top - roof - .9); g.lineTo(R + 2.6, top + .8);
        for (let k = 0; k <= 6; k++) { const xx = R + 3 - (w + 6) * k / 6; g.quadraticCurveTo(xx + (w + 6) / 12, top + .6 + (k % 2 ? 1.5 : .8), xx, top + .8); }
        g.closePath(); g.fillStyle = lin(g, L, top - roof, R, top, [[0, '#ffffff'], [1, '#d4e0ee']]); g.fill();
        // 屋顶下沿露出一条瓦的厚度；檐口几根细冰挂
        g.strokeStyle = '#2e2224'; g.lineWidth = .6; g.beginPath(); g.moveTo(L - 2, top + 1.3); g.lineTo(R + 2, top + 1.3); g.stroke();
        g.strokeStyle = 'rgba(225,238,250,.8)'; g.lineWidth = .3;
        for (let xx = L + 1.5; xx < R - 1; xx += 3.1) { g.beginPath(); g.moveTo(xx, top + 1.6); g.lineTo(xx, top + 2.3 + (xx * 13 % 1.2)); g.stroke(); }
        // 烟囱 + 烟
        const cx = x + w * .22;
        g.fillStyle = '#4a3a3e'; g.fillRect(cx - 1.4, top - roof * .9, 2.8, roof * .7);
        g.fillStyle = '#eef3f8'; g.fillRect(cx - 1.8, top - roof * .95, 3.6, 1.1);
        if (smoke) { // 一缕烟：越往上越淡、越散，被风带向右边
          for (let k = 0; k < 9; k++) { const u = k / 8, sx = cx + Math.sin(u * 3.2) * 1.6 + u * 5, sy = top - roof - 1 - u * 15; g.beginPath(); g.arc(sx, sy, .7 + u * 1.8, 0, 7); g.fillStyle = `rgba(205,215,235,${.16 * (1 - u)})`; g.fill(); } }
        // 窗：暖光，十字窗格，下沿积一点雪
        const win = (wx, wy, ww, wh) => {
          g.fillStyle = 'rgba(255,190,100,.22)'; g.beginPath(); g.ellipse(wx + ww / 2, wy + wh / 2, ww * 1.6, wh * 1.5, 0, 0, 7); g.fill();
          g.fillStyle = lin(g, 0, wy, 0, wy + wh, [[0, '#ffd88a'], [1, '#f0a548']]); g.fillRect(wx, wy, ww, wh);
          g.strokeStyle = '#3a2a22'; g.lineWidth = .45; g.strokeRect(wx, wy, ww, wh); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
          g.fillStyle = '#eef3f8'; g.fillRect(wx - .5, wy + wh, ww + 1, .9);
        };
        if (door) { win(L + w * .16, top + h * .28, w * .22, h * .3); g.fillStyle = '#2a1e1e'; g.fillRect(x + w * .1, y - h * .5, w * .2, h * .5); g.fillStyle = '#e8b060'; g.fillRect(x + w * .26, y - h * .26, .6, .6); }
        else win(x - w * .14, top + h * .3, w * .28, h * .34);
        // 墙根的雪堆
        g.beginPath(); g.ellipse(x, y - .4, w * .62, 2.2, 0, Math.PI, 0); g.fillStyle = '#e6eef7'; g.fill();
      };
      // 小教堂：钟楼和尖顶长在教堂身上
      const chapel = x => {
        const y = groundY(x) + 1.2, w = 16, h = 11, top = y - h;
        const tx = x - w / 2 - 2, tw = 6.4, tt = top - 10;
        g.fillStyle = '#4e4a64'; g.fillRect(tx, tt, tw, y - tt);   // 钟楼在教堂左端，先画，教堂的屋顶搭在它身上
        house(x + 2, w, h, { roof: 8, door: false, smoke: false, wall: '#4a4660' });
        g.fillStyle = '#4e4a64'; g.fillRect(tx, tt, tw, top - tt + 1.4);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(tx + tw * .65, tt, tw * .35, top - tt + 1.4);
        g.fillStyle = '#2a1e1e'; g.beginPath(); g.arc(tx + tw / 2, y - 4.2, 1.6, Math.PI, 0); g.lineTo(tx + tw / 2 + 1.6, y); g.lineTo(tx + tw / 2 - 1.6, y); g.closePath(); g.fill();   // 钟楼下的门
        P(g, [[tx - .6, tt + .4], [tx + tw / 2, tt - 11], [tx + tw + .6, tt + .4]]); g.fillStyle = '#3c2a2a'; g.fill();
        P(g, [[tx - .9, tt + .6], [tx + tw / 2, tt - 11.6], [tx + tw / 2 + 1.2, tt - 7], [tx + .6, tt + .9]]); g.fillStyle = '#f2f6fb'; g.fill();
        g.strokeStyle = '#c9a04a'; g.lineWidth = .5; g.beginPath(); g.moveTo(tx + tw / 2, tt - 11.4); g.lineTo(tx + tw / 2, tt - 15); g.moveTo(tx + tw / 2 - 1.3, tt - 13.6); g.lineTo(tx + tw / 2 + 1.3, tt - 13.6); g.stroke();
        g.fillStyle = '#ffd88a'; g.beginPath(); g.arc(tx + tw / 2, tt + 4, 1.3, Math.PI, 0); g.lineTo(tx + tw / 2 + 1.3, tt + 6.4); g.lineTo(tx + tw / 2 - 1.3, tt + 6.4); g.closePath(); g.fill();
      };
      // 竖格左边：树林边上的两户；右边：小教堂和一户，最右是树
      fir(112, 1); fir(127, .75);
      house(150, 15, 10, { roof: 7.5 }); house(172, 12, 8, { roof: 6.5, door: false, wall: '#40384a' });
      fir(187, .6);
      house(211, 13, 9, { roof: 7, door: false, wall: '#3c3650' });
      chapel(236);
      fir(259, .85); fir(273, 1.05); fir(288, .75);
      // 窗角的霜（画在夜景上，透过窗格看见）
      g.fillStyle = 'rgba(230,240,255,.5)';
      [[WIN.x0, WIN.y1], [WIN.x1, WIN.y1], [WIN.x0, WIN.y0], [WIN.x1, WIN.y0]].forEach(([cx, cy]) => {
        for (let k = 0; k < 50; k++) { const a = rnd() * Math.PI * 2, r = rnd() ** 2 * 30; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, .4 + rnd() * .9, 0, 7); g.fill(); }
      });
    },
  });
}

// ---------- 画框（里面是一幅雪里的鹿）----------
function buildFrame() {
  return card({
    x0: 26, y0: 462, x1: 100, y1: 532, px: 5, draw: g => {
      P(g, [[28, 464], [98, 464], [98, 530], [28, 530]]); inkFill(g, goldH(g, 28, 98), '#5c3c10', .7);
      for (let k = 0; k < 4; k++) { g.strokeStyle = k % 2 ? 'rgba(255,236,170,.7)' : 'rgba(110,74,20,.6)'; g.lineWidth = .5; g.strokeRect(29.5 + k * 1.4, 465.5 + k * 1.4, 67 - k * 2.8, 63 - k * 2.8); }
      [[28, 464], [98, 464], [28, 530], [98, 530]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.2, 0, 7); inkFill(g, goldV(g, y - 3, y + 3), '#5c3c10', .5); });
      // 画心：冬夜、雪坡、一只抬头的鹿
      g.fillStyle = lin(g, 0, 472, 0, 522, [[0, '#1c2c4a'], [1, '#5a7294']]); g.fillRect(36, 472, 54, 50);
      g.beginPath(); g.moveTo(36, 508); g.bezierCurveTo(52, 500, 70, 512, 90, 504); g.lineTo(90, 522); g.lineTo(36, 522); g.closePath(); g.fillStyle = '#dfe7f0'; g.fill();
      g.beginPath(); g.arc(78, 482, 4, 0, 7); g.fillStyle = '#f6efd0'; g.fill();
      g.save(); g.translate(55, 509); g.scale(.55, .55); g.fillStyle = '#5a3a22';
      g.beginPath(); g.moveTo(-10, -12); g.bezierCurveTo(-10, -17, 6, -17, 8, -14); g.lineTo(12, -22); g.lineTo(16, -22); g.lineTo(13, -12); g.bezierCurveTo(8, -6, -6, -6, -10, -10); g.fill();
      g.fillRect(-9, -9, 1.6, 9); g.fillRect(-5, -9, 1.6, 9); g.fillRect(4, -9, 1.6, 9); g.fillRect(7.5, -9, 1.6, 9);
      g.strokeStyle = '#5a3a22'; g.lineWidth = 1; g.beginPath(); g.moveTo(13, -22); g.lineTo(10, -29); g.moveTo(11.5, -26); g.lineTo(8, -27); g.moveTo(15, -22); g.lineTo(18, -29); g.moveTo(16.5, -26); g.lineTo(20, -27); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = .5; g.strokeRect(36, 472, 54, 50);
      // 挂绳
      g.beginPath(); g.moveTo(40, 464); g.lineTo(63, 452); g.lineTo(86, 464); g.strokeStyle = '#8a6420'; g.lineWidth = .6; g.stroke();
    },
  });
}
// ---------- 壁灯托 ----------
function buildSconce() {
  return card({
    x0: 322, y0: 262, x1: 356, y1: 330, px: 6, draw: g => {
      g.beginPath(); g.ellipse(339, 312, 7, 14, 0, 0, 7); inkFill(g, goldH(g, 332, 346), '#5c3c10', .6);
      g.beginPath(); g.moveTo(339, 316); g.bezierCurveTo(330, 312, 328, 300, 338, 300); g.strokeStyle = '#5c3c10'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = '#e2b95c'; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); g.ellipse(338, 299, 12, 2.6, 0, 0, 7); inkFill(g, goldV(g, 297, 302), '#5c3c10', .6);
      P(g, [[333.5, 297], [342.5, 297], [342, 272], [334, 272]]); inkFill(g, lin(g, 333, 0, 343, 0, [[0, '#e9dfc4'], [.4, '#fffaf0'], [1, '#c9bc9a']]), INK, .5);
      g.beginPath(); g.moveTo(334, 274); g.quadraticCurveTo(336, 280, 335, 284); g.strokeStyle = 'rgba(200,190,160,.9)'; g.lineWidth = .8; g.stroke();
      g.beginPath(); g.moveTo(338, 272); g.lineTo(338.4, 267.5); g.strokeStyle = INK; g.lineWidth = .6; g.stroke();
    },
  });
}
// ---------- 窗台下挂着的一只圣诞袜，袜口里插着一根拐杖糖——不点破的小彩蛋 ----------
function buildStocking() {
  return card({
    x0: 236, y0: 400, x1: 290, y1: 500, px: 5, draw: g => {
      // 小铜钩 + 两根挂绳
      g.beginPath(); g.arc(268, 404, 2.2, Math.PI, 0); g.strokeStyle = '#5c3c10'; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = '#e2b95c'; g.lineWidth = .9; g.stroke();
      g.beginPath(); g.moveTo(266.2, 404); g.lineTo(260, 424); g.moveTo(270, 404); g.lineTo(278, 424); g.strokeStyle = '#8a6420'; g.lineWidth = .5; g.stroke();
      // 拐杖糖：先画，袜口压在它上面；弯钩朝左露在袜口外，红白斜纹
      const cane = () => { g.beginPath(); g.moveTo(266, 446); g.lineTo(266, 419); g.arc(260.5, 419, 5.5, 0, Math.PI, true); g.lineTo(255, 423); };
      cane(); g.strokeStyle = INK; g.lineWidth = 4.6; g.stroke(); g.strokeStyle = '#f6efe0'; g.lineWidth = 3.5; g.stroke();
      const band = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#c8262a'; g.fillRect(-1.75, -.7, 3.5, 1.4); g.restore(); };
      for (let y = 444; y > 419; y -= 4.2) band(266, y, -.5);
      for (let a = .25; a < Math.PI; a += .55) band(260.5 + Math.cos(a) * 5.5, 419 - Math.sin(a) * 5.5, -a + Math.PI / 2 - .5);
      band(255, 421.8, -.5);
      g.beginPath(); g.arc(260.5, 419, 5.5, -.2, -Math.PI + .3, true); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = .6; g.stroke();
      // 圣诞袜：袜身红、脚跟脚尖墨绿，金线缝边，白绒袜口
      g.save(); g.translate(0, 12);
      const sock = () => { g.beginPath(); g.moveTo(258, 420); g.lineTo(280, 420); g.lineTo(281, 452); g.bezierCurveTo(282, 466, 274, 474, 262, 475); g.bezierCurveTo(248, 476, 240, 471, 241, 464); g.bezierCurveTo(242, 457, 251, 456, 259, 454); g.closePath(); };
      sock(); inkFill(g, lin(g, 240, 0, 282, 0, [[0, '#7c1418'], [.45, '#c8323a'], [1, '#86161c']]), INK, .7);
      hatch(g, sock, [240, 420, 282, 476], { gap: 1.3, angle: -.7, lw: .25, color: 'rgba(60,8,10,.45)' });
      g.save(); sock(); g.clip();
      g.beginPath(); g.moveTo(281, 448); g.bezierCurveTo(286, 470, 268, 478, 266, 470); g.bezierCurveTo(272, 466, 276, 458, 281, 448); g.fillStyle = '#2f5a36'; g.fill();
      g.beginPath(); g.ellipse(244, 467, 7, 9, .3, 0, 7); g.fillStyle = '#2f5a36'; g.fill();
      g.restore();
      g.setLineDash([1.1, 1]); g.beginPath(); g.moveTo(259.5, 423); g.lineTo(260.5, 455); g.bezierCurveTo(252, 457, 244, 459, 243.5, 464); g.strokeStyle = '#e2b95c'; g.lineWidth = .45; g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(256, 410); g.lineTo(282, 410); g.lineTo(282.5, 421); g.lineTo(255.5, 421); g.closePath(); inkFill(g, lin(g, 0, 410, 0, 421, [[0, '#fbf5e6'], [1, '#d9cfb6']]), INK, .6);
      for (let k = 0; k < 22; k++) { const x = 256.5 + k * 1.2, y = 410.5 + (k % 3) * 3.4; g.beginPath(); g.arc(x, y, .7, 0, 7); g.fillStyle = 'rgba(160,150,128,.45)'; g.fill(); }
      holly(g, 276, 414, .38, .2);
      g.restore();
    },
  });
}
// ---------- 凳子 ----------
function buildStool() {
  const { x, w, top } = STOOL;
  return card({
    x0: x - 8, y0: top - 10, x1: x + w + 8, y1: FLOOR + 1, px: 5, draw: g => {
      // 后面的两条腿（暗）
      [x + 10, x + w - 10].forEach(lx => { P(g, [[lx - 2, top + 6], [lx + 2, top + 6], [lx + 1.6, FLOOR - 6], [lx - 1.6, FLOOR - 6]]); inkFill(g, '#3a2210', INK, .4); });
      // 横档
      P(g, [[x + 4, 746], [x + w - 4, 746], [x + w - 4, 750], [x + 4, 750]]); inkFill(g, lin(g, 0, 746, 0, 750, [[0, '#a8743e'], [1, '#5a3618']]), INK, .5);
      // 前面的两条车削腿
      [x + 3, x + w - 3].forEach(lx => {
        g.beginPath(); g.moveTo(lx - 3, top + 8);
        [[3.4, 714], [2.2, 722], [3.6, 728], [2, 736], [2.4, 760], [1.6, 772], [2.6, 778]].forEach(([r, yy]) => g.lineTo(lx - r, yy));
        g.lineTo(lx + 2.6, 778); [[1.6, 772], [2.4, 760], [2, 736], [3.6, 728], [2.2, 722], [3.4, 714]].forEach(([r, yy]) => g.lineTo(lx + r, yy)); g.lineTo(lx + 3, top + 8); g.closePath();
        inkFill(g, lin(g, lx - 4, 0, lx + 4, 0, [[0, '#5a3618'], [.4, '#c08a50'], [1, '#4a2a12']]), INK, .5);
      });
      // 凳面 + 红色的软垫（钉着扣子）
      P(g, [[x - 4, top + 2], [x + w + 4, top + 2], [x + w + 3, top + 9], [x - 3, top + 9]]); inkFill(g, lin(g, 0, top + 2, 0, top + 9, [[0, '#b07a44'], [1, '#5a3618']]), INK, .6);
      g.beginPath(); g.moveTo(x - 2, top + 3); g.bezierCurveTo(x, top - 9, x + w, top - 9, x + w + 2, top + 3); g.closePath();
      inkFill(g, lin(g, 0, top - 8, 0, top + 3, [[0, '#c83a3a'], [1, '#6c1018']]), INK, .6);
      hatch(g, () => { g.beginPath(); g.moveTo(x - 2, top + 3); g.bezierCurveTo(x, top - 9, x + w, top - 9, x + w + 2, top + 3); g.closePath(); }, [x - 2, top - 9, x + w + 2, top + 3], { gap: 1.2, angle: -.6, lw: .25 });
      [x + 12, x + 26, x + 40].forEach(bx => { g.beginPath(); g.arc(bx, top - 3, 1, 0, 7); g.fillStyle = '#e2b95c'; g.fill(); });
      for (let fx = x; fx <= x + w; fx += 2.2) { g.beginPath(); g.moveTo(fx, top + 3); g.lineTo(fx, top + 6); g.strokeStyle = '#d3a44c'; g.lineWidth = .5; g.stroke(); }
    },
  });
}

// ---------- 猫：橘色虎斑，三个姿势（睡、坐、跑）----------
// 原点在脚底中点，朝右
const CAT = { body: '#d9782d', dark: '#8f4316', light: '#f6e2bd', eye: '#a8c84a' };
function catStripes(g, clipFn, bb, list) { g.save(); clipFn(); g.clip(); list.forEach(([x0, y0, cx, cy, x1, y1, w]) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.strokeStyle = CAT.dark; g.lineWidth = w; g.stroke(); }); hatch(g, clipFn, bb, { gap: 1.3, angle: .9, lw: .25, color: 'rgba(60,20,4,.35)' }); g.restore(); }
function ear(g, x, y, a, s = 1) { g.save(); g.translate(x, y); g.rotate(a); P(g, [[-3.4 * s, 0], [0, -7 * s], [3.4 * s, 0]]); inkFill(g, CAT.body, INK, .6); P(g, [[-1.8 * s, -.4], [0, -4.6 * s], [1.8 * s, -.4]]); g.fillStyle = '#e8a08a'; g.fill(); g.restore(); }
function catSleep(g) {
  const body = () => { g.beginPath(); g.moveTo(-24, -2); g.bezierCurveTo(-27, -16, -12, -24, 2, -22); g.bezierCurveTo(14, -21, 21, -14, 21, -6); g.lineTo(20, 0); g.lineTo(-22, 0); g.closePath(); };
  body(); inkFill(g, lin(g, 0, -24, 0, 0, [[0, '#e88a3a'], [1, '#b5581e']]));
  catStripes(g, body, [-27, -24, 21, 0], [[-16, -21, -14, -12, -18, -2, 2.2], [-8, -23, -5, -12, -9, -1, 2.2], [0, -22, 3, -12, 0, -1, 2.2], [8, -21, 10, -13, 8, -3, 2]]);
  body(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke();
  // 尾巴绕到前面
  g.beginPath(); g.moveTo(-22, -3); g.bezierCurveTo(-26, 4, 4, 4, 16, 0); g.bezierCurveTo(18, -1, 19, -3, 17, -3.5); g.bezierCurveTo(4, -1, -16, 0, -20, -6); g.closePath(); inkFill(g, '#d07028', INK, .6);
  [[-12, 0.8], [-4, 1.2], [4, 1], [11, .2]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y - 2.6); g.lineTo(x + .8, y + 1.6); g.strokeStyle = CAT.dark; g.lineWidth = 1.4; g.stroke(); });
  // 头埋在身前
  g.beginPath(); g.ellipse(15, -9, 9, 7.5, .15, 0, 7); inkFill(g, lin(g, 0, -17, 0, -2, [[0, '#ec9244'], [1, '#c0632a']]));
  ear(g, 11, -15, -.5); ear(g, 18.5, -15.5, .35);
  g.beginPath(); g.moveTo(10, -13); g.lineTo(12, -11); g.moveTo(15, -15); g.lineTo(15, -12.5); g.moveTo(19, -14); g.lineTo(18, -11.5); g.strokeStyle = CAT.dark; g.lineWidth = .9; g.stroke();
  g.beginPath(); g.ellipse(18, -5.5, 4.2, 3, 0, 0, 7); g.fillStyle = CAT.light; g.fill();
  [[12, -8.5], [18.6, -8.8]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 1.8, .15 * Math.PI, .85 * Math.PI); g.strokeStyle = INK; g.lineWidth = .6; g.stroke(); });
  g.beginPath(); g.moveTo(16.5, -6.2); g.lineTo(17.6, -5.4); g.lineTo(18.6, -6.2); g.strokeStyle = '#7a2a2a'; g.lineWidth = .5; g.stroke();
}
function catSit(g) {
  const body = () => { g.beginPath(); g.moveTo(-13, 0); g.bezierCurveTo(-17, -10, -10, -20, 0, -24); g.bezierCurveTo(6, -27, 9, -27, 10, -26); g.bezierCurveTo(12, -18, 12, -8, 11, 0); g.closePath(); };
  // 尾巴（地上绕到前面）
  g.beginPath(); g.moveTo(-10, -1.5); g.bezierCurveTo(-22, -1, -22, 3, -8, 2.6); g.bezierCurveTo(0, 2.4, 6, 2, 10, 1); g.lineTo(10, -.6); g.bezierCurveTo(2, .2, -4, .6, -9, .2); g.bezierCurveTo(-16, .4, -16, -2, -10, -3.5); g.closePath(); inkFill(g, '#d07028', INK, .6);
  body(); inkFill(g, lin(g, -16, 0, 12, 0, [[0, '#b5581e'], [.6, '#e88a3a'], [1, '#d9782d']]));
  catStripes(g, body, [-17, -27, 12, 0], [[-14, -10, -9, -11, -6, -18, 2], [-14, -4, -8, -5, -4, -12, 2], [-8, -19, -2, -18, 2, -24, 1.8], [-10, 0, -5, -2, -1, -6, 1.8]]);
  body(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke();
  // 胸口的白毛 + 前腿
  g.beginPath(); g.moveTo(4, -24); g.bezierCurveTo(12, -20, 11, -10, 9, -4); g.bezierCurveTo(6, -10, 4, -16, 4, -24); g.fillStyle = CAT.light; g.fill();
  [[4.5, 0], [9, 0]].forEach(([x]) => { P(g, [[x - 1.8, -14], [x + 1.8, -14], [x + 2, -1], [x + 3, 0], [x - 2.2, 0], [x - 1.8, -1]]); inkFill(g, '#e88a3a', INK, .5); g.fillStyle = CAT.light; g.fillRect(x - 2, -1.6, 4.6, 1.6); });
  // 头
  g.save(); g.translate(8, -31);
  g.beginPath(); g.ellipse(0, 0, 8.6, 7.6, 0, 0, 7); inkFill(g, lin(g, 0, -8, 0, 8, [[0, '#ee9446'], [1, '#c8682c']]));
  ear(g, -4.6, -5.6, -.35); ear(g, 4.4, -6, .3);
  g.beginPath(); g.moveTo(-2, -7.2); g.lineTo(-1.5, -4.4); g.moveTo(.8, -7.6); g.lineTo(.6, -4.6); g.moveTo(3.4, -7); g.lineTo(2.6, -4.4); g.strokeStyle = CAT.dark; g.lineWidth = .8; g.stroke();
  g.beginPath(); g.ellipse(1.6, 3.2, 4.6, 3.2, 0, 0, 7); g.fillStyle = CAT.light; g.fill();
  [[-2.4, -.6], [4.4, -.8]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 1.9, 1.5, 0, 0, 7); inkFill(g, CAT.eye, INK, .45); g.beginPath(); g.ellipse(x, y, .45, 1.3, 0, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(x - .5, y - .5, .35, 0, 7); g.fillStyle = '#fff'; g.fill(); });
  P(g, [[.6, 1.6], [2.6, 1.6], [1.6, 2.8]]); g.fillStyle = '#c86a6a'; g.fill();
  g.strokeStyle = 'rgba(255,250,235,.85)'; g.lineWidth = .3; [[-3, 3.2, -10, 2.2], [-3, 3.8, -10, 4.4], [6, 3.2, 13, 2.2], [6, 3.8, 13, 4.4]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
  g.restore();
}
function catRun(g) {
  const body = () => { g.beginPath(); g.moveTo(-20, -12); g.bezierCurveTo(-21, -19, -8, -21, 4, -20); g.bezierCurveTo(12, -20, 17, -18, 18, -13); g.bezierCurveTo(16, -8, 6, -7, -4, -7.5); g.bezierCurveTo(-14, -7.5, -19, -8, -20, -12); g.closePath(); };
  // 尾巴往后上扬
  g.beginPath(); g.moveTo(-19, -14); g.bezierCurveTo(-26, -15, -32, -20, -36, -27); g.lineTo(-34, -28.5); g.bezierCurveTo(-30, -23, -25, -18.5, -18.5, -17); g.closePath(); inkFill(g, '#d07028', INK, .6);
  // 腿：前腿往前伸，后腿往后蹬
  const leg = (pts, c) => { P(g, pts); inkFill(g, c, INK, .5); };
  leg([[-17, -11], [-13, -10], [-24, -2], [-28, -1.4], [-28, -3]], '#b5581e');
  leg([[-13, -10], [-9, -9], [-17, -1], [-21, 0], [-21, -1.6]], '#d9782d');
  leg([[10, -11], [14, -12], [22, -4], [25, -3.4], [24, -2]], '#b5581e');
  leg([[12, -10], [16, -11], [27, -1.6], [30, -1], [29, .2]], '#d9782d');
  body(); inkFill(g, lin(g, 0, -21, 0, -7, [[0, '#ec9244'], [1, '#b5581e']]));
  catStripes(g, body, [-21, -21, 18, -7], [[-14, -20, -12, -14, -15, -8, 2], [-6, -21, -4, -14, -7, -8, 2], [2, -20, 4, -14, 1, -8, 2]]);
  body(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke();
  g.beginPath(); g.moveTo(6, -8.5); g.bezierCurveTo(12, -8, 16, -10, 17, -13); g.lineTo(13, -12); g.closePath(); g.fillStyle = CAT.light; g.fill();
  g.save(); g.translate(21, -18);
  g.beginPath(); g.ellipse(0, 0, 7.6, 6.6, .1, 0, 7); inkFill(g, lin(g, 0, -7, 0, 7, [[0, '#ee9446'], [1, '#c8682c']]));
  ear(g, -4, -4.6, -.9, .95); ear(g, 2.6, -5.6, -.5, .95);
  g.beginPath(); g.ellipse(3.6, 2.6, 4, 2.8, 0, 0, 7); g.fillStyle = CAT.light; g.fill();
  g.beginPath(); g.ellipse(3, -1, 1.8, 1.4, 0, 0, 7); inkFill(g, CAT.eye, INK, .45); g.beginPath(); g.ellipse(3.2, -1, .45, 1.2, 0, 0, 7); g.fillStyle = INK; g.fill();
  P(g, [[6.4, 1], [7.8, 1.6], [6.6, 2.4]]); g.fillStyle = '#c86a6a'; g.fill();
  g.restore();
}
// 伏低跟光斑：身子贴地、肩胛骨耸起、头压低往前看；两张剪影交替迈腿
function catStalk(g, step) {
  const leg = (hx, hy, kx, ky, fx, c) => {
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, -.9);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 4.4; g.stroke(); g.strokeStyle = c; g.lineWidth = 3.4; g.stroke();
    g.beginPath(); g.ellipse(fx + 1, -.9, 2.2, 1.1, 0, 0, 7); inkFill(g, CAT.light, INK, .4);
  };
  const A = step ? 1 : -1;
  // 远侧的两条腿（颜色暗一点）
  leg(10, -9, 11 - 3 * A, -4, 12 - 6 * A, '#a24e1a');
  leg(-11, -9, -16 + 2 * A, -5, -12 + 5 * A, '#a24e1a');
  // 尾巴：低低地拖在后面，尾尖翘一下
  g.beginPath(); g.moveTo(-16, -11); g.bezierCurveTo(-24, -10, -30, -8, -34, -9.5); g.bezierCurveTo(-36, -10.5, -36.5, -13, -35, -14);
  g.lineTo(-33.4, -13); g.bezierCurveTo(-34, -11.5, -33, -11, -31, -10.8); g.bezierCurveTo(-26, -11.6, -21, -13.4, -16, -14); g.closePath(); inkFill(g, '#d07028', INK, .6);
  const body = () => { g.beginPath(); g.moveTo(-19, -10); g.bezierCurveTo(-20, -15.5, -12, -16.5, -3, -15); g.bezierCurveTo(3, -14.5, 6, -18, 10, -17.5); g.bezierCurveTo(15, -17, 17, -13, 16, -9.5); g.bezierCurveTo(10, -6.5, 0, -6.8, -8, -7); g.bezierCurveTo(-15, -7, -18.5, -7.5, -19, -10); g.closePath(); };
  body(); inkFill(g, lin(g, 0, -18, 0, -6, [[0, '#ec9244'], [1, '#b5581e']]));
  catStripes(g, body, [-20, -18, 17, -6], [[-14, -16, -12, -11, -15, -7, 2], [-6, -16, -4, -11, -7, -7, 2], [2, -16, 4, -11, 1, -7, 2], [9, -18, 10, -13, 8, -8, 1.8]]);
  body(); g.strokeStyle = INK; g.lineWidth = .7; g.stroke();
  // 近侧的两条腿
  leg(11, -9, 12 + 3 * A, -4.5, 13 + 6 * A, '#d9782d');
  leg(-12, -9, -17 - 2 * A, -5, -13 - 5 * A, '#d9782d');
  // 头：压低、往前，耳朵向后贴
  g.save(); g.translate(21, -12);
  g.beginPath(); g.ellipse(0, 0, 7.4, 6.2, .05, 0, 7); inkFill(g, lin(g, 0, -6, 0, 6, [[0, '#ee9446'], [1, '#c8682c']]));
  ear(g, -4.4, -3.6, -1.15, .9); ear(g, 1.2, -5, -.8, .9);
  g.beginPath(); g.ellipse(3.6, 2.4, 3.8, 2.6, 0, 0, 7); g.fillStyle = CAT.light; g.fill();
  g.beginPath(); g.ellipse(3, -1, 1.9, 1.3, 0, 0, 7); inkFill(g, CAT.eye, INK, .45); g.beginPath(); g.ellipse(3.2, -1, .9, 1.2, 0, 0, 7); g.fillStyle = INK; g.fill();
  P(g, [[6.4, 1], [7.8, 1.6], [6.6, 2.4]]); g.fillStyle = '#c86a6a'; g.fill();
  g.restore();
}
function buildCat() {
  const root = new THREE.Group();
  const poses = {
    sleep: card({ x0: -28, y0: -26, x1: 24, y1: 3, px: 6, draw: catSleep }),
    sit: card({ x0: -22, y0: -46, x1: 18, y1: 4, px: 6, draw: catSit }),
    run: card({ x0: -38, y0: -32, x1: 32, y1: 2, px: 6, draw: catRun }),
    stalkA: card({ x0: -38, y0: -22, x1: 30, y1: 2, px: 6, draw: g => catStalk(g, 0) }),
    stalkB: card({ x0: -38, y0: -22, x1: 30, y1: 2, px: 6, draw: g => catStalk(g, 1) }),
  };
  // 眼睛反光：猫守着拉环、朝鸟扑的时候，黑暗里亮起两点（灯举高时地板很暗，靠这个看见它）
  const eyes = new THREE.Group(), eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8f080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloMat = eyeMat.clone(); haloMat.color.set(0xc8a040);
  [[5.6, -31.6], [12.4, -31.8]].forEach(([x, y]) => {
    const e = new THREE.Mesh(new THREE.CircleGeometry(1.9 * U, 12), eyeMat); e.position.set(x * U, -y * U, .004); eyes.add(e);
    const h = new THREE.Mesh(new THREE.CircleGeometry(6 * U, 16), haloMat); h.position.set(x * U, -y * U, .003); eyes.add(h);
  });
  Object.values(poses).forEach(m => { m.visible = false; root.add(m); });
  poses.sit.add(eyes);
  return { root, poses, eyeMat, haloMat };
}

// ---------- 鸟：知更鸟（红胸），身子 + 能扇的翅膀；睡觉时缩成一团 ----------
function robinBody(g) {
  // 尾巴
  P(g, [[-6, -8], [-13, -14], [-14.5, -12], [-8, -5.5]]); inkFill(g, '#5c3c24', INK, .5);
  g.beginPath(); g.ellipse(0, -7, 8, 6.4, -.15, 0, 7); inkFill(g, lin(g, 0, -13, 0, -1, [[0, '#8a5c38'], [1, '#6a4428']]));
  g.beginPath(); g.ellipse(3.6, -6, 5.2, 4.8, -.2, 0, 7); g.fillStyle = lin(g, 0, -11, 0, -1, [[0, '#e0582e'], [1, '#c43c22']]); g.fill();
  g.beginPath(); g.ellipse(1, -2.4, 4.8, 2, 0, 0, 7); g.fillStyle = '#efe0c8'; g.fill();
  g.beginPath(); g.arc(5.2, -12.4, 4.4, 0, 7); inkFill(g, '#8a5c38');
  g.beginPath(); g.ellipse(6.6, -10.8, 3, 2.4, 0, 0, 7); g.fillStyle = '#e0582e'; g.fill();
  P(g, [[9, -13.2], [12.6, -12.4], [9, -11.6]]); inkFill(g, '#3a2a1c', INK, .3);
  g.beginPath(); g.arc(6.8, -13.4, .9, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(6.5, -13.7, .3, 0, 7); g.fillStyle = '#fff'; g.fill();
  [[-.8, -1], [2, -1]].forEach(([x]) => { g.beginPath(); g.moveTo(x, -1.4); g.lineTo(x - .4, 1.2); g.lineTo(x - 1.8, 1.6); g.moveTo(x - .4, 1.2); g.lineTo(x + 1, 1.6); g.strokeStyle = '#4a3020'; g.lineWidth = .55; g.stroke(); });
}
function robinSleep(g) {
  P(g, [[-7, -7], [-13, -11], [-14, -9], [-8, -4]]); inkFill(g, '#5c3c24', INK, .5);
  g.beginPath(); g.ellipse(0, -7.5, 9.4, 8, 0, 0, 7); inkFill(g, lin(g, 0, -15, 0, 0, [[0, '#8a5c38'], [1, '#6a4428']]));
  g.beginPath(); g.ellipse(4, -6, 5.6, 5.4, 0, 0, 7); g.fillStyle = '#d44c2a'; g.fill();
  g.beginPath(); g.ellipse(-2, -9, 6, 4.4, -.3, 0, 7); g.fillStyle = '#5c3c24'; g.fill(); g.strokeStyle = INK; g.lineWidth = .4; g.stroke();
  g.beginPath(); g.arc(5.6, -11.6, 1, .1 * Math.PI, .9 * Math.PI); g.strokeStyle = INK; g.lineWidth = .5; g.stroke();
}
function robinWing(g) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -2, -11, -2, -14, 1); g.lineTo(-11, 1.6); g.lineTo(-12.5, 3); g.lineTo(-9, 2.6); g.lineTo(-9.5, 4); g.bezierCurveTo(-5, 4, -1, 3, 0, 0); inkFill(g, lin(g, -14, 0, 0, 0, [[0, '#4a3020'], [1, '#7a5232']]), INK, .45); for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-3 - k * 3, 0); g.lineTo(-4 - k * 3, 3); g.strokeStyle = 'rgba(30,18,10,.5)'; g.lineWidth = .3; g.stroke(); } }
function buildBird() {
  const root = new THREE.Group(), flip = new THREE.Group(); root.add(flip);
  const awake = card({ x0: -15, y0: -18, x1: 13, y1: 2, px: 9, draw: robinBody });
  const asleep = card({ x0: -15, y0: -16, x1: 10, y1: 1, px: 9, draw: robinSleep });
  const wingPivot = new THREE.Group(); wingPivot.position.set(1.5 * U, 8.5 * U, .002);
  const wing = card({ x0: -15, y0: -3, x1: 1, y1: 5, px: 9, draw: robinWing }); wingPivot.add(wing);
  [awake, asleep, wingPivot].forEach(o => flip.add(o));
  return { root, flip, awake, asleep, wingPivot };
}

// ---------- 台面（木板 + 一块地毯）----------
function buildFloor() {
  const W = 3.2, D = 1.05, c = canvasOf(1600, 525), g = c.getContext('2d');
  g.fillStyle = '#3a2414'; g.fillRect(0, 0, 1600, 525);
  for (let y = 0; y < 525; y += 30) { g.fillStyle = `hsl(25,${38 + Math.random() * 10}%,${14 + Math.random() * 5}%)`; g.fillRect(0, y, 1600, 29); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, y + 29, 1600, 1.5); for (let x = Math.random() * 300; x < 1600; x += 300 + Math.random() * 200) g.fillRect(x, y, 1.5, 29); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.beginPath(); const yy = y + Math.random() * 29; g.moveTo(0, yy); g.bezierCurveTo(500, yy + 3, 1000, yy - 3, 1600, yy); g.stroke(); } }
  // 地毯：深红底、蓝边、金色的小花
  const rx = 1000, ry = 150, rw = 520, rh = 300;
  g.fillStyle = '#2a3a5a'; g.fillRect(rx, ry, rw, rh); g.fillStyle = '#8a1a20'; g.fillRect(rx + 22, ry + 22, rw - 44, rh - 44);
  g.strokeStyle = '#d3a44c'; g.lineWidth = 3; g.strokeRect(rx + 12, ry + 12, rw - 24, rh - 24); g.strokeRect(rx + 30, ry + 30, rw - 60, rh - 60);
  g.fillStyle = 'rgba(211,164,76,.7)'; for (let y = ry + 50; y < ry + rh - 40; y += 34) for (let x = rx + 50; x < rx + rw - 40; x += 40) { g.beginPath(); g.arc(x + ((y / 34) % 2) * 20, y, 4, 0, 7); g.fill(); }
  g.fillStyle = '#d8c8a0'; for (let x = rx; x < rx + rw; x += 6) { g.fillRect(x, ry - 10, 2, 10); g.fillRect(x, ry + rh, 2, 10); }
  const img = g.getImageData(0, 0, 1600, 525), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: tex, roughness: .82 }));
  m.rotation.x = -Math.PI / 2; m.position.set(X(195), Y(FLOOR), -.56 + D / 2); m.receiveShadow = true;
  return m;
}

// ---------- 布：窗帘、大幕（真的布，丝绒）----------
function velvetTexture(hem = true) {
  const c = canvasOf(512, 512), g = c.getContext('2d');
  g.fillStyle = '#7e1420'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) { g.fillStyle = `rgba(0,0,0,${.04 + Math.random() * .05})`; g.fillRect(0, y, 512, 1); }
  g.fillStyle = 'rgba(255,170,150,.06)'; for (let y = 20; y < 470; y += 46) for (let x = 10 + ((y / 46) % 2) * 32; x < 512; x += 64) fleur(g, x, y, 1.5);
  if (hem) {
    g.fillStyle = '#d3a44c'; g.fillRect(0, 470, 512, 12); g.fillStyle = '#7a5418'; g.fillRect(0, 474, 512, 2);
    g.clearRect(0, 482, 512, 30); for (let x = 0; x < 512; x += 4) { g.fillStyle = x % 8 ? '#c9963c' : '#e2b95c'; g.fillRect(x, 482, 2.4, 22 + Math.random() * 6); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function velvet(tex) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex, roughness: .78, sheen: 1, sheenRoughness: .45, sheenColor: new THREE.Color(0xff8a8a), side: THREE.DoubleSide, alphaTest: .5 });
  return m;
}
/** 一幅会收拢的布：左上角为原点，向右 w、向下 h（三维单位）；open 0..1 时往 anchor 一边收拢，褶子越收越深 */
function makeDrape(w, h, tex, { segX = 60, segY = 10, anchor = 'left', folds = 7 } = {}) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segY); geo.translate(w / 2, -h / 2, 0);
  const base = geo.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geo, velvet(tex)); mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: tex, alphaTest: .5 });
  function set(open, t, sway = 0) {
    const p = geo.attributes.position.array, keep = 1 - open * .84;
    for (let i = 0; i < p.length; i += 3) {
      const x0 = base[i], y0 = base[i + 1], u = x0 / w, v = -y0 / h;
      const ua = anchor === 'left' ? u : 1 - u;
      const xs = ua * w * keep;                                         // 收拢后的横向位置
      const amp = (.012 + open * .03) * (1 + .3 * v);
      const ph = ua * folds * Math.PI * 2 * (1 + open * .6);
      p[i] = anchor === 'left' ? xs : w - xs;
      p[i] += Math.sin(t * 1.3 + v * 3) * sway * v * .01;
      p[i + 1] = y0;
      p[i + 2] = Math.sin(ph) * amp + Math.sin(t * .9 + u * 4) * .002 * v + sway * v * .01;
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  }
  set(0, 0);
  return { mesh, set };
}

// ---------- 雪景球（真的玻璃，结着霜；里面有一个跟着灯的小太阳）----------
function buildGlobe() {
  const g = new THREE.Group(), r = GLOBE.r * U;
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a3e1e, roughness: .5 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * .78, r * .9, r * .42, 28), wood); base.position.y = -r * .92; base.castShadow = true; g.add(base);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r * .8, r * .045, 6, 28), new THREE.MeshStandardMaterial({ color: 0xc9a45a, roughness: .35, metalness: .8 })); band.rotation.x = Math.PI / 2; band.position.y = -r * .76; g.add(band);
  const inner = new THREE.Group(); g.add(inner);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(r * .96, 32, 24), new THREE.MeshBasicMaterial({ color: 0x0e1a30, side: THREE.BackSide })); inner.add(sky);
  const snow = new THREE.Mesh(new THREE.SphereGeometry(r * .94, 32, 12, 0, Math.PI * 2, Math.PI * .62, Math.PI * .38), new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: .9, side: THREE.DoubleSide })); inner.add(snow);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(r * .78, 32), new THREE.MeshStandardMaterial({ color: 0xeef3fa, roughness: .9 })); cap.rotation.x = -Math.PI / 2; cap.position.y = -r * .6; inner.add(cap);
  const fir = new THREE.Mesh(new THREE.ConeGeometry(r * .2, r * .55, 7), new THREE.MeshStandardMaterial({ color: 0x2c5a3c, roughness: .8, flatShading: true })); fir.position.set(-r * .2, -r * .32, -r * .1); inner.add(fir);
  const hut = new THREE.Mesh(new THREE.BoxGeometry(r * .26, r * .2, r * .2), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: .8 })); hut.position.set(r * .25, -r * .5, 0); inner.add(hut);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * .22, r * .14, 4), new THREE.MeshStandardMaterial({ color: 0xf0f4fa, roughness: .9 })); roof.rotation.y = Math.PI / 4; roof.position.set(r * .25, -r * .33, 0); inner.add(roof);
  const sunM = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(r * .1, 12, 8), sunM); inner.add(sun);
  const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(r * .24, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); inner.add(sunHalo);
  // 玻璃 + 霜：边缘反光、朝灯的一面有高光；霜从朝灯的一面先化
  const glassU = { uLampDir: { value: new THREE.Vector3(0, 0, 1) }, uFrost: { value: 1 }, uGlint: { value: 0 }, uLit: { value: 1 } };
  const glass = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: glassU,
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vP = position; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uLampDir; uniform float uFrost, uGlint, uLit; varying vec3 vN, vV, vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float fr = pow(1.0 - max(dot(vN, vV), 0.0), 2.5);
        vec3 H = normalize(uLampDir + vV); float sp = pow(max(dot(vN, H), 0.0), 90.0) * uLit;
        // 霜：羽毛状的噪声；离灯近的一面先化
        vec3 q = vP * 180.0;
        float f = n3(q) * .55 + n3(q * 2.3) * .3 + n3(q * 5.1) * .15;
        float melt = dot(vN, uLampDir);
        float frost = smoothstep(.35, .75, f + uFrost * 1.25 - .55 - max(melt, 0.0) * (1.0 - uFrost) * 1.2) * min(1.0, uFrost * 2.5);
        vec3 c = vec3(.75,.85,1.0) * fr * .6 + vec3(1.0,.9,.7) * sp * 1.6 + vec3(.86,.92,1.0) * frost * .9 + vec3(1.0,.85,.5) * uGlint * fr;
        float a = clamp(fr * .5 + sp + frost * .92 + uGlint * fr * .5, 0.0, 1.0);
        gl_FragColor = vec4(c, a);
      }`,
  }));
  glass.renderOrder = 2; g.add(glass);
  return { group: g, glassU, sun, sunM, sunHalo, inner, r };
}

export function buildDio1() {
  const group = new THREE.Group();
  const arch = placeFlat(buildArch(), Z.arch); arch.receiveShadow = false; group.add(arch);
  const valance = placeFlat(buildValance(), Z.valance); group.add(valance);
  const wall = placeFlat(buildWall(), Z.wall); group.add(wall);
  const sky = placeFlat(buildSky(), Z.sky); sky.material = new THREE.MeshBasicMaterial({ map: sky.material.map, color: 0x9aa4b8, transparent: true }); sky.castShadow = false; sky.receiveShadow = false; group.add(sky);
  const frame = placeFlat(buildFrame(), Z.deco); group.add(frame);
  // 画框里的画心是真的油画：颜料的起伏给灯笼的光去照（干透的、哑光的）
  {
    const PW = 324, PH = 300, oil = new THREE.Mesh(new THREE.PlaneGeometry(54 * U, 50 * U), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .72, transparent: true, opacity: 0 }));
    oil.position.set(X(63), Y(497), Z.deco + .003); oil.receiveShadow = true; group.add(oil);
    paint(PW, PH, { scale: .42 }).then(({ col, hei }) => {
      const m = oil.material, t = new THREE.CanvasTexture(col); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const b = new THREE.CanvasTexture(hei); b.colorSpace = THREE.NoColorSpace;
      m.map = t; m.bumpMap = b; m.bumpScale = 2.2; m.color.set(0xffffff); m.opacity = 1; m.transparent = false; m.needsUpdate = true;
    });
  }
  const sconce = placeFlat(buildSconce(), Z.deco); group.add(sconce);
  const stocking = placeFlat(buildStocking(), Z.deco); group.add(stocking);
  const stool = placeFlat(buildStool(), Z.stool); group.add(stool);
  const floor = buildFloor(); group.add(floor);
  // 台口两侧、顶上的黑：挡住台子以外
  const blackM = new THREE.MeshBasicMaterial({ color: 0x050405 });
  const flies = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), blackM); flies.position.set(X(195), Y(20) + .6, Z.valance - .05); group.add(flies);
  // 窗台：一条纸包的木板（真的有厚度，挡住月光，落下影子）
  const sillM = new THREE.MeshStandardMaterial({ color: 0xd8caa6, roughness: .8 });
  const sill = new THREE.Mesh(new THREE.BoxGeometry((WIN.x1 - WIN.x0 + 40) * U, 12 * U, Z.sill - Z.wall + .16), sillM);
  sill.position.set(X(195), Y(SILL + 6), (Z.wall + Z.sill + .16) / 2 - .02); sill.castShadow = true; sill.receiveShadow = true; group.add(sill);
  // 横杆 + 两端的金球
  const brassM = new THREE.MeshStandardMaterial({ color: 0xc9a45a, roughness: .3, metalness: .85 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, (330 - 62) * U, 10), brassM); rod.rotation.z = Math.PI / 2; rod.position.set(X(196), Y(138), Z.rod); rod.castShadow = true; group.add(rod);
  [62, 330].forEach(x => { const b = new THREE.Mesh(new THREE.SphereGeometry(.026, 14, 10), brassM); b.position.set(X(x), Y(138), Z.rod); b.castShadow = true; group.add(b); });
  // 窗帘（真布）：从左边的 88 挂到 302
  const curtainTex = velvetTexture(true);
  const drape = makeDrape((302 - 88) * U, (402 - 140) * U, curtainTex, { anchor: 'left', folds: 7 });
  drape.mesh.position.set(X(88), Y(140), Z.curtain); group.add(drape.mesh);
  // 拉绳 + 环
  const cordM = new THREE.MeshStandardMaterial({ color: 0xb8a27a, roughness: .7 });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, 1, 5), cordM); cord.castShadow = true; group.add(cord);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.5 * U, 1.3 * U, 8, 20), brassM); ring.castShadow = true; group.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(6.5 * U, 3.5 * U, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); group.add(ringGlow);
  // 大幕（开场拉开）
  const showTex = velvetTexture(true);
  const showW = (OPEN.x1 - OPEN.x0) / 2 * U + .06, showH = (OPEN.y1 - OPEN.y0 + 10) * U;
  const showL = makeDrape(showW, showH, showTex, { anchor: 'left', folds: 6 }); showL.mesh.position.set(X(OPEN.x0) - .06, Y(OPEN.y0 - 6), Z.show); group.add(showL.mesh);
  const showR = makeDrape(showW, showH, showTex, { anchor: 'right', folds: 6 }); showR.mesh.position.set(X(195), Y(OPEN.y0 - 6), Z.show); group.add(showR.mesh);
  // 雪景球
  const globe = buildGlobe(); globe.group.position.set(X(GLOBE.x), Y(SILL) + globe.r * 1.1, Z.globe); group.add(globe.group);
  // 猫、鸟
  const cat = buildCat(); cat.root.position.z = Z.cat; group.add(cat.root);
  const bird = buildBird(); bird.root.position.z = Z.bird; bird.root.scale.setScalar(1.5); group.add(bird.root);
  // 灯笼：真的点光源（带影子），吊在一根细线上
  const lantern = buildLantern(); group.add(lantern.group);
  lantern.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const lamp = new THREE.PointLight(0xffb066, 0, 9, 2.6);      // 衰减更快：灯笼近处亮成一团，角落暗下去
  lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.004; lamp.shadow.normalBias = .01; lamp.shadow.camera.near = .05; lamp.shadow.camera.far = 9; lamp.shadow.radius = 3;
  lantern.light.intensity = 0; lantern.group.add(lamp); lamp.position.set(0, -.005, 0);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.0025, .0025, 1, 4), new THREE.MeshBasicMaterial({ color: 0x2a2018 })); group.add(wire);
  // 月光：从窗外照进来（窗帘拉开后才进来）
  const moon = new THREE.DirectionalLight(0x9fb8e8, .2);
  moon.position.set(X(250), Y(120), -2.6); moon.target.position.set(X(150), Y(FLOOR), .4); group.add(moon); group.add(moon.target);
  moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, { left: -2.4, right: 2.4, top: 3.2, bottom: -3.2, near: .1, far: 8 }); moon.shadow.bias = -.002; moon.shadow.radius = 2;
  const hemi = new THREE.HemisphereLight(0x3a4866, 0x1a0e0a, .8); group.add(hemi);
  // 观众席的灯：开场照着台口和大幕，开幕后暗下去（剧场的规矩）
  const house = new THREE.SpotLight(0xffc890, 0, 14, .42, .6, 1.2); house.position.set(.4, 1.2, 6); house.target.position.set(X(195), Y(430), Z.show); group.add(house); group.add(house.target);
  // 桌子和房间（开场远景里看得见：纸剧场是放在桌上的玩具）
  const table = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: .7 }));
  table.rotation.x = -Math.PI / 2; table.position.set(0, Y(905) - .002, 1.2); table.receiveShadow = true; group.add(table);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ color: 0x0c0a0c, roughness: 1 })); backWall.position.set(0, 1.5, -2.2); group.add(backWall);
  // 剧场盒子的两块侧板（开场斜着看时，挡住台子外面）
  const sideM = new THREE.MeshStandardMaterial({ color: 0x2a120c, roughness: .8, side: THREE.DoubleSide });
  [-78, 468].forEach(x => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.55, Y(-96) - Y(905)), sideM); s.rotation.y = Math.PI / 2; s.position.set(X(x), (Y(-96) + Y(905)) / 2, Z.arch - .02 - .775); s.receiveShadow = true; group.add(s); });
  // 透光的墙：转场时灯走到墙后面，墙纸被从背后照亮（亮的是纸，暗的是油墨）
  const glowU = { uA: { value: 0 }, map: { value: wall.material.map } };
  const wallGlow = new THREE.Mesh(wall.geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: glowU,
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform float uA; varying vec2 vUv; varying vec3 vW;
      void main(){ vec4 t = texture2D(map, vUv); float ink = dot(t.rgb, vec3(.3,.5,.2));
        float d = length(vW.xy - vec2(0.0, 1.2)); float fall = 1.0 / (1.0 + d * d * .35);
        vec3 trans = mix(vec3(.5), t.rgb * 1.7 + .08, .65);            // 背光的纸：没印的地方透得多，油墨的颜色变成透过来的颜色
        vec3 c = vec3(1.0,.58,.26) * trans * fall * uA * 2.6 * t.a;
        // 窗框是厚木头，不透光：留成一圈黑的剪影
        vec2 wp = vec2(vW.x * 165.0 + 195.0, 470.0 - vW.y * 165.0);
        if (wp.x > ${WIN.x0 - 13}.0 && wp.x < ${WIN.x1 + 13}.0 && wp.y > ${WIN.y0 - 13}.0 && wp.y < ${WIN.y1 + 3}.0) c *= .05;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  wallGlow.position.copy(wall.position); wallGlow.position.z += .002; group.add(wallGlow);
  // 窗格后面的一层纸：灯走到它后面时，整块窗格像皮影的幕一样亮起来，灯是中间最亮的一团
  const paneU = { uA: { value: 0 }, uLamp: { value: new THREE.Vector2() } };
  const pane = new THREE.Mesh(new THREE.PlaneGeometry((WIN.x1 - WIN.x0 + 30) * U, (WIN.y1 - WIN.y0 + 30) * U), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: paneU,
    vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uA; uniform vec2 uLamp; varying vec2 vW;
      void main(){ float d = length(vW - uLamp); vec3 c = vec3(1.0,.42,.14) * (.75 + 2.2 * exp(-d * d / .02) + .5 * exp(-d * d / .25));
        gl_FragColor = vec4(1.0 - exp(-c * 1.35), uA);
        #include <colorspace_fragment>
      }`,
  }));
  pane.position.set(X((WIN.x0 + WIN.x1) / 2), Y((WIN.y0 + WIN.y1) / 2), Z.wall - .06); group.add(pane);

  // ---------- 每帧 ----------
  const tmp = new THREE.Vector3();
  let catPose = '';
  function update(lg, dt, t, { lit = 1, show = 1, lampZ = Z.lamp, glow = 0, skyA = 1, room = 1, houseA = 0 } = {}) {
    house.intensity = houseA * 9;
    const { L, cat: C, bird: B, S } = lg;
    // 灯
    lantern.group.position.set(X(L.x), Y(L.y), lampZ);
    const fl = 1 + Math.sin(t * 13) * .04 + Math.sin(t * 7.3) * .03;
    lamp.intensity = lit * 9 * fl * room;
    lantern.flame.material.uniforms.uTime.value = t; lantern.flame.material.uniforms.uLit.value = lit;
    lantern.halo.material.uniforms.uA.value = lit * .3;
    wire.position.set(X(L.x), (Y(L.y) + .25 + Y(-60)) / 2, lampZ); wire.scale.y = Y(-60) - (Y(L.y) + .25);
    // 大幕
    showL.set(show, t); showR.set(show, t);
    showL.mesh.visible = showR.mesh.visible = show < .995;
    // 窗帘：拉开 + 拍环时抖一下
    drape.set(S.curtainShow || 0, t, Math.min(1, Math.abs(S.ringV) * .3));
    // 拉绳和环
    const rp = lg.perch[RING];
    ring.position.set(X(rp.x), Y(rp.y), Z.ring); ring.rotation.z = Math.sin(S.ringA) * .3;
    ringGlow.position.copy(ring.position); ringGlow.material.opacity = S.glint * (.6 + .4 * Math.sin(t * 6));
    const top = new THREE.Vector3(X(318), Y(140 + S.rodDip * 3), Z.ring), bot = new THREE.Vector3(X(rp.x), Y(rp.y - 6.5), Z.ring);
    cord.position.copy(top).add(bot).multiplyScalar(.5); cord.scale.y = top.distanceTo(bot); cord.rotation.z = Math.atan2(bot.x - top.x, top.y - bot.y);
    rod.position.y = Y(138) - S.rodDip * 3 * U * .6;
    // 月光：窗帘拉开后进来
    moon.intensity = (.12 + 1.25 * (S.curtain || 0)) * room;
    hemi.intensity = .2 * (.4 + .6 * room);
    // 猫
    // 伏低时按步子换两张迈腿的剪影
    const pose = C.mode === 'sleep' ? 'sleep' : C.gait === 'stalk' ? (Math.floor(C.stepT + .5) % 2 ? 'stalkB' : 'stalkA') : C.gait === 'run' ? 'run' : 'sit';
    if (pose !== catPose) { Object.entries(cat.poses).forEach(([k, m]) => { m.visible = k === pose; }); catPose = pose; }
    const lift = Math.sin(C.jump * Math.PI) * 26;
    cat.root.position.x = X(C.x); cat.root.position.y = Y(C.y - lift);
    cat.root.scale.x = C.face < 0 ? -1 : 1;
    // 纸剧场的人物是推着走的：跑的时候一颠一颠、身子前后晃
    // 伏低跟光斑：身子压扁、步子小而慢；扑鸟：后腿蹬起、身子朝上仰
    const bob = C.run ? Math.abs(Math.sin(t * 16)) * 2.2 : C.stalk ? Math.abs(Math.sin(C.stepT * Math.PI)) * .9 : 0;
    const sw = Math.sin(Math.min(1, C.swipe) * Math.PI);
    cat.root.position.y += (bob + sw * 9) * U;
    cat.root.scale.y = 1 + sw * .08;
    cat.root.rotation.z = C.run ? Math.sin(t * 16) * .06 : C.stalk ? Math.sin(C.stepT * Math.PI * 2) * .015
      : C.swipe > 0 ? .45 * sw * C.face : C.jump > 0 ? -.25 * Math.sin(C.jump * Math.PI) * (C.face) : 0;
    const look = C.look > 0 ? .08 : 0; cat.poses.sit.rotation.z = look * (C.face < 0 ? -1 : 1);
    const eyeGlow = Math.max(C.swipe, Math.min(1, C.look)) * (C.mode === 'sleep' ? 0 : 1);
    cat.eyeMat.opacity = eyeGlow * .95; cat.haloMat.opacity = eyeGlow * .28;
    if (pose === 'sleep') cat.poses.sleep.scale.y = 1 + Math.sin(t * 2.2) * .025;
    // 鸟
    const flying = B.mode === 'fly';
    bird.root.position.set(X(B.x), Y(B.y), Z.bird);
    bird.awake.visible = B.mode !== 'sleep'; bird.asleep.visible = B.mode === 'sleep';
    bird.wingPivot.visible = B.mode !== 'sleep';
    bird.flip.scale.x = flying ? (B.dir || 1) : (B.head > .5 ? 1 : (B.x > 195 ? -1 : 1));
    bird.wingPivot.rotation.z = flying ? -.2 + Math.sin(t * 38) * 1.1 : -.05;
    bird.root.rotation.z = flying ? Math.sin(t * 6) * .08 : 0;
    // 雪景球
    tmp.set(X(L.x), Y(L.y), lampZ).sub(globe.group.position).normalize();
    globe.glassU.uLampDir.value.copy(tmp); globe.glassU.uFrost.value = S.frost; globe.glassU.uGlint.value = S.phase === 'globe' ? S.glint * .8 : 0; globe.glassU.uLit.value = lit;
    const up = L.y < GLOBE.y + 6, sunA = lit * (S.frost < .6 ? 1 : 0) * (up ? 1 : .15);
    globe.sun.position.set(tmp.x * globe.r * .62, tmp.y * globe.r * .62, Math.max(0, tmp.z) * globe.r * .3);
    globe.sunHalo.position.copy(globe.sun.position);
    globe.sunM.opacity = approachV(globe.sunM.opacity, sunA, dt * 3); globe.sunHalo.material.opacity = globe.sunM.opacity * .35;
    // 转场：透光的墙、夜景幕淡出
    glowU.uA.value = glow; sky.material.opacity = skyA;
    paneU.uA.value = Math.min(1, glow * 1.4); paneU.uLamp.value.set(X(L.x), Y(L.y)); pane.visible = glow > 0;
  }
  const approachV = (v, tgt, k) => v + (tgt - v) * Math.min(1, k);

  return {
    group, update, lantern, lamp, globe, wall, wallGlow,
    stageCenter: { x: X(195), y: Y(420), w: (OPEN.x1 - OPEN.x0 + 40) * U, h: (OPEN.y1 - OPEN.y0 + 40) * U },
  };
}
