// 可选的附加层：只有本机放了附加内容、并且这次是带附加层打开的，才会加载；否则什么都不做，也不占首屏。
// 每个场景在搭好以后调用 attachExtras(名字, 场景里的东西)，每帧调用返回值的 update。
const found = import.meta.glob('./encore/extras.js');
const load = found['./encore/extras.js'];

function enabled() {
  try {
    if (new URLSearchParams(location.search).has('x')) localStorage.setItem('noel-x', '1');
    return localStorage.getItem('noel-x') === '1';
  } catch { return false; }
}

export function attachExtras(where, ctx) {
  const box = { update() {} };
  if (load && enabled()) {
    load().then(m => { const h = m.attach && m.attach(where, ctx); if (h && h.update) box.update = h.update; }).catch(() => {});
  }
  return box;
}

// 需要在场景开始前就拿到附加内容的地方（等它加载完）：没有就是 null
export async function loadExtras(where, ctx) {
  if (!load || !enabled()) return null;
  try { const m = await load(); return (m.attach && m.attach(where, ctx)) || null; } catch { return null; }
}
