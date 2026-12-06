// 大树原型 · 手画的图案：旅程里的剪影、黄铜枝叶的镂空图集、投影用的环形画片。
// 全部在画布上现画（不用图片文件）。图集的四个通道：
//   R = 金属的高度（倒角、刻线）  G = 金属（1）/ 透光的云母（0）  B = 镶嵌的玻璃  A = 外形
// 只用于独立原型（tree-a.html / tree-b.html），不进主线。

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/* ---------------- 剪影：中心在 (0,0)，约 100 高，y 向下 ---------------- */
const line = (g, pts, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); if (pts.length === 3) g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else pts.slice(1).forEach(p => g.lineTo(p[0], p[1])); g.stroke(); };
const poly = (g, pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); };

export const FIG = {
  deer(g) {               // 和第 2 关的皮影鹿同一个造型（站立、回首）
    g.save(); g.translate(-8, 58); g.scale(.86, .86);
    g.beginPath(); g.ellipse(0, -48, 30, 14, -.05, 0, 7); g.fill();
    poly(g, [[16, -58], [30, -86], [42, -84], [30, -48]]);
    g.beginPath(); g.ellipse(40, -85, 11, 6.5, .35, 0, 7); g.fill();
    poly(g, [[46, -84], [56, -78], [52, -75], [44, -78]]);
    poly(g, [[31, -90], [24, -100], [36, -93]]);
    [[[36, -91], [33, -108], [26, -118]], [[34, -104], [40, -116]], [[30, -112], [22, -114]], [[38, -92], [44, -106], [50, -112]], [[44, -104], [52, -102]]].forEach(p => line(g, p, 3.2));
    [[[-20, -40], [-23, -20], [-20, 0]], [[-9, -40], [-8, -18], [-7, 0]], [[14, -40], [17, -20], [14, 0]], [[23, -42], [27, -20], [26, 0]]].forEach(p => line(g, p, 4.4));
    line(g, [[-29, -52], [-37, -58]], 3.2);
    g.restore();
  },
  bird(g) {               // 展翅的小鸟（第 1 关窗台上的那只）
    g.beginPath(); g.ellipse(0, 4, 20, 11, -.15, 0, 7); g.fill();
    g.beginPath(); g.arc(19, -4, 9, 0, 7); g.fill();
    poly(g, [[27, -6], [37, -3], [27, -1]]);
    poly(g, [[-18, 4], [-42, -4], [-40, 6], [-18, 10]]);                    // 尾
    g.beginPath(); g.moveTo(-4, 0); g.bezierCurveTo(-14, -26, -30, -44, -46, -46); g.bezierCurveTo(-34, -30, -26, -12, 8, 2); g.fill();   // 远翼
    g.beginPath(); g.moveTo(2, 0); g.bezierCurveTo(4, -30, 16, -50, 34, -58); g.bezierCurveTo(26, -38, 24, -16, 12, 4); g.fill();          // 近翼
  },
  cat(g) {                // 坐着的猫，尾巴卷在脚边
    g.beginPath(); g.ellipse(0, 18, 24, 30, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(2, -22, 17, 15, 0, 0, 7); g.fill();
    poly(g, [[-13, -30], [-12, -50], [-2, -35]]); poly(g, [[6, -35], [16, -50], [17, -29]]);
    g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(20, 40); g.bezierCurveTo(44, 44, 46, 18, 34, 10); g.stroke();
  },
  house(g) {              // 雪顶小屋，窗是透光的
    poly(g, [[-34, -6], [0, -40], [34, -6]]);
    g.fillRect(-28, -8, 56, 50);
    g.fillRect(14, -40, 9, 18);
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.fillRect(-18, 6, 12, 13); g.fillRect(5, 6, 12, 13); g.fillRect(-4, 24, 9, 18);
    g.restore();
  },
  chapel(g) {             // 小教堂：尖塔 + 正厅
    poly(g, [[-10, -54], [-4, -70], [2, -54]]);
    g.fillRect(-14, -54, 20, 96);
    poly(g, [[4, -6], [26, -30], [46, -6]]); g.fillRect(6, -8, 38, 50);
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(-4, -32, 4.5, 0, 7); g.fill();
    g.beginPath(); g.moveTo(20, 40); g.lineTo(20, 18); g.arc(25, 18, 5, Math.PI, 0); g.lineTo(30, 40); g.fill();
    g.restore();
  },
  fir(g) {                // 三层的松
    for (let k = 0; k < 3; k++) { const y = -44 + k * 26, w = 18 + k * 10; poly(g, [[0, y - 14], [w, y + 22], [-w, y + 22]]); }
    g.fillRect(-4, 40, 8, 10);
  },
  star(g, r = 44) {       // 八芒星
    g.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * .42 : (k % 4 ? r * .78 : r); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill();
  },
};
const FIG_ORDER = ['deer', 'bird', 'house', 'cat', 'chapel', 'fir'];

/* ---------------- 黄铜枝叶图集 ----------------
   8 格，每格 1024×512（低档减半）。格子里一根枝：根在左、梢在右，主脉沿中线。
   0–5：带一枚椭圆小画框（框里是一种旅程剪影）；6：只有花边与宝石；7：树梢用的细枝。 */
export const CELL_W = 1024, CELL_H = 512, COLS = 2, ROWS = 4;

function twigLen(s, slim) { const a = Math.max(0, Math.sin(Math.PI * Math.min(1, s * .95 + .05))); return (slim ? 150 : 222) * Math.pow(a, .6) * (1 - .45 * s); }

function drawCell(metal, mica, glass, engr, kind, seed) {
  const R = rng(seed * 97 + 13);
  const slim = kind === 7, hasMed = kind < 6;
  const x0 = 26, x1 = 1000, cy = 256, len = x1 - x0;
  const ribY = s => cy + Math.sin(s * Math.PI) * 10 * (R() * 0 + 1) - s * s * 8;   // 主脉微微拱起再往下
  const P = s => [x0 + s * len, ribY(s)];
  const sMed = .31, medRx = 84, medRy = 112, [mx, my] = P(sMed);
  const inMed = (x, y) => hasMed && ((x - mx) / (medRx + 14)) ** 2 + ((y - my) / (medRy + 14)) ** 2 < 1;
  for (const g of [metal, mica, glass, engr]) { g.lineCap = 'round'; g.lineJoin = 'round'; }
  metal.fillStyle = metal.strokeStyle = '#fff'; mica.fillStyle = '#fff'; glass.fillStyle = '#fff'; engr.strokeStyle = '#fff';

  // 云母衬片：沿主脉的一条叶形，枝条之间透光
  mica.beginPath();
  const N = 60, env = s => .3 * twigLen(s, slim) * .72 * (1 - .35 * s) + 10;
  for (let i = 0; i <= N; i++) { const s = .02 + .82 * i / N, [x, y] = P(s); mica.lineTo(x, y - env(s)); }
  for (let i = N; i >= 0; i--) { const s = .02 + .82 * i / N, [x, y] = P(s); mica.lineTo(x, y + env(s)); }
  mica.closePath(); mica.fill();

  // 主脉：根部粗、梢部细，分段画以便变粗细；画框里断开
  for (let i = 0; i < 80; i++) {
    const s0 = i / 80, s1 = (i + 1) / 80, [ax, ay] = P(s0), [bx, by] = P(s1);
    if (inMed((ax + bx) / 2, (ay + by) / 2)) continue;
    metal.lineWidth = (slim ? 11 : 17) * (1 - .7 * s0); metal.beginPath(); metal.moveTo(ax, ay); metal.lineTo(bx, by); metal.stroke();
  }
  // 主脉上的刻线
  engr.lineWidth = 2.2; engr.beginPath(); for (let i = 0; i <= 60; i++) { const s = .04 + .7 * i / 60, [x, y] = P(s); if (inMed(x, y)) { engr.stroke(); engr.beginPath(); continue; } engr.lineTo(x, y); } engr.stroke();

  // 侧枝：左右交替，往梢部斜；每根侧枝上排着小叶（针叶簇）
  let s = .05, side = R() < .5 ? 1 : -1, k = 0;
  const jewelsAt = [];
  while (s < .97) {
    const [bx, by] = P(s), L = twigLen(s, slim) * (.86 + R() * .22);
    const ang = (48 - 14 * s + (R() - .5) * 8) * Math.PI / 180;
    const dx = Math.cos(ang), dy = Math.sin(ang) * side;
    const ex = bx + dx * L, ey = by + dy * L;
    const cxp = bx + dx * L * .5 + side * 0 + L * .08, cyp = by + dy * L * .5 + L * .06;     // 微微下垂
    const skip = inMed(bx + dx * 30, by + dy * 30);
    if (!skip) {
      const w0 = (slim ? 6 : 9.5) * (1 - .55 * s);
      metal.lineWidth = w0; metal.beginPath(); metal.moveTo(bx, by); metal.quadraticCurveTo(cxp, cyp, ex, ey); metal.stroke();
      // 小叶：沿侧枝两边，叶尖朝梢
      const nl = Math.max(3, Math.round(L / 24));
      for (let j = 1; j <= nl; j++) {
        const t = j / (nl + .6), qx = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cxp + t * t * ex, qy = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cyp + t * t * ey;
        const tx = 2 * (1 - t) * (cxp - bx) + 2 * t * (ex - cxp), ty = 2 * (1 - t) * (cyp - by) + 2 * t * (ey - cyp), ta = Math.atan2(ty, tx);
        const ll = (slim ? 15 : 21) * (1 - .45 * t) * (1 - .3 * s);
        for (const sd of [-1, 1]) {
          const a = ta + sd * .62;
          metal.save(); metal.translate(qx, qy); metal.rotate(a);
          metal.beginPath(); metal.ellipse(ll * .55, 0, ll * .6, ll * .2, 0, 0, 7); metal.fill(); metal.restore();
        }
      }
      // 梢上一颗小珠
      metal.beginPath(); metal.arc(ex, ey, w0 * .75 + 2, 0, 7); metal.fill();
      // 侧枝间的卷草（只在云母区里），让透光的地方像花边
      if (s < .8 && R() < .85) {
        const t = .42, qx = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cxp + t * t * ex, qy = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cyp + t * t * ey;
        const r = 12 + 10 * (1 - s);
        metal.lineWidth = 3.4 * (1 - .4 * s); metal.beginPath();
        metal.arc(qx + r * .9, qy - side * r * .2, r, side > 0 ? -2.6 : 2.6, side > 0 ? .9 : -.9, side < 0); metal.stroke();
        metal.beginPath(); metal.arc(qx + r * .9 + Math.cos(side > 0 ? .9 : -.9) * r, qy - side * r * .2 + Math.sin(side > 0 ? .9 : -.9) * r, 3.2, 0, 7); metal.fill();
      }
      if (k % 3 === 1 && s < .75 && !slim) jewelsAt.push([bx + dx * L * .32, by + dy * L * .32, 11 + 5 * (1 - s)]);
      // 侧枝刻线
      engr.lineWidth = 1.5; engr.beginPath(); engr.moveTo(bx + dx * 8, by + dy * 8); engr.quadraticCurveTo(cxp, cyp, bx + dx * L * .8, by + dy * L * .8); engr.stroke();
    }
    side = -side; k++;
    s += (slim ? .045 : .052) - .016 * s + (R() - .5) * .01;
  }
  if (slim) { const [x, y] = P(.995); jewelsAt.push([x - 14, y, 10]); }

  // 画框：珠边的椭圆铜框，框里是云母衬底 + 一个剪影
  if (hasMed) {
    mica.beginPath(); mica.ellipse(mx, my, medRx, medRy, 0, 0, 7); mica.fill();
    metal.lineWidth = 11; metal.beginPath(); metal.ellipse(mx, my, medRx, medRy, 0, 0, 7); metal.stroke();
    metal.lineWidth = 3.5; metal.beginPath(); metal.ellipse(mx, my, medRx + 13, medRy + 13, 0, 0, 7); metal.stroke();
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; metal.beginPath(); metal.arc(mx + Math.cos(a) * (medRx + 7), my + Math.sin(a) * (medRy + 7), 3.4, 0, 7); metal.fill(); }
    // 框和主脉的连接：上下两朵小卷
    for (const sd of [-1, 1]) { metal.lineWidth = 6; metal.beginPath(); metal.moveTo(mx + sd * (medRx + 12), my); metal.lineTo(mx + sd * (medRx + 40), ribY(sMed + sd * .045)); metal.stroke(); }
    metal.save(); metal.translate(mx, my + 6); metal.scale(1.36, 1.36);
    FIG[FIG_ORDER[kind % FIG_ORDER.length]](metal);
    metal.restore();
    // 框上的刻线：一圈短斜纹
    engr.lineWidth = 1.6; for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); engr.beginPath(); engr.moveTo(mx + c * (medRx - 4), my + sn * (medRy - 4)); engr.lineTo(mx + c * (medRx + 4) + sn * 3, my + sn * (medRy + 4) - c * 3); engr.stroke(); }
    // 框顶一颗宝石
    jewelsAt.push([mx, my - medRy - 22, 13]);
  }
  // 宝石：玻璃 + 一圈铜托
  for (const [x, y, r] of jewelsAt) {
    mica.beginPath(); mica.arc(x, y, r + 5, 0, 7); mica.fill();
    glass.beginPath(); glass.arc(x, y, r, 0, 7); glass.fill();
    metal.lineWidth = 4.5; metal.beginPath(); metal.arc(x, y, r + 2.5, 0, 7); metal.stroke();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + .3; metal.beginPath(); metal.arc(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3), 2.6, 0, 7); metal.fill(); }
  }
}

// 单通道的盒式模糊（几遍近似高斯），给金属做圆倒角
function blur(src, w, h, r, passes) {
  const a = Float32Array.from(src), b = new Float32Array(w * h), k = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { let acc = 0; const o = y * w; for (let x = -r; x <= r; x++) acc += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[o + x] = acc * k; acc += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = acc * k; acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}

/** 黄铜枝叶图集。scale 1 = 2048×2048，.5 = 1024×1024 */
export function frondAtlas(scale = 1) {
  const W = CELL_W * COLS, H = CELL_H * ROWS;
  const layers = [0, 1, 2, 3].map(() => cv(W, H));
  const [m, mi, gl, en] = layers.map(c => c.getContext('2d'));
  for (let i = 0; i < COLS * ROWS; i++) {
    const cx = (i % COLS) * CELL_W, cy = Math.floor(i / COLS) * CELL_H;
    for (const g of [m, mi, gl, en]) { g.save(); g.beginPath(); g.rect(cx, cy, CELL_W, CELL_H); g.clip(); g.translate(cx, cy); }
    drawCell(m, mi, gl, en, i, i + 1);
    for (const g of [m, mi, gl, en]) g.restore();
  }
  const ow = Math.round(W * scale), oh = Math.round(H * scale);
  const read = c => { if (scale === 1) return c.getContext('2d').getImageData(0, 0, W, H).data; const t = cv(ow, oh), g = t.getContext('2d'); g.drawImage(c, 0, 0, ow, oh); return g.getImageData(0, 0, ow, oh).data; };
  const dm = read(layers[0]), dmi = read(layers[1]), dg = read(layers[2]), de = read(layers[3]);
  const n = ow * oh, met = new Float32Array(n);
  for (let i = 0; i < n; i++) met[i] = dm[i * 4 + 3] / 255;
  const r = Math.max(1, Math.round(4 * scale));
  const bev = blur(met, ow, oh, r, 2);
  const out = cv(ow, oh), og = out.getContext('2d'), img = og.createImageData(ow, oh), d = img.data;
  for (let i = 0; i < n; i++) {
    const metal = met[i], glass = dg[i * 4 + 3] / 255, micaA = dmi[i * 4 + 3] / 255;
    const h = Math.min(1, bev[i] * 1.5) * metal - (de[i * 4 + 3] / 255) * .35 * metal;
    d[i * 4] = Math.max(0, h) * 255;
    d[i * 4 + 1] = metal * 255;
    d[i * 4 + 2] = glass * (1 - metal) * 255;
    d[i * 4 + 3] = Math.max(metal, micaA, glass) * 255;
  }
  og.putImageData(img, 0, 0);
  return out;
}

/* ---------------- 投影画片 ----------------
   一张环形全景（方位角 × 仰角），从树心往外投：
   A 通道 = 透出去的暖光强度（镂空的光斑 + 光窗），RGB = 玻璃的颜色（没有颜色处为白）；
   光窗里站着暗的剪影：鹿、鸟、小屋、猫、教堂、松 —— 旅程的影子。 */
export function projectionCookie(w = 2048, h = 512) {
  const c = cv(w, h), g = c.getContext('2d'); const R = rng(77);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  // 透过枝叶花边的细碎光斑（像穿孔铁皮灯投在墙上的点）
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2600; i++) {
    const x = R() * w, y = h * (.08 + .84 * R()), r = 1.2 + R() * R() * 5.5;
    g.fillStyle = `rgba(255,255,255,${.12 + R() * .3})`; g.beginPath(); g.ellipse(x, y, r * 1.3, r, 0, 0, 7); g.fill();
  }
  // 大的光窗：柔边的椭圆，像灯里透出的整块光
  const wins = [];
  for (let i = 0; i < 9; i++) {
    const x = (i + .3 + R() * .4) / 9 * w, y = h * (.38 + R() * .28), rx = w * (.032 + R() * .02), ry = h * (.2 + R() * .08);
    const gr = g.createRadialGradient(x, y, 0, x, y, 1); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.72, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    wins.push([x, y, rx, ry, i]);
  }
  g.globalCompositeOperation = 'source-over';
  // 光窗里的剪影（暗）
  g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [x, y, rx, ry, i] of wins) {
    g.save(); g.translate(x, y + ry * .1); const s = ry / 75; g.scale(s * (i % 2 ? -1 : 1), s);
    FIG[FIG_ORDER[i % FIG_ORDER.length]](g); g.restore();
  }
  // 中间一圈飞过的小鸟剪影（不在光窗里，压在光斑上）
  for (let i = 0; i < 7; i++) { g.save(); g.translate(R() * w, h * (.12 + R() * .15)); const s = .22 + R() * .12; g.scale(s, s); FIG.bird(g); g.restore(); }
  // 玻璃色：只在一部分光斑上染色（宝石红、祖母绿为主，琥珀、宝蓝点缀）
  const col = cv(w, h), cg = col.getContext('2d');
  cg.fillStyle = '#fff'; cg.fillRect(0, 0, w, h);
  const PAL = ['#d8283e', '#1fa860', '#d8283e', '#1fa860', '#eaa02c', '#3466d8'];
  for (let i = 0; i < 70; i++) {
    const x = R() * w, y = h * (.12 + R() * .8), r = w * (.006 + R() * .016);
    const gr = cg.createRadialGradient(x, y, 0, x, y, r); const p = PAL[(R() * PAL.length) | 0];
    gr.addColorStop(0, p); gr.addColorStop(.75, p); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cg.fillStyle = gr; cg.beginPath(); cg.arc(x, y, r, 0, 7); cg.fill();
  }
  // 合成：RGB = 颜色，A = 光强
  const a = g.getImageData(0, 0, w, h), b = cg.getImageData(0, 0, w, h), o = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { o.data[i * 4] = b.data[i * 4]; o.data[i * 4 + 1] = b.data[i * 4 + 1]; o.data[i * 4 + 2] = b.data[i * 4 + 2]; o.data[i * 4 + 3] = a.data[i * 4]; }
  g.putImageData(o, 0, 0);
  return c;
}

/** 单个剪影的小贴图（前景的鹿、对岸的村庄用） */
export function figureSprite(name, px = 256, color = '#0b0a10') {
  const c = cv(px, px), g = c.getContext('2d'); g.translate(px / 2, px / 2); const s = px / 130; g.scale(s, s);
  g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; FIG[name](g); return c;
}
