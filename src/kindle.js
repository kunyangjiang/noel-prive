// 余光图：一张低分辨率的灰度画布，记录"火到过哪里"。
// 每次有东西被点亮、火星走过，就在这里叠一团柔光；合成时加到光量里，永不消退。
const RECT = { x: 40, y: 56, w: 310, h: 700 };   // 窗的范围（设计坐标）
const RES = 0.5;                                 // 每设计单位 0.5 像素：模糊本来就是想要的
const CAP = 0.62;                                // 余光上限：再亮就会把画面照平

export function createKindle(comp) {
  const c = document.createElement('canvas');
  c.width = Math.round(RECT.w * RES); c.height = Math.round(RECT.h * RES);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  comp.setKindleRect(RECT.x, RECT.y, RECT.w, RECT.h);
  comp.setLayer(3, c);
  let dirty = false;

  // 叠加一团光；'lighten' 让同一处反复经过不会无限变亮
  function paint(x, y, r, a) {
    const px = (x - RECT.x) * RES, py = (y - RECT.y) * RES, pr = r * RES;
    const v = Math.round(255 * Math.min(CAP, a));
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g.addColorStop(0, `rgb(${v},${v},${v})`);
    g.addColorStop(.45, `rgba(${v},${v},${v},.55)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighten';
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    dirty = true;
  }
  return {
    paint,
    flush() { if (dirty) { comp.setLayer(3, c); dirty = false; } },
  };
}
