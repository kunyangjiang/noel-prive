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
import { level4b } from './l4b.js';

const LEVELS = [
  ['1 窗台', level1], ['2 热的机器', level2], ['3 它们的天空', level3],
  ['4 倾斜', level4], ['5 穹顶之下', level5], ['6 归来', level6],
];
// ?gb&l4b：只玩重新设计的玻璃球四段原型（一场雪的来回、吊篮升降台、浮木、雪球撞枯树）
import { level4c } from './l4c.js';
if (new URLSearchParams(location.search).has('l4c')) LEVELS.splice(0, LEVELS.length, ['玻璃球·配重吊桥', level4c]);
if (new URLSearchParams(location.search).has('l4b')) LEVELS.splice(0, LEVELS.length, ['玻璃球新段', level4b]);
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
  // 右上角的灯泡：点一下看一条提示，再点看更直接的一条
  const BULB = [W - 24, 26], PT = [W - 62, 24];
  let tipKey = '', tipN = 0, tipText = '', tipA = 0, tipHold = 0;
  function tapBulb() {
    const list = lv.tips ? lv.tips() : [];
    if (!list.length) return;
    if (list[0] !== tipKey) { tipKey = list[0]; tipN = 0; }
    if (tipHold > 0 && tipN >= list.length) { tipHold = 0; return; }     // 已经是最后一条，再点就收起
    tipN = Math.min(tipN + 1, list.length);
    tipText = list[tipN - 1]; tipHold = 10;
    log.bulb(tipN, tipText);
    if (lv.onTip) lv.onTip(tipN);
  }
  function wrap(text, maxW) {
    const lines = []; let line = '';
    for (const ch of text) { if (g.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch; }
    if (line) lines.push(line);
    return lines;
  }
  let endT = -1;                         // ≥0：全部玩完，计时；END_AFTER 秒后淡入结束画面
  const END_AFTER = 12, REPLAY = [W / 2, 520];
  function start(i, retry = false) {
    endT = -1;
    idx = i; hintN = 0; tipHold = 0; tipKey = '';
    const [name, make] = LEVELS[i];
    if (retry) log.retry(); else log.begin(i + 1, name);
    lv = make({ audio, log, done: () => next() });
    window.__gb.lv = lv;
  }
  function next() {
    log.finish(); log.save();
    if (idx + 1 >= LEVELS.length) { endT = 0; return; }       // 最后一关：先让人在霜上画一会儿，再出结束画面
    pending = idx + 1; fadeDir = 1;
  }
  start(idx);

  // 重来按钮（左上角的小圆环，不是文字）
  const RESET = [24, 24];
  cv.addEventListener('pointerdown', e => {
    audio.unlock();
    const [x, y] = toD(e);
    if (endT > END_AFTER + .6) {
      if (Math.abs(x - REPLAY[0]) < 90 && Math.abs(y - REPLAY[1]) < 24) { start(0); fade = 1; fadeDir = -1; return; }
      if (PLAYTEST && Math.abs(x - REPLAY[0]) < 90 && Math.abs(y - REPLAY[1] - 60) < 24) { showSummary(log); return; }
      return;
    }
    if (Math.hypot(x - RESET[0], y - RESET[1]) < 22) { start(idx, true); return; }
    if (Math.hypot(x - BULB[0], y - BULB[1]) < 22) { tapBulb(); return; }
    // 灰盒方便测试：点顶部的关卡小点，直接跳到那一关
    if (y < 44) { const i = Math.round((x - W / 2) / 14 + 2.5); if (i >= 0 && i < LEVELS.length && Math.abs(x - (W / 2 + (i - 2.5) * 14)) < 7) { log.save(); start(i); fade = 1; fadeDir = -1; return; } }
    if (PLAYTEST && Math.hypot(x - PT[0], y - PT[1]) < 16) { showSummary(log); return; }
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
    if (endT >= 0) { endT += dt; hintN = 0; }
    if (operable && endT < 0 && hintN < HINT_AT.length && log.sinceState > HINT_AT[hintN]) {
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
    if (PLAYTEST) { g.fillStyle = '#9aa3b0'; [-5, 0, 5].forEach(o => g.fillRect(PT[0] - 8, PT[1] + o - .8, 16, 1.6)); }
    g.globalAlpha = 1;
    // 灯泡：卡住一阵子（出现过世界线索）后会亮起来
    const hasTips = lv.tips && lv.tips().length;
    if (hasTips) {
      const [bx, by] = BULB, on = hintN >= 1 || tipHold > 0;
      const glowA = on ? .35 + .2 * Math.sin(t * 3) : 0;
      if (glowA) { const gr = g.createRadialGradient(bx, by, 0, bx, by, 22); gr.addColorStop(0, `rgba(255,220,140,${glowA})`); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.fillRect(bx - 22, by - 22, 44, 44); }
      g.globalAlpha = on ? .95 : .55;
      g.lineWidth = 1.6; g.strokeStyle = on ? '#ffd98a' : '#9aa3b0';
      g.beginPath(); g.arc(bx, by - 3, 7, Math.PI * .8, Math.PI * 2.2); g.lineTo(bx + 3.5, by + 6); g.lineTo(bx - 3.5, by + 6); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(bx - 3, by + 9); g.lineTo(bx + 3, by + 9); g.stroke();
      g.globalAlpha = 1;
    }
    tipHold = Math.max(0, tipHold - dt); tipA = Math.max(0, Math.min(1, tipA + (tipHold > 0 ? dt * 4 : -dt * 3)));
    if (tipA > 0 && tipText) {
      g.font = '15px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      const lines = wrap(tipText, W - 64), lh = 22, bh = lines.length * lh + 22, by = 58;
      g.globalAlpha = tipA;
      g.fillStyle = 'rgba(14,18,26,.9)'; g.strokeStyle = 'rgba(255,217,138,.5)'; g.lineWidth = 1;
      g.beginPath(); g.roundRect ? g.roundRect(18, by, W - 36, bh, 10) : g.rect(18, by, W - 36, bh); g.fill(); g.stroke();
      g.fillStyle = '#ece6da'; lines.forEach((l, i) => g.fillText(l, 32, by + 11 + i * lh));
      g.globalAlpha = 1; g.textBaseline = 'alphabetic';
    }
    if (fade > 0) { g.fillStyle = `rgba(6,8,12,${fade})`; g.fillRect(0, 0, W, H); }
    // 结束画面（灰盒用的占位：正式版的结尾另行设计）
    if (endT > END_AFTER) {
      const a = Math.min(1, (endT - END_AFTER) / 1.5);
      g.fillStyle = `rgba(6,8,12,${a * .82})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ece6da'; g.font = '20px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; g.fillText('灰盒到这里结束', W / 2, 400);
      g.fillStyle = '#9aa3b0'; g.font = '13px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; g.fillText('正式版的结尾还没有做', W / 2, 432);
      const btn = (y, label) => { g.strokeStyle = 'rgba(255,217,138,.6)'; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(REPLAY[0] - 80, y - 20, 160, 40, 20) : g.rect(REPLAY[0] - 80, y - 20, 160, 40); g.stroke(); g.fillStyle = '#ece6da'; g.font = '15px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; g.fillText(label, REPLAY[0], y + 1); };
      btn(REPLAY[1], '从第一关再玩');
      if (PLAYTEST) btn(REPLAY[1] + 60, '查看试玩记录');
      g.globalAlpha = 1; g.textBaseline = 'alphabetic';
    }
  }
  requestAnimationFrame(frame);
}
