// 厚涂油画：先有一张底稿，再按底稿一层层下笔（大笔铺色 → 中笔 → 小笔只补和底稿差得多的地方），
// 每一笔同时记下颜料的高度：笔触两边和收笔处微微堆起，笔毛在里面拉出细沟。
// 用在第 1 关墙上那幅金框小画：画心是真的油画，灯笼从旁边经过时，笔触的脊会亮。
// 颜料是干透的：起伏薄、表面哑光；底子是暖的赭色打底，不发黑。

const TAU = Math.PI * 2;
let seed = 20261225;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* ---------- 第 1 关墙上那幅小画的底稿：冬夜、雪坡、月亮、一只抬头望月的鹿 ---------- */
export function drawFrameScene(g, W, H) {
  const X = x => x * W, Y = y => y * H;
  let gr = g.createLinearGradient(0, 0, 0, Y(.72));
  gr.addColorStop(0, '#22365e'); gr.addColorStop(.6, '#46608a'); gr.addColorStop(1, '#8aa0bf');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 月和月晕
  const mx = X(.78), my = Y(.2), mr = W * .075;
  gr = g.createRadialGradient(mx, my, mr * .5, mx, my, mr * 4); gr.addColorStop(0, 'rgba(250,236,190,.6)'); gr.addColorStop(1, 'rgba(120,140,180,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f8efcf'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  for (let i = 0; i < 14; i++) { g.fillStyle = '#eef0f4'; g.beginPath(); g.arc(rnd() * W, rnd() * Y(.45), W * (.005 + rnd() * .006), 0, TAU); g.fill(); }
  // 远山和远处一点暖窗
  g.fillStyle = '#5b6c94'; g.beginPath(); g.moveTo(0, Y(.66)); g.bezierCurveTo(X(.25), Y(.55), X(.45), Y(.62), X(.62), Y(.57)); g.bezierCurveTo(X(.8), Y(.53), X(.9), Y(.6), W, Y(.58)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.fillStyle = '#ffcf7a'; g.fillRect(X(.2), Y(.6), X(.025), Y(.025)); g.fillRect(X(.27), Y(.605), X(.02), Y(.02));
  // 雪坡
  gr = g.createLinearGradient(0, Y(.62), 0, H); gr.addColorStop(0, '#eef2f8'); gr.addColorStop(1, '#b8c6dc');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, Y(.76)); g.bezierCurveTo(X(.3), Y(.62), X(.6), Y(.8), W, Y(.68)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  // 鹿：站在坡上，抬头望月
  g.save(); g.translate(X(.36), Y(.72)); const s = W / 90; g.scale(s, s); g.fillStyle = '#6a4026';
  g.beginPath(); g.ellipse(0, 0, 9, 4.2, -.05, 0, TAU); g.fill();
  [[-7, 0], [-4, 0], [4, 0], [7, 0]].forEach(([x]) => g.fillRect(x - .8, 1.5, 1.6, 9));
  g.beginPath(); g.moveTo(6, -2); g.lineTo(11, -9); g.lineTo(14, -8.5); g.lineTo(10.5, -1); g.fill();
  g.beginPath(); g.ellipse(13, -10.5, 3.4, 2.2, -.6, 0, TAU); g.fill();
  g.strokeStyle = '#6a4026'; g.lineWidth = .9; g.beginPath(); g.moveTo(12, -12.5); g.lineTo(10.5, -17.5); g.lineTo(8, -19); g.moveTo(10.8, -16.5); g.lineTo(12.5, -19.5); g.moveTo(14, -12.5); g.lineTo(16, -17); g.lineTo(18.5, -18); g.stroke();
  g.fillStyle = '#f3e6d0'; g.beginPath(); g.ellipse(-9, -1.5, 1.4, 1.1, 0, 0, TAU); g.fill();
  g.restore();
}

/* ---------- 笔：一张笔毛印章（灰度 = 颜料高度），所有笔触共用 ---------- */
function bristleStamp() {
  const w = 128, h = 48, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  // 每根笔毛带的颜料不一样多：几簇笔毛一起，簇和簇之间有沟
  const rows = []; for (let y = 0; y < h; y++) rows.push(.78 + .22 * Math.sin(y * 1.3 + rnd() * .6) + (rnd() - .5) * .16);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = (y / (h - 1)) * 2 - 1;
    // 形状：圆头的长条，收笔处稍窄
    const halfW = 1 - Math.pow(Math.max(0, (u - .82) / .18), 2) * .55 - Math.pow(Math.max(0, (.1 - u) / .1), 2) * .7;
    const inside = Math.abs(v) < halfW;
    if (!inside) continue;
    const edge = Math.abs(v) / Math.max(.05, halfW);                      // 0 中间 → 1 边
    // 高度：中间被笔压薄，两边挤出脊；收笔处颜料堆起来
    let hgt = .5 + .22 * edge * edge + .22 * smooth((u - .7) / .25) * (1 - smooth((u - .96) / .04)) - .2 * smooth((.1 - u) / .1);
    hgt *= rows[y];
    const a = clamp((1 - edge) * 6, 0, 1);
    const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = clamp(hgt, 0, 1) * 255; d[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* ---------- 画：返回颜色画布和高度画布；分帧做，不卡 ---------- */
export async function paint(W, H, { draw = drawFrameScene, scale = W / 400, onProgress } = {}) {
  seed = 20261225;
  const ref = document.createElement('canvas'); ref.width = W; ref.height = H;
  const rg = ref.getContext('2d'); draw(rg, W, H);
  const refD = rg.getImageData(0, 0, W, H).data;
  const at = (x, y) => { const i = ((clamp(y | 0, 0, H - 1)) * W + clamp(x | 0, 0, W - 1)) * 4; return [refD[i], refD[i + 1], refD[i + 2]]; };
  const lum = (x, y) => { const c = at(x, y); return c[0] * .3 + c[1] * .55 + c[2] * .15; };

  const col = document.createElement('canvas'); col.width = W; col.height = H; const cg = col.getContext('2d');
  const hei = document.createElement('canvas'); hei.width = W; hei.height = H; const hg = hei.getContext('2d');
  hg.fillStyle = '#383838'; hg.fillRect(0, 0, W, H);                      // 底：薄薄一层打底
  cg.drawImage(ref, 0, 0); cg.globalAlpha = .3; cg.fillStyle = '#8a6a44'; cg.fillRect(0, 0, W, H); cg.globalAlpha = 1;   // 暖赭色的底子，笔触缝里透出来
  const stamp = bristleStamp();

  // 笔的方向：沿着底稿的明暗边走（边的切线）；平的地方按区域给：天上横着带一点波，雪坡顺着坡，树往斜下
  const dirAt = (x, y, r) => {
    const s = Math.max(2, r * .6);
    const gx = lum(x + s, y) - lum(x - s, y), gy = lum(x, y + s) - lum(x, y - s), m = Math.hypot(gx, gy);
    const u = x / W, v = y / H;
    let a;
    if (v < .58) a = Math.sin(u * 6 + v * 9) * .35 + Math.sin(v * 23) * .12;               // 天：横向、微微起伏
    else a = -.08 + Math.sin(u * 4 + 1) * .15;                                             // 雪：顺坡
    if (m > 18) { const t = Math.atan2(gy, gx) + Math.PI / 2; const k = Math.min(1, (m - 18) / 40); a = Math.atan2(lerp(Math.sin(a), Math.sin(t), k), lerp(Math.cos(a), Math.cos(t), k)); }
    return a + (rnd() - .5) * .35;
  };
  const stroke = (x, y, r, len) => {
    const a = dirAt(x, y, r), c = at(x, y);
    const j = () => (rnd() - .5) * 12, warmth = (rnd() - .5) * 14;   // 每笔的冷暖不一样：调色板上没调匀
    const cr = clamp(c[0] + j() + warmth, 0, 255) | 0, cgc = clamp(c[1] + j(), 0, 255) | 0, cb = clamp(c[2] + j() - warmth, 0, 255) | 0;
    const L = len * (.7 + rnd() * .6), w = r * (.8 + rnd() * .4);
    // 颜色：圆头长条，再拉几道深浅不一的笔毛色
    cg.save(); cg.translate(x, y); cg.rotate(a);
    cg.fillStyle = `rgb(${cr},${cgc},${cb})`;
    cg.beginPath(); cg.roundRect(-L / 2, -w / 2, L, w, w / 2); cg.fill();
    cg.globalAlpha = .09;
    for (let k = 0; k < 2; k++) { const o = (rnd() - .5) * w * .8, sh = rnd() < .5 ? 255 : 0; cg.fillStyle = `rgb(${sh},${sh},${sh})`; cg.fillRect(-L / 2 + w * .3, o, L - w * .6, Math.max(.6, w * .08)); }
    cg.restore();
    // 高度：同一笔的形状，用笔毛印章；后下的笔盖住先下的（湿颜料叠上去）
    hg.save(); hg.translate(x, y); hg.rotate(a); hg.globalAlpha = 1;
    hg.drawImage(stamp, -L / 2, -w / 2, L, w);
    hg.restore();
  };

  // 三层：大笔铺满 → 中笔 → 小笔只补差得多的地方（Hertzmann 的分层画法）
  const S = scale;
  const layers = [{ r: 28 * S, len: 4.2 }, { r: 15 * S, len: 4.0 }, { r: 8 * S, len: 3.4 }, { r: 4 * S, len: 2.4 }];
  const total = layers.length;
  let li = 0, t0 = performance.now();
  for (const Ly of layers) {
    const step = Ly.r * .9, pts = [];
    let cur = null;
    if (li > 0) cur = cg.getImageData(0, 0, W, H).data;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const px = x + (rnd() - .5) * step, py = y + (rnd() - .5) * step;
      if (cur) {   // 只在和底稿差得多的地方下笔
        const i = ((py | 0) * W + (px | 0)) * 4, c = at(px, py);
        const e = Math.abs(cur[i] - c[0]) + Math.abs(cur[i + 1] - c[1]) + Math.abs(cur[i + 2] - c[2]);
        if (e < (li === 1 ? 30 : li === 2 ? 44 : 95)) continue;   // 最细的一层只补细节：窗、鹿、树的边
      }
      pts.push([px, py]);
    }
    for (let i = pts.length - 1; i > 0; i--) { const k = (rnd() * (i + 1)) | 0; [pts[i], pts[k]] = [pts[k], pts[i]]; }   // 打乱下笔顺序
    for (let i = 0; i < pts.length; i++) {
      stroke(pts[i][0], pts[i][1], Ly.r, Ly.r * Ly.len);
      if (performance.now() - t0 > 10) { onProgress && onProgress((li + i / pts.length) / total); await new Promise(requestAnimationFrame); t0 = performance.now(); }
    }
    li++;
  }
  // 最后几笔亮的：月亮、窗光、星，用厚厚的小点堆上去（光扫过时最先闪）
  const dab = (x, y, r, c) => { cg.fillStyle = c; cg.beginPath(); cg.arc(x, y, r, 0, TAU); cg.fill(); hg.save(); hg.globalAlpha = 1; hg.translate(x, y); hg.rotate(rnd() * TAU); hg.drawImage(stamp, -r * 1.3, -r, r * 2.6, r * 2); hg.restore(); };
  for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H * .45, c = at(x, y); if (c[0] + c[1] + c[2] > 470) dab(x, y, (1.2 + rnd() * 1.6) * S, `rgb(${c[0]},${c[1]},${c[2]})`); }
  // 颜料是软的：高度图轻轻糊一下，脊连成片，不是一粒粒的砂
  const soft = document.createElement('canvas'); soft.width = W; soft.height = H; const sg = soft.getContext('2d');
  sg.filter = `blur(${(1.1 * S).toFixed(2)}px)`; sg.drawImage(hei, 0, 0);
  onProgress && onProgress(1);
  return { col, hei: soft };
}
