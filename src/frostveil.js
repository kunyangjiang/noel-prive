// 转场用的一层霜：盖满整块玻璃，再从一点化开，露出下一个世界。
// 霜的边永远是"白霜 → 透明"，不会出现透出暗处的黑边。
// cover(u)：0 = 没有霜，1 = 霜从四周长满全屏；melt(u, x, y)：从屏幕上 (x, y) 化开，1 = 全部化掉。

let texUrl = null;
function texture() {
  if (texUrl) return texUrl;
  // 静态的霜纹：两层噪声（细的冰晶 + 大块的厚薄），只生成一次
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <filter id="a" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 .92  0 0 0 0 .95  0 0 0 0 1  0 0 0 1.6 -.55"/>
    </filter>
    <filter id="b" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="4" seed="9" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 .86  0 0 0 0 .91  0 0 0 0 .98  0 0 0 1.3 -.2"/>
    </filter>
    <filter id="c" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="turbulence" baseFrequency=".035 .14" numOctaves="2" seed="2" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.2 -1.25"/>
    </filter>
    <rect width="512" height="512" filter="url(#b)"/>
    <rect width="512" height="512" filter="url(#c)" opacity=".55"/>
    <rect width="512" height="512" filter="url(#a)" opacity=".8"/>
  </svg>`;
  texUrl = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  return texUrl;
}

const BLOBS = (() => {
  let k = 11; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 13 }, (_, i) => ({ a: i / 13 * Math.PI * 2 + (rnd() - .5) * .5, d: .45 + rnd() * .4, r: .32 + rnd() * .3, lag: rnd() * .3, ph: rnd() * 6.28 }));
})();
const diag = () => Math.hypot(innerWidth, innerHeight);

export function createVeil() {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:30;opacity:0;
    background:${texture()} 0 0/512px 512px, radial-gradient(ellipse at 50% 45%, rgba(214,226,240,.78), rgba(190,206,226,.92));`;
  document.body.appendChild(el);
  const setMask = m => { el.style.webkitMaskImage = m; el.style.maskImage = m; };
  return {
    // 霜从屏幕四周往中间长：边上先厚，中间最后合拢
    cover(u) {
      el.style.opacity = u <= 0 ? '0' : '1';
      if (u <= 0) return;
      const D = diag(), r = (1 - u) * D * .62, f = 40 + D * .28 * (1 - u);
      setMask(u >= 1 ? 'none' : `radial-gradient(ellipse at 50% 48%, transparent ${r.toFixed(1)}px, rgba(0,0,0,.6) ${(r + f * .5).toFixed(1)}px, #000 ${(r + f).toFixed(1)}px)`);
      el.style.webkitMaskComposite = el.style.maskComposite = '';
    },
    // 从 (x, y) 化开：中间一块，四周十几块小斑各自长大、连在一起
    melt(u, x, y) {
      el.style.opacity = '1';
      if (u <= 0) { setMask('none'); return; }
      const R = 6 + diag() * 1.05 * u * u, T = performance.now() / 1000, L = [];
      const spot = (sx, sy, r) => { const f = 10 + r * .45; L.push(`radial-gradient(circle at ${sx.toFixed(1)}px ${sy.toFixed(1)}px, transparent ${Math.max(0, r - f * .4).toFixed(1)}px, rgba(0,0,0,.55) ${(r + f * .35).toFixed(1)}px, #000 ${(r + f).toFixed(1)}px)`); };
      spot(x, y, R * .75);
      BLOBS.forEach(b => {
        const g = Math.min(1, Math.max(0, (u - b.lag) / (1 - b.lag) * 1.5 + .2));
        const a = b.a + .1 * Math.sin(T * .7 + b.ph), d = R * b.d * (1 + .05 * Math.sin(T * 1.1 + b.ph));
        spot(x + Math.cos(a) * d, y + Math.sin(a) * d, R * b.r * g);
      });
      setMask(L.join(','));
      el.style.webkitMaskComposite = 'source-in'; el.style.maskComposite = 'intersect';
    },
    remove() { el.remove(); },
  };
}
