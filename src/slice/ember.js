// 每一关过关的那一下：灯笼里分出一小团火，飞到这一关最后亮起来的东西上，停在那儿亮着，直到这一关收走。
// 业主（2026-12-08，"继续这些"）：一路带着的光，最后要看得见地回来——大树前五个小布景各升起一团火，颜色和这里一一对应
// （纸偏奶油、影偏深琥珀、雪偏冷白、毡偏玫瑰、玻璃偏金，和 godanim.js 的 FCOL 同一组），玩家到时候认得出来。
// 画在页面最上面一层透明画布上（不进各关的 WebGL 场景）：起点、终点每帧由调用的一关按自己的镜头投到屏幕上给出。
const COL = { paper: [255, 194, 117], shadow: [255, 128, 51], snow: [230, 224, 242], felt: [255, 143, 107], glass: [255, 184, 77] };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// kind：哪一关的颜色；from()/to()：当前这一帧的屏幕坐标 [x, y]（CSS 像素），拿不到时返回 null；fly：飞多久（秒）
export function leaveEmber({ kind = 'paper', from, to, fly = 1.3, delay = 0 }) {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
  document.body.appendChild(cv);
  const g = cv.getContext('2d'), c = COL[kind] || COL.paper;
  let t = -delay, start = null, alpha = 1, fadeT = 0, fadeD = 0, dead = false;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return d; };
  function draw(x, y, s, a, tt) {
    const fl = 1 + .08 * Math.sin(tt * 17) + .05 * Math.sin(tt * 7.3 + 1);
    // 一圈暖光
    let r = 48 * s * fl, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${.85 * a})`); gr.addColorStop(.3, `rgba(${c[0]},${c[1]},${c[2]},${.32 * a})`); gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    // 火苗：水滴形，尖朝上，轻轻地颤
    const h = 17 * s * fl, w = 6.2 * s, lean = Math.sin(tt * 3.1) * .9 * s;
    g.beginPath(); g.moveTo(x + lean, y - h); g.bezierCurveTo(x + w * 1.1, y - h * .35, x + w, y + w * .9, x, y + w); g.bezierCurveTo(x - w, y + w * .9, x - w * 1.1, y - h * .35, x + lean, y - h); g.closePath();
    gr = g.createLinearGradient(x, y - h, x, y + w);
    gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${.5 * a})`); gr.addColorStop(.6, `rgba(255,236,205,${.95 * a})`); gr.addColorStop(1, `rgba(255,250,236,${a})`);
    g.fillStyle = gr; g.fill();
  }
  return {
    update(dt) {
      if (dead) return;
      t += dt;
      const d = size(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(d, 0, 0, d, 0, 0);
      g.globalCompositeOperation = 'lighter';
      if (fadeD) { fadeT += dt; alpha = 1 - ease(fadeT / fadeD); if (alpha <= 0) { this.remove(); return; } }
      if (t < 0) return;
      const b = to(); if (!b) return;
      if (!start) { const a0 = from(); if (!a0) return; start = a0.slice(); }
      const u = ease(t / fly), born = ease(t / .35);
      if (u < 1) {
        // 先从灯里往上一提，再划一道弧落下去（弧顶在两点上方）
        const mx = (start[0] + b[0]) / 2, my = Math.min(start[1], b[1]) - Math.max(40, Math.abs(b[0] - start[0]) * .35);
        const x = (1 - u) * (1 - u) * start[0] + 2 * (1 - u) * u * mx + u * u * b[0], y = (1 - u) * (1 - u) * start[1] + 2 * (1 - u) * u * my + u * u * b[1];
        draw(x, y, .55 + .25 * born, alpha * born, t);
      } else {
        // 落下了：先亮一下，再安静地亮着
        const k = t - fly, flare = Math.exp(-k * 3) * .6;
        draw(b[0], b[1], .8 + flare, alpha, t);
      }
    },
    fade(sec = .8) { if (!fadeD) fadeD = sec; },
    remove() { dead = true; cv.remove(); },
  };
}

// three.js 的世界坐标 → 屏幕坐标（CSS 像素）；在镜头背后返回 null
export function toScreen(v, camera, tmp) {
  tmp.copy(v).project(camera);
  if (tmp.z > 1) return null;
  return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight];
}
