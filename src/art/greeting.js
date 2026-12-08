// 结尾的祝福：单线连笔的 Merry Christmas，手写字形（不用字体文件），像用光一笔写出来。
// 字形坐标：基线 y=40，x 高 30，升部 15，降部 52。小写字母从前一个字的出笔点 (0,38.5) 接进来，到 (w,38.5) 出笔。
const G = {
  M: { w: 22, d: 'M1,40 C3,30 4.6,20 6.4,15.5 C7.2,13.6 8.4,14 8.6,16.4 L10,39 C11,30 13,20 15.6,15.6 C16.6,14 17.8,14.4 17.8,17 L18,37 C18,39.6 20,40.2 22,38.5' },
  C: { w: 14, d: 'M13,19 C11.6,15.4 7,15 4.4,18.6 C1.2,23 0.8,33 3.6,37.8 C6,41.4 10.4,40.6 14,38.5' },
  e: { w: 9, d: 'C2.5,37 6.5,34 6.8,31.6 C7,29.6 5,29 3.6,30.4 C1.8,32.4 1.6,36.6 3,38.8 C4.2,40.6 7,40.4 9,38.5' },
  r: { w: 8, d: 'C1,35 1.6,32 2,30 C3,31.2 4.2,31.4 5.4,30.4 C5.2,33 5.2,36.5 5.6,38.2 C6,39.6 7,39.6 8,38.5' },
  y: { w: 11, d: 'C1,35.5 1.4,32 2,30 L2,35.5 C2,39.6 6.6,40 7.4,35.6 L7.6,30 L7.6,45 C7.6,52.5 2,53 2.2,49.4 C2.4,46.2 7,43 11,40' },
  i: { w: 5, d: 'C1,35.5 1.6,32 2.2,30 L2.2,37.2 C2.2,39.6 3.6,40 5,38.5', extra: [[2.7, 26.2]] },
  s: { w: 8, d: 'C1.4,35 2.6,32 3.4,30 C3.6,32.4 6.8,34 6.2,37.4 C5.8,40 2.6,40.4 1.4,38.6 C3,40.2 6,39.8 8,38.5' },
  t: { w: 6, d: 'C1,35 1.8,30 2.4,24 L2.4,37 C2.4,39.6 4.4,40 6,38.5', cross: [0, 30, 5.4, 30] },
  m: { w: 14, d: 'C1,35 1.4,32 1.8,30 L1.8,40 C2,34 3.4,30 5,30 C6.6,30 6.8,32 6.8,34 L6.8,40 C7,34 8.4,30 10,30 C11.6,30 11.8,32 11.8,34 L11.8,37.4 C11.8,39.6 13,40 14,38.5' },
  a: { w: 9, d: 'C1.5,34 3.5,31 6,30.4 C3.6,29.4 1,31 1,35 C1,39.6 5,40.4 6.6,35.6 L6.8,30 L6.8,37.4 C6.8,39.6 8,40 9,38.5' },
  h: { w: 10, d: 'C1.5,32 3.2,24 3.2,19 C3.2,15 1,15 1,19 L1.2,40 C1.6,34 3,30 5,30 C6.8,30 7.2,31.6 7.2,34 L7.2,37.4 C7.2,39.6 8.6,40 10,38.5' },
};

// 把字形里的 x 坐标整体平移
const shift = (d, ox) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${(+x + ox).toFixed(2)},${y}`);

/** 一个词 → { main: 连笔主线, marks: [i 点、t 横] , w } */
function word(text, x0) {
  let x = x0, d = '', marks = [];
  [...text].forEach((ch, k) => {
    const g = G[ch];
    if (k === 0 && !g.d.startsWith('M')) d += `M${x},38.5 `;
    d += shift(g.d, x) + ' ';
    if (g.extra) g.extra.forEach(([ex, ey]) => marks.push({ dot: [ex + x, ey] }));
    if (g.cross) { const [a, b, c, e] = g.cross; marks.push({ line: [a + x, b, c + x, e] }); }
    x += g.w;
  });
  return { d, marks, end: x };
}

// 同一行字的笔画（给节目单最后一页用墨水再写一遍）：两支笔，各自的主线之后是 i 点、t 横
export function greetingStrokes() {
  const w1 = word('Merry', 0), w2 = word('Christmas', w1.end + 7), tracks = [[{ d: w1.d, w: 1.15 }], [{ d: w2.d, w: 1.15 }]];
  [[w1.marks, 0], [w2.marks, 1]].forEach(([ms, k]) => ms.forEach(m => tracks[k].push(m.dot ? { d: `M${m.dot[0]},${m.dot[1]} l.01,0`, w: 1.8 } : { d: `M${m.line[0]},${m.line[1]} L${m.line[2]},${m.line[3]}`, w: 1.05 })));
  return { tracks, W: w2.end + 4 };
}

const NS = 'http://www.w3.org/2000/svg';
export function showGreeting(host = document.body, { from = null, speed = 1, onInk = null, onDone = null, more = null, instant = false } = {}) {   // instant：不写，直接是写完、发着光的样子   // more：可选的第二行 { glyphs: {字: {w, d}}, text, scale }，在主行写完后由第三支笔接着写在下面   // onInk(k, on)：笔 k 此刻是否贴着在写；onDone：最后一笔写完的那一刻
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'greeting';
  const w1 = word('Merry', 0), w2 = word('Christmas', w1.end + 7);
  const W = w2.end + 4;
  const s2 = more ? more.scale || .6 : 0, H2 = more ? 25 * s2 + 15 : 0;
  svg.setAttribute('viewBox', `-4 10 ${W + 8} ${46 + H2}`);
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', 'translate(6,0) skewX(-12)');
  svg.appendChild(g);
  const strokes = [];
  const mk = (tag, attrs, parent = g) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); parent.appendChild(e); return e; };
  // 两支笔同时写：一支写 Merry，一支写 Christmas，各自写完再点 i、划 t
  const tracks = [[], []];
  const add = (d, w, k) => { const p = mk('path', { d, fill: 'none', stroke: '#ecd28e', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); strokes.push(p); tracks[k].push(p); return p; };
  add(w1.d, 1.15, 0); add(w2.d, 1.15, 1);
  [[w1.marks, 0], [w2.marks, 1]].forEach(([ms, k]) => ms.forEach(m => {
    if (m.dot) add(`M${m.dot[0]},${m.dot[1]} l.01,0`, 1.8, k);
    else add(`M${m.line[0]},${m.line[1]} L${m.line[2]},${m.line[3]}`, 1.05, k);
  }));
  if (more) {   // 第二行：每个字母各一笔，整行居中在主行下面
    tracks.push([]);
    const chars = Array.isArray(more.text) ? more.text : [...more.text], gap = 3, w2r = chars.reduce((a, ch) => a + (more.glyphs[ch]?.w || 8), 0) + gap * (chars.length - 1);
    let x = W / 2 - 4 - w2r * s2 / 2; const oy = 58 - 15 * s2;   // 顶在 y=58：让开 Merry 里 y 的下伸笔画（到 y≈53）
    chars.forEach(ch => { const gl = more.glyphs[ch]; if (!gl || !gl.d) { x += ((gl ? gl.w : 8) + gap) * s2; return; }   /* 空格 */
      add(gl.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${(+a * s2 + x).toFixed(2)},${(+b * s2 + oy).toFixed(2)}`), 1.15 * Math.max(.75, s2 * 1.2), 2);
      x += (gl.w + gap) * s2; });
  }
  // 笔尖：两粒光，各带一小段光晕
  const defs = mk('defs', {}, svg);
  const rg = mk('radialGradient', { id: 'penglow' }, defs);
  mk('stop', { offset: '0', 'stop-color': '#ffe9b0', 'stop-opacity': '.9' }, rg);
  mk('stop', { offset: '1', 'stop-color': '#ffb050', 'stop-opacity': '0' }, rg);
  const pens = tracks.map(() => ({ pen: mk('circle', { r: 1.1, fill: '#fff6dc', opacity: 0 }), halo: mk('circle', { r: 4, fill: 'url(#penglow)', opacity: 0 }) }));
  svg.style.opacity = '1';
  host.appendChild(svg);
  strokes.forEach(p => { const L = p.getTotalLength() + .5; p.__L = L; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.opacity = '0'; });   // 还没写到的笔画完全藏起来（圆头会在起笔处先露出一个点）
  if (instant) { strokes.forEach(p => { p.style.strokeDashoffset = '0'; p.style.opacity = ''; }); svg.classList.add('glow'); return svg; }

  // 两粒光从顶星落下来（屏幕坐标 → 这张 svg 的坐标），各自落到自己第一笔的起点
  const ctm = () => g.getScreenCTM();
  const toLocal = (x, y) => { const m = ctm().inverse(); return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; };
  const SPEED = 62 * 1.1 * speed;                             // 笔速（字形单位/秒）
  const fall = 1.6;
  const ease = u => u * u * (3 - 2 * u);
  // 两支笔同时写完：Christmas 那支按 SPEED 写，Merry 那支按比例放慢
  const PAUSE = .1, dur = tr => tr.reduce((a, p) => a + p.__L, 0) / SPEED + PAUSE * (tr.length - 1);
  const T = Math.max(...tracks.slice(0, 2).map(dur));
  const speedOf = tr => tr.reduce((a, p) => a + p.__L, 0) / Math.max(.1, T - PAUSE * (tr.length - 1));
  const st = tracks.map((tr, k) => {
    const start = tr[0].getPointAtLength(0);
    const src = from ? toLocal(from[0], from[1]) : [start.x - 20, start.y - 60];
    if (k === 2) return { tr, start, src: null, si: 0, strokeStart: fall + .2 + T + .9, glide: fall + .2 + T + .25, done: false, bend: 8, v: SPEED, gap: .45 };   // 字母连成一笔；写完提笔停一下再画爱心   // 第二行：主行写完，Christmas 那支笔滑下来接着写
    return { tr, start, src, si: 0, strokeStart: fall + .2, done: false, bend: k ? -16 : 16, v: speedOf(tr) };
  });
  // 第二行按手写的节奏走：直线快、转弯慢，起笔收笔慢（不是匀速描线）
  const pace = (p, v) => {
    const L = p.__L - .5, N = Math.max(24, Math.round(L * 3)), ts = [0], ls = [0];
    let prev = null, T2 = 0;
    for (let i = 1; i <= N; i++) {
      const l0 = L * (i - 1) / N, l1 = L * i / N, a = p.getPointAtLength(l0), b = p.getPointAtLength(l1), c = p.getPointAtLength(Math.min(L, l1 + L / N));
      const d1 = Math.atan2(b.y - a.y, b.x - a.x), d2 = Math.atan2(c.y - b.y, c.x - b.x);
      let turn = Math.abs(d2 - d1); if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (Math.hypot(b.x - a.x, b.y - a.y) > L / N * 3) turn = 0;          // 跳笔（子路径之间）不算转弯
      const u = i / N, edge = Math.min(1, u / .08, (1 - u) / .1);
      let sp = v * (.42 + .58 * Math.exp(-turn * 9)) * (.45 + .55 * edge);
      if (prev !== null) sp = prev + (sp - prev) * .35;                     // 速度平滑地变，手不会突然加减速
      prev = sp; T2 += (l1 - l0) / sp; ts.push(T2); ls.push(l1);
    }
    p.__pace = { ts, ls, T: T2 };
  };
  const lenAt = (p, e) => { const { ts, ls, T } = p.__pace; if (e >= T) return p.__L; let i = 1; while (ts[i] < e) i++; const f = (e - ts[i - 1]) / (ts[i] - ts[i - 1]); return ls[i - 1] + (ls[i] - ls[i - 1]) * f; };
  if (tracks[2]) tracks[2].forEach(p => pace(p, SPEED * (more.slow || .55)));
  const put = (P, x, y, a) => { P.pen.setAttribute('cx', x); P.pen.setAttribute('cy', y); P.halo.setAttribute('cx', x); P.halo.setAttribute('cy', y); P.pen.setAttribute('opacity', a); P.halo.setAttribute('opacity', a); };
  let t0 = null, glowed = false;
  function tick(ms) {
    if (t0 === null) t0 = ms;
    const t = (ms - t0) / 1000;
    st.forEach((S, k) => {
      const P = pens[k];
      if (S.done) return;
      if (S.glide !== undefined && S.si === 0 && t < S.strokeStart) {   // 第三支笔：从 Christmas 写完的地方滑到第二行的起笔处
        if (t < S.glide) return;
        if (!S.src) { const e = st[1].tr[0]; const q = e.getPointAtLength(e.__L - .5); S.src = [q.x, q.y]; }
        const u = ease(Math.min(1, (t - S.glide) / (S.strokeStart - S.glide)));
        put(P, S.src[0] + (S.start.x - S.src[0]) * u - Math.sin(u * Math.PI) * S.bend, S.src[1] + (S.start.y - S.src[1]) * u, Math.min(1, (t - S.glide) * 4));
      } else if (t < fall) {                                 // 下落：两条往不同方向微弯的弧
        const u = ease(t / fall);
        put(P, S.src[0] + (S.start.x - S.src[0]) * u + Math.sin(u * Math.PI) * S.bend, S.src[1] + (S.start.y - S.src[1]) * u, Math.min(1, t * 3));
      } else if (S.si < S.tr.length) {
        const p = S.tr[S.si], L = p.__L, e = t - S.strokeStart, d = p.__pace ? (e < 0 ? -1 : lenAt(p, e)) : Math.min(L, e * S.v);
        p.style.strokeDashoffset = L - Math.max(0, d); if (d > 0) p.style.opacity = '';
        const q = p.getPointAtLength(Math.max(0, Math.min(d, L - .5)));
        put(P, q.x, q.y, 1);
        onInk?.(Math.min(k, 1), d > 0 && d < L);
        if (d >= L) { S.si++; S.strokeStart = t + (S.gap ?? PAUSE); }
      } else { S.done = true; put(P, 0, 0, 0); onInk?.(Math.min(k, 1), false); }
    });
    if (st.every(S => S.done)) { if (!glowed) { glowed = true; svg.classList.add('glow'); onDone?.(); } return; }   // 写完：整行字的光慢慢起来
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return svg;
}