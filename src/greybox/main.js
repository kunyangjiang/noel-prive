// 灰盒入口：?gb（可加 &level=1..6 直接进某关；&playtest 显示试玩记录按钮）
// 灰盒只验证玩法：简单形状、占位颜色，但输入与世界状态的因果是真实的。
import { createAudio } from '../audio.js';
import { createLog, showSummary } from './log.js';
import { W, H, circle } from './kit.js';
import { level1 } from './l1.js';
import { level2 } from './l2.js';
import { level3 } from './l3.js';
import { level4 } from './l4.js';
import { level5 } from './l5.js';
import { level6 } from './l6.js';

const LEVELS = [
  ['1 窗台', level1], ['2 热的机器', level2], ['3 它们的天空', level3],
  ['4 倾斜', level4], ['5 穹顶之下', level5], ['6 归来', level6],
];
const HINT_AT = [30, 55, 85];        // 多久没有进展就给第 n 级非文字线索（秒）

export function startGreybox() {
  const q = new URLSearchParams(location.search);
  const PLAYTEST = q.has('playtest');
  document.getElementById('stage').style.display = 'none';
  document.body.style.background = '#06080c';
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;touch-action:none;display:block';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  const audio = createAudio();
  const log = createLog();
  window.__gb = { log };

  let scale = 1, ox = 0, oy = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    scale = Math.min(innerWidth / W, innerHeight / H);
    ox = (innerWidth - W * scale) / 2; oy = (innerHeight - H * scale) / 2;
  }
  resize(); addEventListener('resize', resize);
  const toD = e => [(e.clientX - ox) / scale, (e.clientY - oy) / scale];

  let idx = Math.max(0, Math.min(LEVELS.length - 1, (+q.get('level') || 1) - 1));
  let lv = null, fade = 1, fadeDir = -1, pending = null, down = false, hintN = 0;
  function start(i, retry = false) {
    idx = i; hintN = 0;
    const [name, make] = LEVELS[i];
    if (retry) log.retry(); else log.begin(i + 1, name);
    lv = make({ audio, log, done: () => next() });
    window.__gb.lv = lv;
  }
  function next() {
    log.finish(); log.save();
    if (idx + 1 >= LEVELS.length) { if (PLAYTEST) setTimeout(() => showSummary(log), 1500); return; }
    pending = idx + 1; fadeDir = 1;
  }
  start(idx);

  // 重来按钮（左上角的小圆环，不是文字）
  const RESET = [24, 24];
  cv.addEventListener('pointerdown', e => {
    audio.unlock();
    const [x, y] = toD(e);
    if (Math.hypot(x - RESET[0], y - RESET[1]) < 22) { start(idx, true); return; }
    if (PLAYTEST && Math.hypot(x - (W - 24), y - 24) < 22) { showSummary(log); return; }
    cv.setPointerCapture(e.pointerId); down = true;
    if (fade < .5 && lv.down) lv.down(x, y);
  });
  cv.addEventListener('pointermove', e => { const [x, y] = toD(e); if (lv.move) lv.move(x, y, down); });
  const up = e => { if (!down) return; down = false; const [x, y] = toD(e); if (lv.up) lv.up(x, y); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  let last = performance.now();
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000); last = ms;
    const t = ms / 1000;
    // 关卡切换：淡出 → 换关 → 淡入（计入过场）
    if (fadeDir) {
      fade += fadeDir * dt / .7;
      if (fade >= 1) { fade = 1; if (pending !== null) { start(pending); pending = null; } fadeDir = -1; }
      if (fade <= 0) { fade = 0; fadeDir = 0; }
    }
    const operable = !fadeDir && lv.operable !== false;
    log.tick(dt, { down, operable });
    lv.update(dt, t);
    // 非文字线索：长时间没有任何进展时，世界自己“动一下”
    if (operable && hintN < HINT_AT.length && log.sinceState > HINT_AT[hintN]) {
      hintN++; log.hint(hintN); if (lv.hint) lv.hint(hintN);
    }
    if (log.sinceState < 1) hintN = 0;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#06080c'; g.fillRect(0, 0, innerWidth, innerHeight);
    g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    lv.draw(g, t);
    g.restore();
    // 界面：重来、关卡点
    g.globalAlpha = .55;
    circle(g, RESET[0], RESET[1], 9, null, '#9aa3b0', 1.6);
    g.beginPath(); g.moveTo(RESET[0] + 9, RESET[1] - 4); g.lineTo(RESET[0] + 9, RESET[1] + 1); g.lineTo(RESET[0] + 4, RESET[1]); g.strokeStyle = '#9aa3b0'; g.stroke();
    LEVELS.forEach((_, i) => circle(g, W / 2 + (i - 2.5) * 14, 22, i === idx ? 3.2 : 2.2, i <= idx ? '#d8b56a' : '#4a5260'));
    if (PLAYTEST) { g.fillStyle = '#9aa3b0'; [-5, 0, 5].forEach(o => g.fillRect(W - 32, 24 + o - .8, 16, 1.6)); }
    g.globalAlpha = 1;
    if (fade > 0) { g.fillStyle = `rgba(6,8,12,${fade})`; g.fillRect(0, 0, W, H); }
  }
  requestAnimationFrame(frame);
}
