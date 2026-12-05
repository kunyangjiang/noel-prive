// 入口：?scene=ice 直接进冰原（调试用），否则从窗前开始
const q = new URLSearchParams(location.search);
if (q.get('scene') === 'greet') {
  document.getElementById('stage').style.display = 'none';
  document.body.style.background = '#05080b';
  import('./art/greeting.js').then(m => m.showGreeting());
} else if (q.get('scene') === 'village') {
  Promise.all([import('./scenes/village.js'), import('./audio.js')]).then(([{ createVillage }, { createAudio }]) => {
    document.getElementById('stage').style.display = 'none';
    const v = createVillage(document.body, createAudio(), { onDone: () => console.log('village done') });
    window.__v = v;
  });
} else if (q.get('scene') === 'ice') {
  Promise.all([import('./scenes/ice.js'), import('./audio.js')]).then(([{ createIce }, { createAudio }]) => {
    document.getElementById('stage').style.display = 'none';
    const audio = createAudio();
    const ice = createIce(document.body, audio);
    if (q.has('debug')) {
      const dbg = document.getElementById('dbg'); dbg.hidden = false;
      setInterval(() => { dbg.textContent = `${ice.fps.toFixed(0)} fps · 光带 ${(ice.progress * 100).toFixed(0)}%`; }, 500);
      window.__ice = ice;
    }
    if (q.has('auto')) { const id = setInterval(() => { ice.advance(.006); if (ice.progress >= 1) clearInterval(id); }, 50); }
  });
} else {
  import('./main.js');
}
