// 配乐试听：A「自然神明」与 B「宇宙神迹」，同一时间线，可以在同一时刻无缝切换对比。入口：/music-ab.html
import cueA from '../tree/cue-A.json';
import cueB from '../tree/cue-B.json';
import cueC from '../tree/cue-C.json';
const URLS = { A: new URL('../tree/godcue-A.wav', import.meta.url), B: new URL('../tree/godcue-B.wav', import.meta.url), C: new URL('../tree/godcue-C.wav', import.meta.url) };
const CUE = { A: cueA, B: cueB, C: cueC };
const NAMES = { A: 'A 自然神明', B: 'B 宇宙神迹', C: 'C 混合' };
const SEC_NOTE = {
  寂: '只有动机的碎片（开头三个音），说了一半就停', 来: '五团火出发，各有一个小音色；动机向上"问"；最后被吞没',
  醒: '"Round yon…"一句每 4 小节往上移；三次大心跳（13 / 19 / 24 小节）', 止: '全休止，连混响一起切断；最后一次吸气',
  显: '重击；主题第一次完整出现（高八度）；冲到最高音 G5', 慈: '打击乐全部消失；独奏 / 人声唱最后一句；和弦减成一个音；空间从雪原缩回房间',
  归: '八音盒，近、干、轻', 终: '',
};

const ui = document.getElementById('app');
ui.innerHTML = `
  <h1>大树 · 神迹 · 配乐原型</h1>
  <p class="sub">三版共用同一条时间线（约 2 分 20 秒，从门打开那一刻开始）。播放中点 C / A / B 会在同一时刻切换，方便直接对比。</p>
  <div class="row"><button id="play">▶ 播放</button><button data-v="C" class="v on">C 混合</button><button data-v="A" class="v">A 自然神明</button><button data-v="B" class="v">B 宇宙神迹</button><span id="time">0:00</span></div>
  <canvas id="wave"></canvas>
  <div id="secs"></div>
  <div class="now" id="now"></div>
  <p class="note">耳机和手机外放都请听一遍：低音在手机上主要靠泛音被"听见"。<br>合唱是用弦乐、木管和管风琴经共振峰滤波模拟的（没有找到许可合适的合唱采样），八音盒用钟琴和手钟近似。</p>`;

let ctx, bufs = {}, cur = 'C', src = null, gain = null, playing = false, t0 = 0, offset = 0;
const canvas = document.getElementById('wave'), g = canvas.getContext('2d');
async function load() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  for (const v of ['C', 'A', 'B']) { const ab = await (await fetch(URLS[v])).arrayBuffer(); bufs[v] = await ctx.decodeAudioData(ab); }
  draw();
}
const pos = () => playing ? ctx.currentTime - t0 : offset;
function start(at) {
  if (src) { src.onended = null; src.stop(); }
  src = ctx.createBufferSource(); src.buffer = bufs[cur]; gain = ctx.createGain(); src.connect(gain); gain.connect(ctx.destination);
  const when = ctx.currentTime + .03; src.start(when, Math.max(0, at)); t0 = when - at; playing = true;
  src.onended = () => { if (pos() >= bufs[cur].duration - .1) { playing = false; offset = 0; btn.textContent = '▶ 播放'; } };
}
const btn = document.getElementById('play');
btn.onclick = async () => {
  if (!ctx) { btn.textContent = '载入中…'; await load(); }
  await ctx.resume();
  if (playing) { offset = pos(); src.onended = null; src.stop(); playing = false; btn.textContent = '▶ 播放'; }
  else { start(offset); btn.textContent = '❚❚ 暂停'; }
};
document.querySelectorAll('.v').forEach(b => b.onclick = () => {
  cur = b.dataset.v; document.querySelectorAll('.v').forEach(x => x.classList.toggle('on', x === b));
  if (playing) start(pos()); draw();
});
canvas.onclick = e => { if (!bufs.A) return; const r = canvas.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * bufs[cur].duration; offset = t; if (playing) start(t); };

const secDiv = document.getElementById('secs');
secDiv.innerHTML = Object.entries(cueA.sections).filter(([k]) => k !== '终').map(([k, v]) => `<button class="sec" data-t="${v}"><b>${k}</b> ${fmt(v)}<small>${SEC_NOTE[k]}</small></button>`).join('');
secDiv.querySelectorAll('.sec').forEach(b => b.onclick = async () => { if (!ctx) { btn.textContent = '载入中…'; await load(); } await ctx.resume(); offset = Math.max(0, +b.dataset.t - 1.5); start(offset); btn.textContent = '❚❚ 暂停'; });
function fmt(t) { return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }

function draw() {
  const W = canvas.width = canvas.clientWidth * devicePixelRatio, H = canvas.height = canvas.clientHeight * devicePixelRatio;
  g.clearRect(0, 0, W, H);
  const C = CUE[cur], dur = bufs[cur] ? bufs[cur].duration : C.end + 7;
  const X = t => t / dur * W;
  // 段落底色
  const sec = Object.entries(C.sections);
  sec.forEach(([k, v], i) => { if (i === sec.length - 1) return; g.fillStyle = i % 2 ? 'rgba(255,220,170,.05)' : 'rgba(255,220,170,.1)'; g.fillRect(X(v), 0, X(sec[i + 1][1]) - X(v), H); g.fillStyle = 'rgba(255,230,200,.7)'; g.font = `${12 * devicePixelRatio}px system-ui`; g.fillText(k, X(v) + 4, 14 * devicePixelRatio); });
  // 响度包络
  if (bufs[cur]) {
    const d0 = bufs[cur].getChannelData(0), n = Math.floor(W), step = Math.floor(d0.length / n);
    g.fillStyle = ({ A: 'rgba(255,190,110,.75)', B: 'rgba(150,180,255,.75)', C: 'rgba(230,180,240,.75)' })[cur];
    for (let x = 0; x < n; x++) { let s = 0; for (let i = x * step; i < (x + 1) * step; i += 16) s += d0[i] * d0[i]; const r = Math.sqrt(s / (step / 16)); const h = Math.min(1, r * 3.2) * (H * .7); g.fillRect(x, H * .6 - h / 2, 1, h); }
  }
  // 事件
  const mark = (t, col, label) => { g.strokeStyle = col; g.lineWidth = 1.5 * devicePixelRatio; g.beginPath(); g.moveTo(X(t), H * .2); g.lineTo(X(t), H); g.stroke(); g.fillStyle = col; g.fillText(label, X(t) + 3, H - 6 * devicePixelRatio); };
  C.big.forEach(b => mark(b.sound, '#ffb060', '心跳' + b.k));
  mark(C.strike, '#ff7050', '重击'); mark(C.peak, '#ffe08a', 'G5'); mark(C.flameLeaves, '#fff', '火离开');
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(X(C.stillFrom), 0, X(C.stillTo) - X(C.stillFrom), H);
  // 播放头
  g.fillStyle = '#fff'; g.fillRect(X(pos()), 0, 2 * devicePixelRatio, H);
}
const nowDiv = document.getElementById('now'), timeEl = document.getElementById('time');
(function tick() {
  if (bufs.A) { draw(); const t = pos(); timeEl.textContent = `${fmt(t)} · ${NAMES[cur]}`; const s = Object.entries(CUE[cur].sections).filter(([, v]) => v <= t).pop(); nowDiv.textContent = s ? `${s[0]}：${SEC_NOTE[s[0]]}` : ''; }
  requestAnimationFrame(tick);
})();
addEventListener('resize', () => bufs.A && draw());
