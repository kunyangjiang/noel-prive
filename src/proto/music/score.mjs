// 《平安夜》（Gruber 1818，公有领域）为大树一段重新编的管弦乐。D 大调，6/8。
// 从门打开那一刻算起，48 小节，约 2 分 13 秒。
//   寂  1–6    低音弦乐空五度、风；远处长笛吹第一句
//   来  7–12   双簧管"All is calm"，竖琴琶音；11–12 汇入，光被吞没
//   醒  13–28  圆号把"Round yon…"放慢一倍；定音鼓每小节"咚—哒"；大心跳在 13 / 19 / 24；末尾渐快滚奏
//   止  29     全休止（连混响一起切断），最后只有一次吸气
//   显  30–35  重击＋全奏"Sleep in heavenly peace"（最高音 G5 在 31）；之后不再有鼓；34–35 远处村庄钟声
//   慈  36–42  第二次"Sleep…"（下行），弦乐弱奏；41–42 和弦一层层减掉，收成一个音
//   归  43–48  竖琴与长笛重现第一句，最后一个和弦延长
// 记谱单位：八分音符。pos(bar, e) = 第 bar 小节（从 1 起）的第 e 个八分（从 0 起）。

export const SR = 44100;
const BAR_DUR = [];
for (let b = 1; b <= 48; b++) {
  BAR_DUR[b] = b <= 12 ? 2.58
    : b <= 24 ? 2.5
    : { 25: 2.45, 26: 2.4, 27: 2.35, 28: 2.3, 29: 3.0, 30: 3.0, 31: 3.3, 32: 3.4, 33: 3.3, 34: 2.9, 35: 2.9,
        36: 2.8, 37: 2.8, 38: 2.9, 39: 3.0, 40: 3.1, 41: 3.2, 42: 3.4, 47: 3.4, 48: 5.0 }[b] ?? 2.8;
}
export const BARS = 48;
export const barStart = [0, 0];
for (let b = 1; b <= BARS; b++) barStart[b + 1] = barStart[b] + BAR_DUR[b];
export const TOTAL = barStart[BARS + 1] + 6;            // 最后留 6 秒混响尾巴
export const T = (bar, e = 0) => { const b = Math.floor(bar + e / 6 + 1e-9); const f = bar + e / 6 - b; return barStart[b] + f * BAR_DUR[b]; };
export const barDur = b => BAR_DUR[b];

// 音名
const N = {}; ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].forEach((n, i) => { for (let o = 0; o <= 8; o++) N[n + o] = 12 * (o + 1) + i; });
const n = s => N[s];

// ---------- 记谱工具 ----------
const tracks = {};
const add = (tr, bar, e, durE, notes, vel = .6, o = {}) => {
  (tracks[tr] ||= []);
  for (const m of [].concat(notes)) tracks[tr].push({ t: T(bar, e), d: T(bar, e + durE) - T(bar, e), m: typeof m === 'string' ? n(m) : m, v: vel, ...o });
};
// 一串旋律：[[音名, 八分时值], …]，从 (bar, e) 开始，aug = 时值放大倍数
function line(tr, bar, e, mel, vel, aug = 1, o = {}) {
  let p = (bar - 1) * 6 + e;
  for (const [m, d] of mel) { const b = Math.floor(p / 6) + 1, ee = p - (b - 1) * 6; if (m) add(tr, b, ee, d * aug, m, typeof vel === 'function' ? vel(b) : vel, o); p += d * aug; }
}
const chord = (tr, bar, e, durE, ns, vel, o) => add(tr, bar, e, durE, ns, vel, o);

// 原曲旋律（与 music.js 相同）
const A1 = [['A4', 3], ['B4', 1], ['A4', 2], ['F#4', 6]];
const B = [['E5', 4], ['E5', 2], ['C#5', 6], ['D5', 4], ['D5', 2], ['A4', 6]];
const R = [['B4', 4], ['B4', 2], ['D5', 3], ['C#5', 1], ['B4', 2], ['A4', 3], ['B4', 1], ['A4', 2], ['F#4', 6]];
const C = [['E5', 4], ['E5', 2], ['G5', 3], ['E5', 1], ['C#5', 2], ['D5', 6]];
const D2 = [['F#5', 6], ['D5', 3], ['A4', 1], ['F#4', 2], ['A4', 3], ['G4', 1], ['E4', 2], ['D4', 12]];
const up = (mel, k) => mel.map(([m, d]) => [m && N[m] + k, d]);

// ================= 寂 1–6 =================
chord('bass', 1, 0, 36, ['D2'], .35);
chord('cello', 1, 0, 36, ['A2'], .28);
chord('vln', 1, 3, 33, ['A5'], .18, { lp: 2200 });
chord('vln', 2, 0, 30, ['D6'], .14, { lp: 2200 });
chord('viola', 3, 0, 24, ['F#3', 'D4'], .25);
line('flute', 3, 0, [...A1, ...A1], .42);

// ================= 来 7–12 =================
line('oboe', 7, 0, B, .5);
const HARMONY_7_10 = [['A2', 'E3', 'G3', 'C#4'], ['A2', 'E3', 'G3', 'C#4'], ['D3', 'F#3', 'A3', 'D4'], ['D3', 'F#3', 'A3', 'D4']];
HARMONY_7_10.forEach((c, i) => {
  chord('cello', 7 + i, 0, 6, [c[0]], .42); chord('viola', 7 + i, 0, 6, c.slice(1, 3), .36); chord('vln', 7 + i, 0, 6, [c[3]], .3);
  // 竖琴：一小节六个八分的上行琶音，最后一拍空着呼吸
  const arp = [c[0], c[1], c[2], c[3], N[c[1]] + 12, N[c[2]] + 12];
  arp.forEach((m, k) => add('harp', 7 + i, k, 3, m, .42 + .05 * (k % 2)));
});
chord('bass', 7, 0, 12, ['A1'], .4); chord('bass', 9, 0, 12, ['D2'], .4);
line('clar', 9, 0, [['F#4', 6], ['A4', 6]], .32);
// 11–12：汇入。属音 A 持续，大提琴震音推上去；12 小节第 4 个八分处一切被吞没，只剩低音 A
chord('cello', 11, 0, 9, ['A2', 'E3'], .45, { art: 'trem', cresc: [.3, 1] });
chord('viola', 11, 0, 9, ['A3', 'C#4'], .4, { art: 'trem', cresc: [.3, 1] });
chord('vln', 11, 0, 9, ['E4', 'G4'], .35, { art: 'trem', cresc: [.2, 1] });
add('timproll', 11, 0, 9, 'A1', .4, { cresc: [.15, 1] });
chord('bass', 11, 0, 12, ['A1'], .35);

// ================= 醒 13–28 =================
// 和声（每小节一个）：根音给低音与定音鼓，其余给弦乐、长号
const PROC = {
  13: ['G1', 'G2', 'D3', 'B3', 'D4'], 14: ['B1', 'B2', 'D3', 'G3', 'D4'], 15: ['E2', 'E3', 'G3', 'B3', 'D4'], 16: ['A1', 'A2', 'E3', 'G3', 'C#4'],
  17: ['D2', 'D3', 'F#3', 'A3', 'D4'], 18: ['F#1', 'F#2', 'D3', 'A3', 'D4'], 19: ['B1', 'B2', 'F#3', 'B3', 'D4'], 20: ['A1', 'A2', 'D3', 'F#3', 'D4'],
  21: ['G1', 'G2', 'D3', 'B3', 'D4'], 22: ['E2', 'E3', 'G3', 'B3', 'E4'], 23: ['B1', 'B2', 'F#3', 'A3', 'D4'], 24: ['A1', 'A2', 'E3', 'A3', 'C#4'],
  25: ['F#1', 'F#2', 'D3', 'A3', 'D4'], 26: ['E2', 'E3', 'G3', 'B3', 'D4'], 27: ['A1', 'A2', 'D3', 'F#3', 'D4'], 28: ['A1', 'A2', 'E3', 'G3', 'C#4'],
};
const prog = b => (b - 13) / 15;                       // 0 → 1
line('horn', 13, 0, R, b => .5 + .2 * prog(b), 2);
line('horn', 21, 0, R, b => .62 + .3 * prog(b), 2);
line('horn2', 21, 0, up(R, -12), b => .5 + .3 * prog(b), 2);       // 第二遍加低八度
line('clar', 21, 0, up(R, 12), b => .32 + .2 * prog(b), 2);         // 木管在高八度跟进
line('flute', 25, 0, up(R.slice(5), 12), .45, 2);
for (let b = 13; b <= 28; b++) {
  const c = PROC[b], p = prog(b);
  chord('bass', b, 0, 6, [c[0]], .45 + .35 * p);
  chord('cello', b, 0, 6, [c[1]], .4 + .3 * p);
  chord('viola', b, 0, 6, c.slice(2, 4), .32 + .3 * p);
  if (b >= 17) chord('vln', b, 0, 6, [N[c[4]] + 12], .25 + .4 * p);
  if (b >= 21) chord('tbn', b, 0, 6, c.slice(1, 4), .3 + .5 * p);
  if (b >= 19) chord('tuba', b, 0, 6, [N[c[0]] + 12], .35 + .4 * p);
  // 大提琴断奏：从第 2 次心跳开始的进行曲脉搏（每个八分一下，强弱交替）
  if (b >= 19) for (let k = 0; k < 6; k++) add('cellospic', b, k, 1, k % 3 === 0 ? c[1] : N[c[1]] + (k % 3 === 1 ? 7 : 12), (k % 3 === 0 ? .55 : .35) + .35 * p);
  // 小提琴快速断奏（第 3 次心跳之后）
  if (b >= 24) for (let k = 0; k < 12; k++) add('vlnspic', b, k / 2, .5, N[c[4]] + 12 + [0, 7, 12, 7][k % 4] - 12, .4 + .4 * p);
  // 心跳："咚—哒"＝上一小节最后一个八分（弱）＋本小节第一拍（强）
  const timp = c[0].replace(/\d/, '') + (['G', 'A', 'B'].includes(c[0][0]) ? '1' : '2');
  if (b > 13) add('timp', b - 1, 5, 1, timp, .32 + .3 * p, { cue: 'lub' });
  add('timp', b, 0, 6, timp, .45 + .35 * p, { cue: 'dub' });
}
// 大心跳：每次比上一次多一层
const BIG = { 13: 1, 19: 2, 24: 3 };
for (const [b, k] of Object.entries(BIG).map(([b, k]) => [+b, k])) {
  add('bassdrum', b, 0, 6, 0, [.55, .75, .9][k - 1], { cue: 'big' + k });
  add('timp', b, 0, 6, PROC[b][0].replace(/\d/, '') + '2', [.7, .85, 1][k - 1]);
  if (k >= 2) chord('tbn', b, 0, 2, PROC[b].slice(1, 4), .9, { art: 'stab' });
  if (k >= 2) add('tuba', b, 0, 3, N[PROC[b][0]] + 12, .9);
  if (k >= 3) chord('horn2', b, 0, 3, [PROC[b][2], PROC[b][3]], .9);
}
// 第 1 次心跳前：黑暗里最后一口气
add('timproll', 12, 3, 3, 'A1', .25, { cresc: [.05, .4] });
// 末尾：定音鼓滚奏推到顶，再在 29 小节第一拍前一刀切断
add('timproll', 26, 0, 18, 'A1', .9, { cresc: [.3, 1] });
add('bassdrum', 27, 0, 12, 0, .7, { art: 'roll', cresc: [.2, 1] });
chord('vln', 26, 0, 18, ['E5', 'A5'], .6, { art: 'trem', cresc: [.4, 1] });
chord('viola', 26, 0, 18, ['C#4', 'E4'], .55, { art: 'trem', cresc: [.4, 1] });

// ================= 止 29 =================
// 全休止。29 小节最后 0.8 秒是合唱团吸气（渲染器里合成）

// ================= 显 30–35 =================
// 重击：定音鼓两面一起＋大鼓＋全体
add('bassdrum', 30, 0, 12, 0, 1, { cue: 'strike' });
add('timp', 30, 0, 12, 'A1', 1); add('timp', 30, 0, 12, 'D2', 1);
line('vln', 30, 0, up(C, 12), .95); line('vln2', 30, 0, C, .9);
line('horn', 30, 0, C, .95); line('flute', 30, 0, up(C, 12), .7); line('oboe', 30, 0, C, .7);
const SLEEP_H = { 30: ['A1', 'A2', 'E3', 'G3', 'C#4'], 31: ['A1', 'A2', 'E3', 'G3', 'C#4'], 32: ['D2', 'D3', 'F#3', 'A3', 'D4'], 33: ['D2', 'D3', 'F#3', 'A3', 'D4'] };
for (const [b, c] of Object.entries(SLEEP_H).map(([b, c]) => [+b, c])) {
  chord('bass', b, 0, 6, [c[0]], .95); chord('cello', b, 0, 6, [c[1], c[2]], .9); chord('viola', b, 0, 6, [c[3], c[4]], .85);
  chord('tbn', b, 0, 6, c.slice(1, 4), .85); add('tuba', b, 0, 6, N[c[0]] + 12, .85);
  chord('horn2', b, 0, 6, [c[3], c[4]], .8);
  chord('choir', b, 0, 6, [N[c[3]] + 12, N[c[4]] + 12, N[c[2]] + 24], .85);
}
chord('vln', 33, 0, 6, ['F#5', 'A5', 'D6'], .7);
// 34–35：钟声和影子。D 大调长和弦，小提琴从高处慢慢走下来
chord('choir', 34, 0, 12, ['F#4', 'A4', 'D5'], .6, { cresc: [1, .55] });
chord('horn', 34, 0, 12, ['A4', 'D5'], .5, { cresc: [1, .6] });
chord('cello', 34, 0, 12, ['D3', 'A3'], .55); chord('bass', 34, 0, 12, ['D2'], .55);
line('vln', 34, 0, [['D6', 3], ['C#6', 3], ['B5', 3], ['A5', 3]], .5);
[['D4', 0, 1], ['A3', 34, 3.5], ['F#4', 35, 1], ['D4', 35, 4]].forEach(([m, b, e], i) => add('bells', i ? b : 34, e, 10, m, [.55, .45, .4, .5][i]));

// ================= 慈 36–42 =================
line('vln', 36, 0, D2, .48);
line('cello', 36, 0, [['D3', 6], ['F#3', 6], ['E3', 6], ['D3', 12]], .4);
chord('viola', 36, 0, 12, ['A3'], .32); chord('viola', 38, 0, 6, ['G3', 'C#4'], .32); chord('viola', 39, 0, 12, ['F#3', 'A3'], .3);
chord('horn', 36, 0, 24, ['F#4'], .3, { cresc: [.8, .5] });
chord('choir', 37, 0, 18, ['A4', 'D5'], .35, { cresc: [.6, 1] });
chord('bass', 36, 0, 30, ['D2'], .35);
// 41–42：把整个 D 大调和弦一层层减掉。外声部先走，最后只剩小提琴独自一个 A5
const COLLAPSE = [['bass', 'D2', 0], ['cello', 'D3', 1.5], ['viola', 'F#3', 3], ['choir', 'D5', 4.5], ['horn', 'A4', 6], ['vln2', 'F#5', 7.5], ['clar', 'D5', 8.5]];
for (const [tr, m, out] of COLLAPSE) add(tr, 41, 0, out + 1.5, m, .35, { rel: 1.6 });
add('vln', 41, 0, 12, 'A5', .3, { lp: 3000 });
// 火离开树顶：竖琴泛音一样的一声（D6），然后长笛接过
add('harp', 43, 0, 6, 'D6', .55); add('glock', 43, 0, 6, 'D6', .2);

// ================= 归 43–48 =================
line('flute', 43, 1, [...A1, ['A4', 3], ['B4', 1], ['A4', 2], ['F#4', 5]], .38);
for (let b = 43; b <= 46; b++) [0, 1, 2, 3, 4, 5].forEach(k => add('harp', b, k, 3, ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'][k], .28 - .02 * (b - 43)));
chord('viola', 43, 0, 24, ['A3', 'D4'], .22); chord('cello', 43, 0, 24, ['D3'], .22);
// 最后一个和弦：竖琴从下往上慢慢扫开，弦乐托住
['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5'].forEach((m, k) => add('harp', 47, k * .5, 12, m, .4));
chord('vln', 47, 0, 12, ['F#5', 'A5'], .25, { cresc: [1, .3] }); chord('viola', 47, 0, 12, ['D4'], .25, { cresc: [1, .3] });
chord('cello', 47, 0, 12, ['D3'], .25, { cresc: [1, .3] }); chord('bass', 47, 0, 12, ['D2'], .2, { cresc: [1, .3] });

export { tracks };

// ---------- 音效层（在渲染器里合成，都是有机的噪声） ----------
export const sfx = {
  windUntil: T(29),                  // 风一直吹到静止那一刻
  windBack: T(36),                   // 慈：轻风回来
  iceSing: T(19, .6),                // 第 2 次心跳后冰在唱歌
  rumble: T(24),                     // 第 3 次心跳：森林落雪的低沉滚动
  breath: T(29) + 3.0 - .85,         // 合唱团吸气
  gateFrom: T(29) - .02, gateTo: T(30) - .004,
};

// ---------- 时间表：画面读这张表 ----------
const shot = (id, name, b0, b1) => ({ id, name, t0: T(b0), t1: T(b1) });
export const cue = {
  bar: Array.from({ length: BARS + 2 }, (_, b) => barStart[b] ?? 0),
  total: barStart[BARS + 1],
  sections: { 寂: T(1), 来: T(7), 醒: T(13), 止: T(29), 显: T(30), 慈: T(36), 归: T(43), 终: barStart[BARS + 1] },
  beats: [],                          // 小心跳：lub / dub
  big: [                              // 大心跳：画面里的光要比声音早 0.4 秒（远景，声音迟到）
    { k: 1, sound: T(13), light: T(13) - .4, reach: 'self' },
    { k: 2, sound: T(19), light: T(19) - .06, reach: 'earth' },
    { k: 3, sound: T(24), light: T(24) - .03, reach: 'heaven' },
  ],
  stillFrom: T(29), stillTo: T(30), breath: sfx.breath,
  strike: T(30), peak: T(31), resolve: T(32),
  bells: [T(34), T(34, 3.5), T(35, 1), T(35, 4)],
  snowFalls: T(36), collapse: T(41), flameLeaves: T(43), windowArrive: T(47), end: barStart[BARS + 1],
  flames: { depart: [T(5), T(5, 4), T(6, 2), T(7), T(7, 3)], merge: T(11), swallowed: T(12, 3) },
  shots: [
    shot('S02', '缺一块的星空', 1, 5), shot('S03', '五团火出发', 5, 9), shot('S04', '擦肩', 9, 10.5), shot('S05', '汇入', 10.5, 13),
    shot('S06', '第1跳·迟到的雷声', 13, 14.5), shot('S07', '霜壳', 14.5, 17), shot('S08', '匹配剪辑→巨树', 17, 19),
    shot('S09', '第2跳·冰下的根', 19, 21), shot('S10', '生长', 21, 24), shot('S11', '第3跳·天地回应', 24, 26),
    shot('S12', '仰望', 26, 29), shot('S13', '万物静止', 29, 30), shot('S14', '显现·重击', 30, 31),
    shot('S15', '标志性画面', 31, 34), shot('S16', '影子的世界', 34, 36), shot('S17', '温柔', 36, 38),
    shot('S18', '小鹿走近', 38, 40), shot('S19', '神变小', 40, 45), shot('S20', '回望→谢幕', 45, 49),
  ],
};
for (const ev of tracks.timp) if (ev.cue) cue.beats.push({ t: ev.t, kind: ev.cue, v: ev.v });
cue.beats.sort((a, b) => a.t - b.t);
