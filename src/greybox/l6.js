// 第 6 关 · 归来（简化的结尾）
// 回到房间：你的灯笼是暗的——它的火留在球里，成了它们的太阳。现在照亮房间的是窗台上的雪景球。
// 窗玻璃起了霜，一粒光从球里飘出来，在霜上写下 Merry Christmas。之后你可以用手指在霜上随便写、画。
import { W, H, clamp, glow, poly, circle, drawLantern } from './kit.js';

const GLASS = { x: 70, y: 120, w: 250, h: 300 };
const GLOBE = { x: 195, y: 470, r: 34 };

export function level6({ audio, log, done }) {
  let t0 = null, write = 0, strokes = [], cur = null, finished = false;
  const fc = document.createElement('canvas'); fc.width = GLASS.w; fc.height = GLASS.h;
  const fx = fc.getContext('2d');
  fx.fillStyle = 'rgba(225,232,242,.62)'; fx.fillRect(0, 0, GLASS.w, GLASS.h);
  for (let i = 0; i < 260; i++) { fx.fillStyle = `rgba(255,255,255,${Math.random() * .25})`; fx.fillRect(Math.random() * GLASS.w, Math.random() * GLASS.h, 2, 2); }
  const wipe = (x, y, r) => { fx.save(); fx.globalCompositeOperation = 'destination-out'; const g = fx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); fx.fillStyle = g; fx.beginPath(); fx.arc(x, y, r, 0, Math.PI * 2); fx.fill(); fx.restore(); };
  const inGlass = (x, y) => x > GLASS.x && x < GLASS.x + GLASS.w && y > GLASS.y && y < GLASS.y + GLASS.h;
  let drew = 0;
  function down(x, y) { if (write >= 1 && inGlass(x, y)) { cur = [x, y]; wipe(x - GLASS.x, y - GLASS.y, 7); } }
  function move(x, y, d) {
    if (!d || !cur || !inGlass(x, y)) return;
    const [ax, ay] = cur, L = Math.hypot(x - ax, y - ay);
    for (let s = 0; s <= L; s += 2) wipe(ax + (x - ax) * s / L - GLASS.x, ay + (y - ay) * s / L - GLASS.y, 7);
    cur = [x, y]; drew += L;
    if (drew > 120 && !log._drew) { log._drew = true; log.state('在霜上画了东西'); }
  }
  function up() { cur = null; }

  function update(dt, t) {
    if (t0 === null) t0 = t;
    const e = t - t0;
    if (e > 2.5 && write < 1) { write = Math.min(1, write + dt / 6); if (write >= 1 && !finished) { finished = true; log.state('霜上写好了 Merry Christmas'); audio.swell(); done(); } }
  }

  function draw(g, t) {
    g.fillStyle = '#141a24'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0f141c'; g.fillRect(0, 780, W, H);
    // 窗外夜色
    g.fillStyle = '#0b1424'; g.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
    circle(g, 270, 170, 14, '#dfe6f0');
    // 霜和字
    g.drawImage(fc, GLASS.x, GLASS.y);
    if (write > 0) {
      g.save(); g.beginPath(); g.rect(GLASS.x, GLASS.y, GLASS.w * Math.min(1, write * 1.05), GLASS.h); g.clip();
      g.font = 'italic 34px "Snell Roundhand", "Segoe Script", cursive'; g.textAlign = 'center';
      g.fillStyle = 'rgba(10,18,32,.85)'; g.fillText('Merry', GLASS.x + GLASS.w / 2, GLASS.y + 130); g.fillText('Christmas', GLASS.x + GLASS.w / 2, GLASS.y + 172);
      g.restore();
      if (write < 1) { const px = GLASS.x + 20 + (GLASS.w - 40) * write, py = GLASS.y + (write < .45 ? 120 : 162); glow(g, px, py, 14, 'rgba(255,220,150,A)', .9); }
    }
    g.strokeStyle = '#3a4456'; g.lineWidth = 5; g.strokeRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
    g.fillStyle = '#4a3d30'; g.fillRect(GLASS.x - 14, GLASS.y + GLASS.h, GLASS.w + 28, 12);
    // 雪景球：现在它是房间里的光
    glow(g, GLOBE.x, GLOBE.y, 230, 'rgba(255,205,130,A)', .32 + .04 * Math.sin(t * 2));
    g.fillStyle = '#5b4a38'; g.fillRect(GLOBE.x - 26, GLOBE.y + 26, 52, 12);
    circle(g, GLOBE.x, GLOBE.y, GLOBE.r, 'rgba(40,60,90,.8)', 'rgba(220,235,255,.6)', 1.5);
    poly(g, [[GLOBE.x - 8, GLOBE.y + 22], [GLOBE.x, GLOBE.y - 8], [GLOBE.x + 8, GLOBE.y + 22]], '#3a5a40');
    glow(g, GLOBE.x, GLOBE.y - 10, 14, 'rgba(255,235,170,A)', .9);
    circle(g, GLOBE.x + 18, GLOBE.y - 20, 4, '#ffd890');           // 球里的“太阳”：你的灯笼的火
    // 地上：熄灭的灯笼；猫和鸟靠近球
    drawLantern(g, 120, 760, t, 0);
    g.fillStyle = '#2b2f38'; g.beginPath(); g.ellipse(270, 770, 20, 10, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(285, 758, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a7a66'; g.beginPath(); g.ellipse(GLOBE.x + 46, GLOBE.y + 18, 7, 6, 0, 0, Math.PI * 2); g.fill();
  }

  return { update, draw, down, move, up, tips: () => ['用手指在窗玻璃的霜上随便画。'], get operable() { return write >= 1; } };   // 写字的那几秒算过场
}
