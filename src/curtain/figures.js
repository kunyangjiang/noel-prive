// 谢幕用的纸偶：和第 1 关一样的印刷纸板（白色裁切边 + 印刷颗粒），每个演员用自己那一关的材质画。
// 坐标：设计像素，原点在脚底（y 向上为负），默认面朝右。
import * as THREE from 'three';

export const U = 1 / 165;
const PAPER = '#efe4c8';
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.ceil(w)); c.height = Math.max(4, Math.ceil(h)); return c; };

let grainC = null;
function grain() {
  if (grainC) return grainC;
  const c = cv(128, 128), g = c.getContext('2d'), d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = 225 + Math.random() * 30; d.data[i] = v; d.data[i + 1] = v * .985; d.data[i + 2] = v * .95; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return (grainC = c);
}

/** 一张纸偶：bbox 设计像素，draw(g) 在设计坐标里画；返回以脚底为原点的 Group */
export function paper({ x0, y0, x1, y1, draw, px = 4, margin = 1.4, glow = 0, grainA = .35 }) {
  const m = margin + 1, w = (x1 - x0 + 2 * m) * px, h = (y1 - y0 + 2 * m) * px;
  const art = cv(w, h), g = art.getContext('2d');
  g.scale(px, px); g.translate(-x0 + m, -y0 + m); g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  const out = cv(w, h), o = out.getContext('2d');
  if (margin > 0) {
    const sil = cv(w, h), s = sil.getContext('2d');
    s.drawImage(art, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = PAPER; s.fillRect(0, 0, w, h);
    const dark = cv(w, h), dg = dark.getContext('2d'); dg.drawImage(art, 0, 0); dg.globalCompositeOperation = 'source-in'; dg.fillStyle = 'rgba(70,48,30,.9)'; dg.fillRect(0, 0, w, h);
    const r = margin * px;
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; o.drawImage(dark, Math.cos(a) * (r + px * .35), Math.sin(a) * (r + px * .35)); }
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; o.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
  }
  o.drawImage(art, 0, 0);
  const keep = cv(w, h); keep.getContext('2d').drawImage(out, 0, 0);
  o.globalCompositeOperation = 'multiply'; o.globalAlpha = grainA; o.fillStyle = o.createPattern(grain(), 'repeat'); o.fillRect(0, 0, w, h);
  o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in'; o.drawImage(keep, 0, 0); o.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(out); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, roughness: .95, side: THREE.DoubleSide });
  if (glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = glow; }
  const geo = new THREE.PlaneGeometry(w / px * U, h / px * U);
  geo.translate(((x0 + x1) / 2) * U, -((y0 + y1) / 2) * U, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: tex, alphaTest: .5 });
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  const root = new THREE.Group(); root.add(mesh);
  return { root, mesh, mat };
}

const P = (g, pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (close) g.closePath(); };
const line = (g, pts, w, c) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };

// ---------- 第 2 关：皮影鹿（黑皮子、镂空花纹、铆钉关节、两根操纵杆）----------
export function shadowDeer() {
  return paper({
    x0: -44, y0: -128, x1: 58, y1: 120, px: 4, draw: g => {
      // 操纵杆（先画，压在身子后面）
      line(g, [[2, -46], [-8, 120]], 2.2, '#6a4a2c'); line(g, [[40, -84], [50, 120]], 2.2, '#6a4a2c');
      const K = '#17110c';
      g.fillStyle = K; g.strokeStyle = K;
      g.beginPath(); g.ellipse(0, -48, 30, 14, -.05, 0, 7); g.fill();
      P(g, [[16, -58], [30, -86], [42, -84], [30, -48]]); g.fill();
      g.beginPath(); g.ellipse(40, -85, 11, 6.5, .35, 0, 7); g.fill();
      P(g, [[46, -84], [56, -78], [52, -75], [44, -78]]); g.fill();
      P(g, [[31, -90], [24, -100], [36, -93]]); g.fill();
      [[[36, -91], [33, -108], [26, -118]], [[34, -104], [40, -116]], [[30, -112], [22, -114]], [[38, -92], [44, -106], [50, -112]], [[44, -104], [52, -102]]].forEach(p => line(g, p, 3, K));
      [[[-20, -40], [-23, -20], [-20, 0]], [[-9, -40], [-8, -18], [-7, 0]], [[14, -40], [17, -20], [14, 0]], [[23, -42], [27, -20], [26, 0]]].forEach(p => line(g, p, 4.2, K));
      line(g, [[-29, -52], [-37, -58]], 3, K);
      // 镂空：身上一圈卷草和一排小孔（透光）
      g.save(); g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(-20 + k * 7, -48 + Math.sin(k * 1.3) * 3, 1.6, 0, 7); g.fill(); }
      g.lineWidth = 1.3; [[-12, -52], [8, -52]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 5, .3, 5.2); g.stroke(); });
      g.beginPath(); g.moveTo(-24, -41); g.bezierCurveTo(-10, -37, 10, -37, 24, -42); g.stroke();
      g.beginPath(); g.arc(40, -86, 1.6, 0, 7); g.fill();
      g.restore();
      // 铆钉关节
      [[-20, -40], [-9, -40], [14, -40], [23, -42], [24, -56]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fillStyle = '#b8904a'; g.fill(); });
    },
  });
}

// ---------- 第 3/4 关：毛毡小鹿（缝线、毛边）+ 头顶一团毛毡雪 ----------
export function feltDeer() {
  return paper({
    x0: -30, y0: -76, x1: 40, y1: 2, px: 5, draw: g => {
      const body = '#9a643c', leg = '#7a4a2a';
      [[[-12, -22], [-12, 0]], [[-4, -22], [-3, 0]], [[10, -22], [11, 0]], [[17, -22], [19, 0]]].forEach(p => line(g, p, 5, leg));
      g.fillStyle = body; g.beginPath(); g.ellipse(0, -30, 22, 12, 0, 0, 7); g.fill();
      P(g, [[12, -36], [20, -54], [27, -52], [20, -30]]); g.fill();
      g.beginPath(); g.arc(23, -55, 9, 0, 7); g.fill();
      g.beginPath(); g.ellipse(14, -61, 5.5, 2.6, -.6, 0, 7); g.fill();
      g.fillStyle = '#e2c9a2'; g.beginPath(); g.ellipse(31, -52, 6.5, 4.6, .2, 0, 7); g.fill();
      g.beginPath(); g.ellipse(2, -24, 14, 4.5, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(-21, -34, 3.6, 0, 7); g.fillStyle = '#f2e8d8'; g.fill();
      g.beginPath(); g.arc(36, -53, 1.8, 0, 7); g.fillStyle = '#2a1810'; g.fill();
      g.beginPath(); g.arc(25, -58, 1.4, 0, 7); g.fill();
      [[[22, -63], [21, -70], [17, -73]], [[21, -69], [25, -73]], [[26, -62], [29, -69]]].forEach(p => line(g, p, 2.4, '#d9c19a'));
      // 毛毡的缝线和毛边
      g.setLineDash([1.4, 1.6]); g.lineWidth = .6; g.strokeStyle = 'rgba(245,225,190,.7)';
      g.beginPath(); g.ellipse(0, -30, 18, 8.5, 0, 3.4, 6.1); g.stroke();
      g.setLineDash([.5, .9]); g.lineWidth = 1.4; g.strokeStyle = body;
      g.beginPath(); g.ellipse(0, -30, 22.6, 12.6, 0, 0, 7); g.stroke();
      g.beginPath(); g.arc(23, -55, 9.6, 0, 7); g.stroke();
      g.setLineDash([]);
    },
  });
}
export function snowLump() {
  return paper({
    x0: -11, y0: -12, x1: 11, y1: 1, px: 6, margin: 1, draw: g => {
      g.fillStyle = '#f6f3ec'; g.beginPath(); g.moveTo(-10, 0); g.bezierCurveTo(-11, -8, -4, -12, 1, -10); g.bezierCurveTo(7, -12, 12, -6, 10, 0); g.closePath(); g.fill();
      g.setLineDash([1, 1.3]); g.lineWidth = .5; g.strokeStyle = 'rgba(150,160,180,.8)'; g.beginPath(); g.moveTo(-7, -2); g.bezierCurveTo(-6, -7, 4, -8, 7, -2); g.stroke(); g.setLineDash([]);
    },
  });
}

// ---------- 第 5 关：彩色玻璃树（铅条、宝石）；掉下来的那颗红宝石单独一张 ----------
const JEWEL_OFF = [22, -30];
export function glassTree() {
  return paper({
    x0: -50, y0: -132, x1: 50, y1: 2, px: 4, glow: .45, grainA: .15, draw: g => {
      g.fillStyle = '#5a3a22'; g.fillRect(-6, -16, 12, 16);
      const greens = ['#2f7a4a', '#3d9a5a', '#246640', '#4aa86a', '#2c8a56', '#1f5a38'];
      const tiers = [[-14, 92, -52], [-44, 72, -82], [-74, 50, -114]];
      let n = 0;
      for (const [b, w, top] of tiers) {
        const xs = [-w / 2, -w / 4, 0, w / 4, w / 2], mid = (b + top) / 2;
        for (let i = 0; i < 4; i++) {
          // 每一格：从顶点到底边的一段扇形，中间再横切一刀
          const a = xs[i], c = xs[i + 1], lerp = (x, t) => x * t;
          P(g, [[0, top], [lerp(a, .5), mid], [lerp(c, .5), mid]]); g.fillStyle = greens[n++ % 6]; g.fill();
          P(g, [[lerp(a, .5), mid], [a, b], [c, b], [lerp(c, .5), mid]]); g.fillStyle = greens[n++ % 6]; g.fill();
        }
        g.strokeStyle = '#141412'; g.lineWidth = 2.2;
        P(g, [[0, top], [-w / 2, b], [w / 2, b]]); g.stroke();
        xs.slice(1, 4).forEach(x => { g.beginPath(); g.moveTo(0, top); g.lineTo(x, b); g.stroke(); });
        g.beginPath(); g.moveTo(-w / 4, mid); g.lineTo(w / 4, mid); g.stroke();
      }
      [[-26, -22, '#c8262a'], [-12, -58, '#e8b23a'], [14, -60, '#3a5ec8'], [-8, -92, '#c8262a'], [10, -94, '#e8b23a'], [30, -22, '#3a5ec8']].forEach(([x, y, c]) => {
        g.beginPath(); g.arc(x, y, 4.6, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#141412'; g.lineWidth = 1.4; g.stroke();
        g.beginPath(); g.arc(x - 1.4, y - 1.4, 1.3, 0, 7); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
      });
      // 掉下去的那颗原来的位置：一个空着的铅圈
      g.beginPath(); g.arc(JEWEL_OFF[0] - 14, JEWEL_OFF[1] + 2, 4.6, 0, 7); g.strokeStyle = '#141412'; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4.4 : 10; g.lineTo(Math.cos(a) * r, -122 + Math.sin(a) * r); } g.closePath();
      g.fillStyle = '#f2c24a'; g.fill(); g.strokeStyle = '#141412'; g.lineWidth = 1.6; g.stroke();
    },
  });
}
export const JEWEL_AT = [JEWEL_OFF[0] - 14, JEWEL_OFF[1] + 2];
export function jewel() {
  return paper({
    x0: -6, y0: -6, x1: 6, y1: 6, px: 8, margin: .6, glow: .7, grainA: .1, draw: g => {
      g.beginPath(); g.arc(0, 0, 4.6, 0, 7); g.fillStyle = '#d02a2e'; g.fill(); g.strokeStyle = '#141412'; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); g.arc(-1.4, -1.4, 1.3, 0, 7); g.fillStyle = 'rgba(255,255,255,.75)'; g.fill();
    },
  });
}

// ---------- 观众席：一排排印刷的座椅背（纸剧场附带的那种观众席纸板）----------
export function seatRow(widthPx, rowLetter) {
  const n = Math.floor(widthPx / 58), W = n * 58, h = 92;
  return {
    n, ...paper({
      x0: -W / 2, y0: -h, x1: W / 2, y1: 0, px: 2.4, margin: 1, grainA: .4, draw: g => {
        for (let i = 0; i < n; i++) {
          const x = -W / 2 + i * 58 + 4, w = 50;
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -h + 22); g.bezierCurveTo(x, -h + 2, x + w, -h + 2, x + w, -h + 22); g.lineTo(x + w, 0); g.closePath();
          const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#5c0c12'); gr.addColorStop(.35, '#9a2028'); gr.addColorStop(1, '#5a0a10');
          g.fillStyle = gr; g.fill(); g.strokeStyle = '#d3a44c'; g.lineWidth = 2; g.stroke();
          for (let k = 1; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + k * 12.5, -h + 26, 1.2, h - 30); }
          g.fillStyle = '#d8b25a'; g.fillRect(x + w / 2 - 7, -h + 14, 14, 8); g.fillStyle = '#3a2410'; g.font = 'bold 6px Georgia,serif'; g.textAlign = 'center';
          g.fillText(rowLetter + (i + 1), x + w / 2, -h + 20.4);
        }
      },
    }),
  };
}


// ---------- 猫推出来的节目单（合着的）----------
export function programmeProp() {
  return paper({
    x0: -20, y0: -27, x1: 20, y1: 0, px: 7, margin: 1, grainA: .3, draw: g => {
      g.fillStyle = '#f1e3c0'; g.fillRect(-19, -26, 38, 26);
      g.strokeStyle = '#8e1a22'; g.lineWidth = 1.2; g.strokeRect(-16, -23, 32, 20);
      g.fillStyle = '#8e1a22'; g.textAlign = 'center'; g.font = 'bold 4.4px Georgia,serif'; g.fillText('PROGRAMME', 0, -14);
      g.font = 'italic 3px Georgia,serif'; g.fillStyle = '#5a3a22'; g.fillText('Noël Privé', 0, -8.5);
    },
  });
}
