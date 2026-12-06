// 入口：默认是整条旅程（窗前开场 → 第 1–5 关 → 窗前结尾）；?classic 是原来完整的窗前版；?scene=ice 直接进冰原（调试用）
const q = new URLSearchParams(location.search);
if (q.has('cross')) {
  import('./slice/cross.js').then(m => m.startCross());
} else if (q.has('glass')) {
  import('./slice/glass.js').then(m => m.startGlass());
} else if (q.has('theatre')) {
  import('./slice/theatre.js').then(m => m.startTheatre());
} else if (q.has('puppet')) {
  import('./slice/puppet.js').then(m => m.startPuppet());
} else if (q.has('slice')) {
  import('./slice/main.js').then(m => m.startSlice());
} else if (q.has('gb')) {
  import('./greybox/main.js').then(m => m.startGreybox());
} else if (q.get('scene') === 'greet') {
  document.getElementById('stage').style.display = 'none';
  document.body.style.background = '#05080b';
  import('./art/greeting.js').then(m => m.showGreeting());
} else if (q.get('scene') === 'ice') {
  Promise.all([import('./scenes/ice.js'), import('./audio.js')]).then(([{ createIce }, { createAudio }]) => {
    document.getElementById('stage').style.display = 'none';
    const audio = createAudio();
    const ice = createIce(document.body, audio, { intro: q.has('intro'), onDone: from => import('./art/greeting.js').then(m => m.showGreeting(document.body, { from })) });
    if (q.has('debug')) {
      const dbg = document.getElementById('dbg'); dbg.hidden = false;
      setInterval(() => { dbg.textContent = `${ice.fps.toFixed(0)} fps · 光带 ${(ice.progress * 100).toFixed(0)}%`; }, 500);
      window.__ice = ice;
    }
    if (q.has('auto')) { const id = setInterval(() => { ice.advance(.006); if (ice.progress >= 1) clearInterval(id); }, 50); }
  });
} else if (q.has('epilogue')) {             // 直接从结尾开始（光从第 5 关回到窗前）
  window.__noelFlow = 'journey';
  import('./main.js').then(() => setTimeout(() => window.__noelWindow.epilogue(), 400));
} else if (q.has('classic')) {
  import('./main.js');                     // 原来上线的版本：窗前 → 冰原 → 祝福
} else {
  // 整条旅程：窗前开场 → 第 1–5 关 → 回到窗前结尾。刷新时接着上次到的那一关（那一段）的开头
  window.__noelJourney = true;
  import('./progress.js').then(({ load }) => {
    const p = load();
    import('./nav.js').then(m => m.mountNav());
    if (!p) { window.__noelFlow = 'journey'; import('./main.js'); return; }
    if (p.at === 'L1') import('./slice/theatre.js').then(m => m.startTheatre());
    else if (p.at === 'L2') import('./slice/puppet.js').then(m => m.startPuppet({ stage: p.sub }));
    else if (p.at === 'L3' || p.at === 'L4') import('./slice/main.js').then(m => m.startSlice({ seg: p.at === 'L3' ? 0 : Math.max(1, p.sub) }));
    else if (p.at === 'L5') import('./slice/cross.js').then(m => m.startCross());
    else { window.__noelFlow = 'journey'; import('./main.js').then(() => setTimeout(() => window.__noelWindow.epilogue(), 400)); }
  });
}
