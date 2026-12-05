// 诊断页：把"声音能否启动 / 静音键 / 真实音效 / 震动"拆开逐项测试。
import { createAudio } from './audio.js';
import { createHaptics, switchTick, switchTickLegacy } from './haptics.js';

const logEl = document.getElementById('log');
const log = (...a) => { logEl.textContent += a.join(' ') + '\n'; };
addEventListener('error', e => log('报错:', e.message, `${e.filename || ''}:${e.lineno || ''}`));
addEventListener('unhandledrejection', e => log('Promise 报错:', e.reason && (e.reason.message || e.reason)));

const AC = window.AudioContext || window.webkitAudioContext;
const env = () => [
  `UA: ${navigator.userAgent}`,
  `AudioContext: ${AC ? '有' : '无'}`,
  `audioSession: ${navigator.audioSession ? 'type=' + navigator.audioSession.type : '无'}`,
  `navigator.vibrate: ${typeof navigator.vibrate === 'function' ? '有' : '无'}`,
  `开关(switch)支持: ${'switch' in HTMLInputElement.prototype ? '有' : '未知/无'}`,
].join('\n');
const refreshEnv = () => { document.getElementById('env').textContent = env(); };
refreshEnv();

const haptics = createHaptics();
let real = null;          // 网站实际用的声音模块
const getReal = () => { if (!real) real = createAudio(); real.unlock(); return real; };

// 一段测试音：柔和的 440Hz，0.6 秒
async function tone(ctx) {
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) { log('resume 失败:', e.message); } }
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.frequency.value = 440;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + .65);
  return ctx.state;
}

const tests = [
  ['1 基础测试音（不处理静音键）', async () => {
    const ctx = new AC(); const s = await tone(ctx);
    setTimeout(() => ctx.close(), 1000);
    return `状态 ${s}。静音键关着应该有声，开着可能无声`;
  }],
  ['2 设为"播放类"后的测试音', async () => {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const ctx = new AC(); const s = await tone(ctx);
    setTimeout(() => ctx.close(), 1000);
    refreshEnv();
    return `状态 ${s}，session=${navigator.audioSession ? navigator.audioSession.type : '无'}`;
  }],
  ['3 网站真实代码：点灯笼声', async () => { const a = getReal(); a.ignite(); return a.state; }],
  ['4 网站真实代码：点蜡烛声', async () => { const a = getReal(); a.wick(1); return a.state; }],
  ['5 网站真实代码：草编星', async () => { const a = getReal(); a.wick(.45); a.pluck(2, .7, .04); return a.state; }],
  ['6 网站真实代码：背景和声 开', async () => { const a = getReal(); a.setLevel(3); return a.state + '（约 3 秒内渐强）'; }],
  ['7 背景和声 关', async () => { const a = getReal(); a.setLevel(0); return a.state; }],
];

// 震动测试：两种写法 × 三种时机。
// 注意：按钮用的是 click（手指抬起后才触发）；另有一组用 touchstart（手指刚碰到）。
const hTests = [
  ['8 震动·标准写法·点击时', () => switchTick()],
  ['9 震动·旧写法·点击时', () => switchTickLegacy()],
  ['10 震动·标准写法·延迟 0.5 秒', () => setTimeout(switchTick, 500)],
  ['11 震动·安卓 vibrate', () => { navigator.vibrate ? navigator.vibrate([22, 60, 9]) : null; }],
];

const box = document.getElementById('tests');
tests.forEach(([name, fn]) => {
  const row = document.createElement('div'); row.className = 'row';
  const b = document.createElement('button'); b.textContent = name;
  const r = document.createElement('span'); r.className = 'res'; r.textContent = '—';
  b.addEventListener('click', async () => {
    try { r.textContent = await fn(); } catch (e) { r.textContent = '出错: ' + e.message; log(name, '出错:', e.message); }
  });
  row.append(b, r); box.appendChild(row);
});
hTests.forEach(([name, fn]) => {
  const row = document.createElement('div'); row.className = 'row';
  const b = document.createElement('button'); b.textContent = name;
  const r = document.createElement('span'); r.className = 'res'; r.textContent = '—';
  b.addEventListener('click', () => { try { fn(); r.textContent = '已触发'; } catch (e) { r.textContent = '出错: ' + e.message; } });
  row.append(b, r); box.appendChild(row);
});
// 12：手指刚按下（touchstart）时触发，不等抬起
{
  const row = document.createElement('div'); row.className = 'row';
  const b = document.createElement('button'); b.textContent = '12 震动·标准写法·手指按下瞬间';
  const r = document.createElement('span'); r.className = 'res'; r.textContent = '—';
  b.addEventListener('touchstart', () => { switchTick(); r.textContent = '已触发（按下）'; }, { passive: true });
  row.append(b, r); box.appendChild(row);
}
// 13：在拖动中触发（模拟拖着灯笼碰到蜡烛）：在这块区域里按住滑动，每滑过一段距离震一下
{
  const pad = document.createElement('div');
  pad.textContent = '13 在这里按住手指来回滑动（每滑过约 60px 震一下）';
  pad.style.cssText = 'margin:10px 0;padding:28px 10px;border:1px dashed #c9a24e;border-radius:8px;color:#e3c77c;touch-action:none;text-align:center';
  let lastX = null, n = 0;
  pad.addEventListener('pointerdown', e => { lastX = e.clientX; });
  pad.addEventListener('pointermove', e => {
    if (lastX === null) return;
    if (Math.abs(e.clientX - lastX) > 60) { lastX = e.clientX; switchTick(); pad.textContent = `13 拖动中已触发 ${++n} 次`; }
  });
  pad.addEventListener('pointerup', () => { lastX = null; });
  box.appendChild(pad);
}
document.getElementById('env').textContent += `\n震动方式: ${haptics.mode}`;
