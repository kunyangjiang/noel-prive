// 大树一段的两种配乐原型。《平安夜》（Gruber 1818，公有领域）的原创改编。D 大调，6/8，48 小节，两版共用同一条时间线（方便对照、也方便日后拼成混合版）。
//   A「自然神明」：弦乐、圆号、木管、竖琴、手钟；温暖、有机；吕底亚色彩（G 大七）、空五度、平行四度；整版不用管风琴
//   B「宇宙神迹」：管风琴从远处一点点醒来，直到重击才第一次全开；仪式性的鼓、钹的金属共振、合唱、管钟；半音关系的远调和弦（升 F 大、降 B 大、C 大）
// 结构（两版相同）：
//   寂  1–6    只有动机的碎片：开头三个音（A–B–A，"Silent"），说了一半就停
//   来  7–12   碎片向上问（A–B–A–D，而不是落回 F#）；五团火各有一个小音色；11–12 汇入、被吞没
//   醒  13–28  "Round yon…"那一句（B–B–D–C#–B｜A–B–A–F#）每 4 小节按三度往上移，共四次；三次大心跳在 13 / 19 / 24，各不相同
//   止  29     全休止（连混响切断），最后一次吸气
//   显  30–35  主题第一次完整出现："Silent night, holy night"（高八度、全奏）；34–35 "Sleep in heavenly peace"冲到最高音 G5
//   慈  36–42  打击乐全部消失；独奏（A：双簧管/长笛，B：人声）唱下行的最后一句；41–42 和弦一层层减成一个音；空间从雪原缩回房间
//   归  43–48  八音盒近距离、干的、轻轻地把"Silent night, holy night"完整弹一遍
export const SR = 44100;
const BAR_DUR = [];
for (let b = 1; b <= 48; b++) BAR_DUR[b] = b <= 12 ? 2.58 : b <= 24 ? 2.5
  : { 25: 2.45, 26: 2.4, 27: 2.35, 28: 2.3, 29: 3.0, 30: 3.0, 31: 3.2, 32: 3.0, 33: 3.3, 34: 3.0, 35: 3.4, 36: 3.0, 37: 2.8, 38: 2.9, 39: 3.0, 40: 3.1, 41: 3.2, 42: 3.4, 47: 3.4, 48: 5.0 }[b] ?? 2.8;
export const BARS = 48;
export const barStart = [0, 0];
for (let b = 1; b <= BARS; b++) barStart[b + 1] = barStart[b] + BAR_DUR[b];
export const TOTAL = barStart[BARS + 1] + 7;
export const T = (bar, e = 0) => { const x = bar + e / 6; const b = Math.floor(x + 1e-9); return barStart[b] + (x - b) * BAR_DUR[b]; };

const N = {}; ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].forEach((n, i) => { for (let o = 0; o <= 8; o++) N[n + o] = 12 * (o + 1) + i; });
N['Bb1'] = N['A#1']; N['Bb2'] = N['A#2']; N['Bb3'] = N['A#3']; N['Bb4'] = N['A#4']; N['Bb0'] = N['A#0'];
const nm = m => typeof m === 'string' ? N[m] : m;
// D 大调音阶上的"按音级移动"（保持在调内）
const SCALE = [2, 4, 6, 7, 9, 11, 13];
function stepUp(m, k) { const pc = ((m % 12) + 12) % 12, oct = Math.floor(m / 12); let i = SCALE.findIndex(s => s % 12 === pc); if (i < 0) return m + k; const j = i + k; return oct * 12 + SCALE[((j % 7) + 7) % 7] + 12 * Math.floor(j / 7) - (SCALE[i] >= 12 ? 12 : 0); }

// 动机
const CELL = [['A4', 3], ['B4', 1], ['A4', 2]];                                   // "Si-lent"
const M1 = [['A4', 3], ['B4', 1], ['A4', 2], ['F#4', 6]];                          // "Silent night"
const RISE = [['B4', 4], ['B4', 2], ['D5', 3], ['C#5', 1], ['B4', 2], ['A4', 3], ['B4', 1], ['A4', 2], ['F#4', 6]];   // "Round yon virgin…"
const SLEEP = [['E5', 4], ['E5', 2], ['G5', 3], ['E5', 1], ['C#5', 2]];           // "Sleep in heav-en-ly"
const LAST = [['D5', 3], ['A4', 1], ['F#4', 2], ['A4', 3], ['G4', 1], ['E4', 2], ['D4', 12]];
const tr8 = (mel, k) => mel.map(([m, d]) => [m && nm(m) + k, d]);
const steps = (mel, k) => mel.map(([m, d]) => [m && stepUp(nm(m), k), d]);

export function build(variant) {
  // C2 = C 的编曲不动，只改两处：重击前的静止不再一刀切成全无（混响自然消下去，最后一秒风和一口气把重击引进来），
  //      重击的瞬态收一点；另外加一层自然声（风、冰、小鹿踩雪）——那层在渲染器里做，不经过静止的门。
  const soft = variant === 'C2'; if (soft) variant = 'C';
  // C 混合版：寂、来、醒前半用 A 的自然语言；从 21 小节起仪式鼓进来、和声转远；第三次心跳管风琴第一次醒来；
  // 重击之后的显段完全用 B；慈段由 B 的管风琴余音交给 A 的双簧管独奏；归段回到 A 的八音盒。
  const C = variant === 'C', A = variant === 'A', B = variant === 'B';
  const nat = A || C;                 // 寂、来、慈的独奏、归：自然的语言
  const cos = B || C;                 // 第三次心跳、显：宇宙的语言
  const natBar = b => A || (C && b < 21);   // 醒段每小节用哪种脉搏
  const tracks = {}, sfx = [];
  const add = (tr, bar, e, durE, notes, vel = .6, o = {}) => { (tracks[tr] ||= []); for (const m of [].concat(notes)) tracks[tr].push({ t: T(bar, e), d: T(bar, e + durE) - T(bar, e), m: nm(m), v: vel, ...o }); };
  const line = (tr, bar, e, mel, vel, aug = 1, o = {}) => { let p = (bar - 1) * 6 + e; for (const [m, d] of mel) { const b = Math.floor(p / 6) + 1, ee = p - (b - 1) * 6; if (m) add(tr, b, ee, d * aug, m, typeof vel === 'function' ? vel(b) : vel, o); p += d * aug; } };
  const chord = (tr, bar, e, durE, ns, vel, o) => add(tr, bar, e, durE, ns, vel, o);
  const fx = (type, t, o = {}) => sfx.push({ type, t, ...o });

  // ================= 寂 1–6 =================
  if (nat) {
    chord('bass', 1, 0, 36, 'D2', .3); chord('cello', 1, 0, 36, 'A2', .26);
    line('flute', 3, 0, CELL, .36, 1.5);                  // 只说了"Si-lent"，就停
    add('harp', 4, 3, 6, 'D6', .3);                        // 冰里的一点光
    line('clar', 5, 0, tr8(CELL, -3), .3, 1.5);            // 低三度回应，也没说完
    add('chimes', 6, 2, 6, 'A5', .18); add('chimes', 6, 4.5, 6, 'E6', .14);
  } else {
    chord('pedQ', 1, 0, 36, 'D2', .32);                    // 管风琴最低的一根管子，几乎是感觉不是声音
    chord('vln', 1, 3, 33, ['A5', 'E6'], .14, { lp: 2400 });
    line('organQ', 3, 0, CELL, .34, 2);                    // 远处的管风琴，开头三个音放慢一倍
    add('mtree', 5, 0, 12, 0, .25, { pick: 'slowDesc' });
    line('organQ', 5, 3, tr8(CELL, -3), .26, 2);
  }
  // 风一直都在
  if (!soft) fx('wind', 0, { until: T(29), back: T(36) });

  // ================= 来 7–12 =================
  // 五团火出发：每团一个小音色（纸：长笛轻吐；皮影：低音弦断奏；雪景球：钟琴；毛毡：圆号弱奏；玻璃：手钟）
  const DEP = [[5, 0], [5, 4], [6, 2], [7, 0], [7, 3]];
  const sig = [['flute', 'D6', .3, 1], ['cellospic', 'D3', .45, 1], ['glock', 'A6', .22, 3], ['horn', 'A3', .3, 4], ['chimes', 'F#6', .3, 4]];
  DEP.forEach(([b, e], i) => { const [tr, m, v, d] = sig[i]; add(tr, b, e, d, m, v); fx('ember', T(b, e), { pan: [-.6, -.3, 0, .3, .6][i] }); });
  const H7 = A ? [['D3', 'A3', 'F#4'], ['B2', 'F#3', 'D4'], ['G2', 'D3', 'B3'], ['A2', 'E3', 'C#4']] : [['D3', 'A3', 'F#4'], ['B2', 'F#3', 'D4'], ['G2', 'D3', 'B3'], ['A2', 'E3', 'C#4']];
  H7.forEach((c, i) => {
    if (nat) { chord('cello', 7 + i, 0, 6, c[0], .4); chord('viola', 7 + i, 0, 6, [c[1], c[2]], .34); [0, 1, 2, 3, 4, 5].forEach(k => add('harp', 7 + i, k, 3, [c[0], c[1], c[2], nm(c[1]) + 12, nm(c[2]) + 12, nm(c[0]) + 24][k], .36)); }
    else { chord('organQ', 7 + i, 0, 6, [c[1], c[2]], .3); chord('pedQ', 7 + i, 0, 6, nm(c[0]) - 12, .3); }
  });
  if (nat) line('oboe', 7, 0, [['A4', 3], ['B4', 1], ['A4', 2], ['D5', 6], ['A4', 3], ['B4', 1], ['A4', 2], ['E5', 6]], .46);   // 向上问，不落回去
  if (B) { // 管风琴的动机机器：A–B–A–F# 八分音符不停地转，越来越密
    for (let b = 7; b <= 12; b++) for (let k = 0; k < 6; k++) { if (b === 12 && k >= 3) break; add('organQ', b, k, 1, ['A4', 'B4', 'A4', 'F#4', 'A4', 'D5'][k] , .18 + .05 * (b - 7), { rel: .15 }); }
    add('cymbal', 11, 0, 9, 0, .5, { pick: 'cresc_7.5s' });
  }
  // 11–12：汇入。属音 A 持续，推上去；12 小节第 4 个八分，一切被吞没
  chord('cello', 11, 0, 9, ['A2', 'E3'], .45, { art: 'trem', cresc: [.3, 1] });
  chord('viola', 11, 0, 9, ['A3', 'C#4'], .4, { art: 'trem', cresc: [.3, 1] });
  if (nat) chord('vln', 11, 0, 9, ['E4', 'A4'], .35, { art: 'trem', cresc: [.2, 1] });
  add('timproll', 11, 0, 9, 'A1', .35, { cresc: [.15, 1] });
  chord('bass', 11, 0, 12, 'A1', .3);
  fx('swallow', T(12, 3));
  add('timproll', 12, 3, 3, 'A1', .2, { cresc: [.05, .35] });

  // ================= 醒 13–28 =================
  // 和声：A 温暖（G 大七、Bm、D/A…），B 在两次大心跳上转到很远的调（升 F 大、C 大）
  const HA = { 13: 'G', 14: 'G', 15: 'D/A', 16: 'Bm', 17: 'D', 18: 'Bm', 19: 'A', 20: 'D/A', 21: 'D', 22: 'Bm', 23: 'A', 24: 'A', 25: 'D/F#', 26: 'A', 27: 'A7', 28: 'A7' };
  const HB = { 13: 'G', 14: 'G', 15: 'D/A', 16: 'Bm', 17: 'D', 18: 'Bm', 19: 'F#', 20: 'Bbmaj7', 21: 'D', 22: 'Gmaj7', 23: 'C', 24: 'A', 25: 'D/F#', 26: 'A', 27: 'C', 28: 'A7' };
  const VO = { G: ['G1', 'G2', 'D3', 'B3', 'F#4'], 'D/A': ['A1', 'A2', 'D3', 'F#3', 'A3'], Bm: ['B1', 'B2', 'F#3', 'B3', 'D4'], D: ['D2', 'D3', 'A3', 'D4', 'F#4'], A: ['A1', 'A2', 'E3', 'A3', 'C#4'],
    'D/F#': ['F#1', 'F#2', 'D3', 'A3', 'D4'], A7: ['A1', 'A2', 'E3', 'G3', 'C#4'], 'F#': ['F#1', 'F#2', 'C#3', 'A#3', 'F#4'], Bbmaj7: ['Bb1', 'Bb2', 'F3', 'A3', 'D4'], Gmaj7: ['G1', 'G2', 'D3', 'F#3', 'B3'], C: ['C2', 'C3', 'G3', 'C4', 'E4'] };
  const H = A ? HA : B ? HB : Object.fromEntries(Object.keys(HA).map(b => [b, b < 21 ? HA[b] : HB[b]]));
  const p = b => (b - 13) / 15;
  // 主题动机：每 4 小节按音级往上移两级（B→D→F#→A），四次
  [0, 2, 4, 6].forEach((k, i) => {
    const b0 = 13 + i * 4, mel = steps(RISE, k);
    if (A || (C && i < 3)) { line(i < 2 ? 'horn' : 'vln', b0, 0, mel, .5 + .1 * i); if (i >= 1) line('horn2', b0, 0, tr8(mel, -12), .45 + .1 * i); if (i >= 2) line('horn', b0, 0, tr8(mel, -12), .6 + .1 * i); if (i === 3) line('flute', b0, 0, tr8(mel, 12), .5); }
    else { line('choir', b0, 0, mel, .42 + .12 * i); if (i >= 1) line('horn', b0, 0, tr8(mel, -12), .45 + .12 * i); if (i >= 2) line('organQ', b0, 0, tr8(mel, 12), .4 + .1 * i); }
  });
  for (let b = 13; b <= 28; b++) {
    const c = VO[H[b]];
    chord('bass', b, 0, 6, c[0], .4 + .35 * p(b)); chord('cello', b, 0, 6, c[1], .38 + .3 * p(b)); chord('viola', b, 0, 6, [c[2], c[3]], .3 + .3 * p(b));
    if (natBar(b)) {
      // 进行曲的脉搏交给弦乐：6/8 的摇摆（长–短–长–短），不是鼓
      if (b >= 15) for (const [k, d] of [[0, 2], [2, 1], [3, 2], [5, 1]]) add('cellospic', b, k, d, k % 3 === 0 ? c[1] : nm(c[2]), (k === 0 ? .5 : .32) + .35 * p(b));
      if (b >= 21) for (let k = 0; k < 6; k++) add('violaspic', b, k, 1, nm(c[3]) + (k % 2 ? 7 : 0), .3 + .35 * p(b));
      if (b >= 17) chord('vln2', b, 0, 6, nm(c[4]) + 12, .25 + .35 * p(b));
      // 软槌的定音鼓心跳（只在"咚"上），越来越近
      add('timp', b, 0, 6, c[0].replace(/\d/, '') + (['G', 'A', 'B'].includes(c[0][0]) ? '1' : '2'), .3 + .35 * p(b), { cue: 'dub', lp: 900 + 1200 * p(b) });
      if (b > 13) add('timp', b - 1, 5, 1, c[0].replace(/\d/, '') + (['G', 'A', 'B'].includes(c[0][0]) ? '1' : '2'), .2 + .25 * p(b), { cue: 'lub', lp: 700 + 900 * p(b) });
    } else {
      // 仪式：大鼓和定音鼓走"附点四分 × 2"的步子；管风琴的动机机器一直转
      add('bassdrum', b, 0, 3, 0, .32 + .45 * p(b), { cue: 'dub' });
      if (b >= 17) add('timp', b, 3, 3, c[0].replace(/\d/, '') + (['G', 'A', 'B'].includes(c[0][0]) ? '1' : '2'), .3 + .4 * p(b), { cue: 'lub' });
      if (C) for (const [k, d] of [[0, 2], [2, 1], [3, 2], [5, 1]]) add('cellospic', b, k, d, k % 3 === 0 ? c[1] : nm(c[2]), (k === 0 ? .55 : .36) + .3 * p(b));   // 混合版：弦乐的摇摆不断
      if (!C || b >= 24) for (let k = 0; k < 6; k++) add('organQ', b, k, 1, [nm(c[3]), nm(c[4]), nm(c[3]), nm(c[2]) + 12, nm(c[3]), nm(c[4])][k] + 12, .2 + .3 * p(b), { rel: .12 });
      if (!C || b >= 24) chord('pedQ', b, 0, 6, nm(c[0]) + 12, .35 + .3 * p(b));
      if (b >= 24) chord('pedL', b, 0, 6, nm(c[0]), .35 + .4 * p(b));
      if (b >= 21) chord('tbn', b, 0, 6, [c[1], c[2], c[3]], .3 + .45 * p(b));
    }
  }
  // ---------- 三次大心跳：各自的力度、配器、频谱、空间、意义 ----------
  if (nat) {
    // 1 唤醒自身：近、干、中低频——木头里的一颗心
    add('timp', 13, 0, 6, 'G2', .75, { cue: 'big1', lp: 1100, space: .2 }); add('cellospic', 13, 0, 2, ['G2', 'G3'], .8, { space: .2 }); add('harp', 13, 0, 6, ['G1', 'G2'], .6);
    // 2 唤醒大地：宽、远、低——鼓与低音圆号的空五度，冰在唱歌
    add('timproll', 18, 3, 3, 'A1', .5, { cresc: [.2, 1] }); add('timp', 19, 0, 6, 'A1', .9, { cue: 'big2' }); add('bassdrum', 19, 0, 6, 0, .6, { cue: 'big2b' });
    chord('horn2', 19, 0, 6, ['D3', 'A3'], .85); chord('tbn', 19, 0, 6, ['A2', 'E3'], .6);
    fx('ice', T(19, .6)); fx('dust', T(19), { r: 'lake' });
  }
  if (A) {
    // 3 改变天地：亮、高、展开——钹的长渐强落在这一拍，手钟像冰晶一样洒下，弦乐冲上去
    add('cymbal', 23, 0, 6, 0, .5, { pick: 'cresc_2s', end: T(24) });
    add('timp', 24, 0, 6, 'A2', .7, { cue: 'big3' });
    chord('horn', 24, 0, 6, ['E4', 'A4', 'D5'], .75); chord('vln', 24, 0, 12, ['A5', 'C#6', 'E6'], .55, { art: 'trem' });
    ['E6', 'C#6', 'A5', 'F#6', 'E6', 'B5', 'A6', 'E6'].forEach((m, k) => add('chimes', 24, .3 + k * .45, 6, m, .35 - k * .02));
    fx('rumble', T(24)); fx('dust', T(24), { r: 'forest' });
  }
  if (B) {
    // 1 宇宙的机器吸了第一口气：风箱声、最低的管子、一记很深的定音鼓
    fx('blower', T(12, 2), { dur: 6 }); chord('pedQ', 13, 0, 12, 'D2', .7, { cresc: [.3, 1] }); add('timp', 13, 0, 6, 'D2', .8, { cue: 'big1', drive: 1 });
    // 2 远处的大地：大鼓、两面定音鼓、低音铜管；管风琴第一次奏出整和弦——升 F 大，一个陌生的光
    add('bassdrum', 19, 0, 6, 0, .9, { cue: 'big2' }); add('timp', 19, 0, 6, 'F#2', .9); add('timp', 19, .5, 6, 'C#2', .7);
    chord('organQ', 19, 0, 12, ['F#3', 'A#3', 'C#4', 'F#4', 'A#4'], .75); chord('tbn', 19, 0, 6, ['F#2', 'C#3', 'A#3'], .85); add('tuba', 19, 0, 6, 'F#1', .85);
    fx('ice', T(19, .6)); fx('dust', T(19), { r: 'lake' });
  }
  if (C) { fx('blower', T(23, 2), { dur: 6 }); chord('pedQ', 23, 3, 3, 'A2', .4, { cresc: [.1, 1] }); }   // 混合版：管风琴在第三次心跳前第一次吸气
  if (cos) {
    // 3 天：响的脚键盘第一次进来，弓拉的钹（金属共振），管钟，合唱冲上去
    add('cymbal', 24, 0, 18, 0, .8, { pick: 'bow_17' }); add('bells', 24, 0, 12, ['A3', 'E4'], .6);
    add('timp', 24, 0, 6, 'A1', 1, { cue: 'big3' }); add('bassdrum', 24, 0, 6, 0, .85); chord('pedL', 24, 0, 12, 'A1', .9);
    chord('choir', 24, 0, 12, ['A4', 'C#5', 'E5', 'A5'], .85);
    fx('rumble', T(24)); fx('dust', T(24), { r: 'forest' });
  }
  // 末尾：滚奏推到顶，在 29 小节第一拍前一刀切断
  add('timproll', 26, 0, 18, 'A1', .9, { cresc: [.3, 1] });
  chord('vln', 26, 0, 18, ['E5', 'A5'], .6, { art: 'trem', cresc: [.4, 1] }); chord('viola', 26, 0, 18, ['C#4', 'E4'], .55, { art: 'trem', cresc: [.4, 1] });
  if (cos) { add('cymbal', 26, 3, 15, 0, .9, { pick: 'roll_f1_nloop', cresc: [.1, 1] }); add('bassdrum', 27, 0, 12, 0, .75, { pick: 'roll_mf', cresc: [.2, 1] }); }
  else add('cymbal', 27, 0, 12, 0, .55, { pick: 'roll_mp1_nloop', cresc: [.1, 1] });

  // ================= 止 29 ================= 全休止 + 吸气（渲染器）
  if (!soft) { fx('gate', T(29) - .02, { to: T(30) - .004 }); fx('breath', T(30) - .85); }
  else {
    // 余音 1.1 秒自然消下去 → 只剩风 → 最后一秒：一口气＋极弱的钹滚奏渐强，顶点正落在重击上（先给耳朵一个预告，就不会吓一跳）
    fx('gate', T(29) - .02, { to: T(30) - .004, fade: 1.1 }); fx('breath', T(30) - .85);
    fx('preswell', T(30));   // 真钹的 1.5 秒渐强采样，顶点对准重击（在静止门之后叠上去，不会被门吃掉）
  }

  // ================= 显 30–35：主题第一次完整出现 =================
  const SH = A ? { 30: 'D', 31: 'Gmaj7', 32: 'Bm', 33: 'D', 34: 'Em7', 35: 'A7' } : { 30: 'D', 31: 'Bm', 32: 'G', 33: 'D', 34: 'C', 35: 'A7' };
  Object.assign(VO, { Em7: ['E2', 'E3', 'B3', 'D4', 'G4'] });
  const theme = [...M1, ...M1.map(([m, d]) => [m, d])];      // "Silent night, holy night"
  if (A) {
    add('bassdrum', 30, 0, 12, 0, 1, { cue: 'strike' }); add('timp', 30, 0, 12, 'D2', 1); add('timp', 30, 0, 12, 'A1', 1); add('gong', 30, 0, 24, 0, .8, { pick: 'gong_f' }); add('cymbal', 30, 0, 12, 0, .9, { pick: 'hit_fff1' }); chord('horn2', 30, 0, 3, ['D4', 'F#4', 'A4'], 1); chord('tbn', 30, 0, 3, ['D3', 'A3', 'F#4'], 1); chord('vln2', 30, 0, 3, ['D5', 'F#5'], .9);
    ['D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'].forEach((m, k) => add('harp', 30, k * .18, 6, m, .5));
    line('vln', 30, 0, tr8(theme, 12), .95); line('vln2', 30, 0, theme, .85); line('horn', 30, 0, theme, .9); line('flute', 30, 0, tr8(theme, 12), .6);
    line('vln', 34, 0, tr8(SLEEP, 12), .95); line('horn', 34, 0, SLEEP, .95); line('oboe', 34, 0, SLEEP, .7); line('flute', 34, 0, tr8(SLEEP, 12), .7);
  } else {
    add('bassdrum', 30, 0, 12, 0, 1, { cue: 'strike' }); add('timp', 30, 0, 12, 'D2', 1); add('timp', 30, 0, 12, 'A1', 1); add('gong', 30, 0, 30, 0, .9, { pick: 'gong_fff' });
    add('cymbal', 30, 0, 12, 0, soft ? .5 : .8, { pick: 'hit_fff1' });
    line('organL', 30, 0, tr8(theme, 12), .95); line('choir', 30, 0, theme, .95); line('vln', 30, 0, tr8(theme, 12), .85); line('horn', 30, 0, theme, .9);
    line('organL', 34, 0, tr8(SLEEP, 12), .95); line('choir', 34, 0, SLEEP, .95); line('vln', 34, 0, tr8(SLEEP, 12), .9); line('horn', 34, 0, SLEEP, .95);
    // 管钟在主题的每个长音上
    [[31, 0, 'F#4'], [33, 0, 'D4'], [35, 0, 'A3']].forEach(([b, e, m]) => add('bells', b, e, 12, m, .55));
  }
  for (let b = 30; b <= 35; b++) {
    const c = VO[SH[b]];
    chord('bass', b, 0, 6, c[0], .9); chord('cello', b, 0, 6, [c[1], c[2]], .85); chord('viola', b, 0, 6, [c[3], c[4]], .8);
    chord('tbn', b, 0, 6, [c[1], c[2], c[3]], A ? .7 : .85); add('tuba', b, 0, 6, nm(c[0]) + 12, A ? .7 : .85);
    if (A) chord('horn2', b, 0, 6, [c[3], c[4]], .75);
    else { chord('organL', b, 0, 6, [c[2], c[3], c[4]], .85); chord('pedL', b, 0, 6, c[0], .9); }
    chord('choir', b, 0, 6, [nm(c[3]) + 12, nm(c[4]) + 12], A ? .6 : .8);
  }

  // ================= 慈 36–42：打击乐全部消失，收成独奏或人声 =================
  // 36：到达 D（第一次"Sleep…"的终点），长和弦
  chord('cello', 36, 0, 6, ['D3', 'A3'], .55, { cresc: [1, .6] }); chord('bass', 36, 0, 6, 'D2', .5, { cresc: [1, .5] }); chord('viola', 36, 0, 6, ['F#3', 'D4'], .5, { cresc: [1, .6] });
  if (A) { add('vln', 36, 0, 6, ['D5', 'F#5', 'A5'], .6, { cresc: [1, .45] }); add('horn', 36, 0, 6, ['A3', 'D4'], .5, { cresc: [1, .4] }); }
  else { chord('organQ', 36, 0, 12, ['D4', 'F#4', 'A4', 'D5'], .6, { cresc: [1, .35] }); chord('choir', 36, 0, 6, ['D5', 'F#5'], .65, { cresc: [1, .4] }); }
  // 37–40：最后一句，下行
  line(nat ? 'oboe' : 'voice', 37, 0, LAST, .5);
  line('cello', 37, 0, [['D3', 6], ['C#3', 6], ['D3', 12]], .35);
  chord('viola', 37, 0, 6, ['F#3', 'A3'], .28); chord('viola', 38, 0, 6, ['E3', 'G3'], .28); chord('viola', 39, 0, 12, ['F#3', 'A3'], .26);
  if (nat) chord('vln2', 37, 0, 24, ['A4'], .22, { cresc: [.8, .5] }); else chord('choir', 37, 0, 24, ['A4', 'D5'], .3, { cresc: [.8, .5] });
  // 41–42：减法。外声部先走，最后只剩一个 A5（A：长笛；B：一个人声）
  const COLL = C ? [['pedQ', 'D2', 0], ['cello', 'D3', 1.5], ['organQ', 'F#3', 3], ['horn', 'A3', 4.5], ['vln2', 'F#4', 6], ['clar', 'D5', 7.5]]
    : A ? [['bass', 'D2', 0], ['cello', 'D3', 1.5], ['viola', 'F#3', 3], ['horn', 'A3', 4.5], ['vln2', 'F#4', 6], ['clar', 'D5', 7.5]]
    : [['pedQ', 'D2', 0], ['cello', 'D3', 1.5], ['organQ', 'F#3', 3], ['choir', 'D4', 4.5], ['organQ', 'A4', 6], ['choir', 'D5', 7.5]];
  for (const [tr, m, out] of COLL) add(tr, 41, 0, out + 1.5, m, .32, { rel: 1.5 });
  add(nat ? 'flute' : 'voice', 41, 0, 12, 'A5', .28, { lp: 3500 });
  fx('space', T(41), { to: T(45) });                     // 混响从雪原收回到房间
  // 43：火离开树顶——八音盒的第一个音
  add('mbox', 43, 0, 6, 'D6', .5);

  // ================= 归 43–48：八音盒 =================
  line('mbox', 43, 1, [...tr8(M1, 12), ['A5', 3], ['B5', 1], ['A5', 2], ['F#5', 5]], .45);
  [['D5', 43], ['A4', 44], ['D5', 45], ['A4', 46]].forEach(([m, b]) => add('mbox', b, 0, 6, m, .25));
  if (nat) { chord('harp', 44, 0, 6, ['D3', 'A3'], .2); chord('harp', 46, 0, 6, ['D3', 'A3'], .18); chord('viola', 43, 0, 24, ['A3', 'D4'], .14); }
  else chord('organQ', 43, 0, 18, ['D4', 'A4'], .12, { cresc: [1, 0], space: 1 });          // 很远的一口气，然后消失
  ['D5', 'F#5', 'A5', 'D6'].forEach((m, k) => add('mbox', 47, k * .5, 12, m, .32));
  fx('mboxwind', T(43), { until: T(48) + 4 });

  // ---------- 时间表 ----------
  const beats = [];
  for (const [tr, evs] of Object.entries(tracks)) for (const ev of evs) if (ev.cue === 'lub' || ev.cue === 'dub') beats.push({ t: ev.t, kind: ev.cue, v: ev.v });
  beats.sort((a, b) => a.t - b.t);
  const shot = (id, name, b0, b1) => ({ id, name, t0: T(b0), t1: T(b1) });
  const cue = {
    variant, bar: Array.from({ length: BARS + 2 }, (_, b) => barStart[b] ?? 0), total: barStart[BARS + 1],
    sections: { 寂: T(1), 来: T(7), 醒: T(13), 止: T(29), 显: T(30), 慈: T(36), 归: T(43), 终: barStart[BARS + 1] },
    beats,
    big: [{ k: 1, sound: T(13), light: T(13) - .4, reach: 'self' }, { k: 2, sound: T(19), light: T(19) - .06, reach: 'earth' }, { k: 3, sound: T(24), light: T(24) - .03, reach: 'heaven' }],
    stillFrom: T(29), stillTo: T(30), breath: T(30) - .85, strike: T(30), themeFull: T(30), peak: T(35), resolve: T(36),
    bells: [T(31), T(33), T(35)], snowFalls: T(36), collapse: T(41), flameLeaves: T(43), windowArrive: T(47), end: barStart[BARS + 1],
    flames: { depart: DEP.map(([b, e]) => T(b, e)), merge: T(11), swallowed: T(12, 3) },
    shots: [
      shot('S02', '缺一块的星空', 1, 5), shot('S03', '五团火出发', 5, 9), shot('S04', '擦肩', 9, 10.5), shot('S05', '汇入', 10.5, 13),
      shot('S06', '第1跳·唤醒自身', 13, 14.5), shot('S07', '霜壳', 14.5, 17), shot('S08', '匹配剪辑→巨树', 17, 19),
      shot('S09', '第2跳·唤醒大地', 19, 21), shot('S10', '生长', 21, 24), shot('S11', '第3跳·改变天地', 24, 26),
      shot('S12', '仰望', 26, 29), shot('S13', '万物静止', 29, 30), shot('S14', '显现·重击', 30, 31),
      shot('S15', '标志性画面', 31, 34), shot('S16', '影子的世界', 34, 36), shot('S17', '温柔', 36, 38),
      shot('S18', '小鹿走近', 38, 40), shot('S19', '神变小', 40, 45), shot('S20', '回望→谢幕', 45, 49),
    ],
  };
  return { tracks, sfx, cue };
}
