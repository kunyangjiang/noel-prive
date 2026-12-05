// 余光图：一张低分辨率的灰度画布，记录"火到过哪里"。
// 每次有东西被点亮、火星走过，就在这里叠一团柔光；合成时加到光量里，永不消退。
// 两个通道：R = 余光（火到过哪里），G = 融霜（热停留过哪里）
const RECT = { x: 40, y: 56, w: 310, h: 700 };   // 窗的范围（设计坐标）
const RES = 0.5;                                 // 每设计单位 0.5 像素：模糊本来就是想要的
const CAP = 0.62;                                // 余光上限：再亮就会把画面照平

export function createKindle(comp) {
  const c = document.createElement('canvas');
  c.width = Math.round(RECT.w * RES); c.height = Math.round(RECT.h * RES);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  comp.setKindleRect(RECT.x, RECT.y, RECT.w, RECT.h);
  comp.setLayer(3, c);
  let dirty = false;

  // 余光（R 通道）：叠加一团光；'lighten' 让同一处反复经过不会无限变亮
  function paint(x, y, r, a) {
    const px = (x - RECT.x) * RES, py = (y - RECT.y) * RES, pr = r * RES;
    const v = Math.round(255 * Math.min(CAP, a));
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g.addColorStop(0, `rgb(${v},0,0)`);
    g.addColorStop(.45, `rgba(${v},0,0,.55)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighten';
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    dirty = true;
  }
  // 融霜（G 通道）：热停留越久化得越多，所以用累加（'lighter'），到 255 自然封顶
  function melt(x, y, r, amount) {
    const px = (x - RECT.x) * RES, py = (y - RECT.y) * RES, pr = r * RES;
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    const a = Math.min(1, amount).toFixed(4);
    g.addColorStop(0, `rgba(0,255,0,${a})`);
    g.addColorStop(.6, `rgba(0,255,0,${(amount * .45).toFixed(4)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    dirty = true;
  }
  return {
    paint, melt,
    /** 某一点的余光（0..1），给动态层里的东西算明暗 */
    at(x, y) {
      const px = Math.round((x - RECT.x) * RES), py = Math.round((y - RECT.y) * RES);
      if (px < 0 || py < 0 || px >= c.width || py >= c.height) return 0;
      return ctx.getImageData(px, py, 1, 1).data[0] / 255;
    },
    flush() { if (dirty) { comp.setLayer(3, c); dirty = false; } },
  };
}
