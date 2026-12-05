// 霜花：程序生成一次，画在透明画布上（白色 + 透明度）。
// 从窗框、窗台、拱沿往里长，像真窗上的冰羽：主干带两侧 60° 的细羽，羽上再分细羽。
// 中间留得薄，边缘厚——人站在窗前呵气的地方总是先化的。
export const FROST_RECT = { x: 40, y: 56, w: 310, h: 570 };
const RES = 1.5;

export function makeFrost(seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const c = document.createElement('canvas');
  c.width = Math.round(FROST_RECT.w * RES); c.height = Math.round(FROST_RECT.h * RES);
  const g = c.getContext('2d');
  g.scale(RES, RES); g.translate(-FROST_RECT.x, -FROST_RECT.y);

  // 1. 一层雾：边缘厚、中间薄，带一点不均匀的斑
  const cx = 195, cy = 330;
  for (let i = 0; i < 900; i++) {
    const x = 40 + rnd() * 310, y = 56 + rnd() * 570;
    const d = Math.hypot((x - cx) / 155, (y - cy) / 300);
    const a = Math.min(.06, .004 + Math.pow(d, 3) * .05) * (.5 + rnd());
    const r = 10 + rnd() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(222,232,242,${a.toFixed(3)})`); gr.addColorStop(1, 'rgba(222,232,242,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 2. 冰羽
  g.lineCap = 'round';
  function feather(x, y, ang, len, w, depth) {
    const steps = Math.max(3, Math.round(len / 4));
    let px = x, py = y, a = ang;
    const bend = (rnd() - .5) * .14;
    g.strokeStyle = `rgba(236,243,250,${(.14 + .2 * (depth / 3)).toFixed(3)})`;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(px, py);
    const pts = [];
    for (let i = 1; i <= steps; i++) {
      a += bend + (rnd() - .5) * .06;
      px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps;
      g.lineTo(px, py); pts.push([px, py, a]);
    }
    g.stroke();
    if (depth <= 0) return;
    // 两侧细羽：60°，越往梢越短，左右交错
    pts.forEach(([bx, by, ba], i) => {
      if (i % 2 || i > pts.length - 2) return;
      const f = 1 - i / pts.length, side = (i / 2) % 2 ? 1 : -1;
      const L = len * .42 * f * (.7 + rnd() * .5);
      if (L < 3) return;
      feather(bx, by, ba + side * 1.05, L, w * .62, depth - 1);
      if (rnd() < .7) feather(bx, by, ba - side * 1.05, L * .85, w * .62, depth - 1);
    });
  }
  // 种子：沿两侧窗框、窗台、拱沿，朝窗心长
  const seeds = [];
  for (let y = 240; y < 610; y += 26 + rnd() * 22) { seeds.push([42, y, 0]); seeds.push([348, y + rnd() * 10, Math.PI]); }
  for (let x = 50; x < 345; x += 30 + rnd() * 26) seeds.push([x, 620, -Math.PI / 2]);
  for (let a = 192; a < 350; a += 11 + rnd() * 9) {
    const r = a * Math.PI / 180;
    seeds.push([195 + Math.cos(r) * 152, 215 + Math.sin(r) * 152, r + Math.PI]);
  }
  seeds.forEach(([x, y, a]) => feather(x, y, a + (rnd() - .5) * 1.1, 26 + rnd() * 44, 1.1, 3));
  return c;
}
