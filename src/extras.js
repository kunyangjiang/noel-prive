// 可选的附加层。没有附加层时这里什么都不做，也不占首屏。
// 两种来源：
//  - 开发时：本机有 ./encore/ 文件夹，并且用 ?x 打开过；
//  - 上线后：链接 # 后面带口令。口令只在浏览器里用来解开 /encore.bin（服务器看不到 # 后面的内容）；解不开就当没有。
// 每个场景在搭好以后调用 attachExtras(名字, 场景里的东西)，每帧调用返回值的 update。
const local = import.meta.env.DEV ? import.meta.glob('./encore/extras.js') : {};
const loadLocal = local['./encore/extras.js'];
const KEY = 'noel-k';

function token() {
  try {
    const h = location.hash.slice(1);
    if (h && /^[A-Za-z0-9_-]{16,64}$/.test(h)) {
      localStorage.setItem(KEY, h);
      history.replaceState(null, '', location.pathname + location.search);   // 地址栏里不留口令
    }
    return localStorage.getItem(KEY);
  } catch { return null; }
}
function devEnabled() {
  try {
    if (new URLSearchParams(location.search).has('x')) localStorage.setItem('noel-x', '1');
    return localStorage.getItem('noel-x') === '1';
  } catch { return false; }
}

const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function openSealed(tk) {
  const res = await fetch(import.meta.env.BASE_URL + 'encore.bin', { cache: 'no-cache' });
  if (!res.ok) return null;
  const box = JSON.parse(await res.text());
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(tk), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(box.salt), iterations: box.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const code = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(box.iv) }, key, b64(box.data)));
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ url); } finally { URL.revokeObjectURL(url); }
}

let mod = null;
function load() {
  if (mod) return mod;
  let get = null;
  if (loadLocal && devEnabled()) get = loadLocal;
  else { const tk = token(); if (tk && crypto?.subtle) get = () => openSealed(tk).catch(() => { try { localStorage.removeItem(KEY); } catch { /* 无妨 */ } return null; }); }
  if (!get) return (mod = Promise.resolve(null));
  // 附加层要用的几个游戏里的小工具，由这里传进去
  mod = Promise.all([get(), import('./slice/geom.js'), import('./slice/world.js'), import('./curtain/figures.js')])
    .then(([m, geom, world, fig]) => { if (!m) return null; m.init?.({ X: geom.X, Y: geom.Y, FLOOR_Y: world.FLOOR_Y, paper: fig.paper, U: fig.U }); return m; })
    .catch(() => null);
  return mod;
}

export function attachExtras(where, ctx) {
  const box = { update() {} };
  load().then(m => { const h = m && m.attach && m.attach(where, ctx); if (h && h.update) box.update = h.update; }).catch(() => {});
  return box;
}

// 马上就能知道"可能有附加层"（存过口令、链接带口令、或本机开发打开过 ?x）：不用等解开
export function mayHaveExtras() { return !!((loadLocal && devEnabled()) || token()); }

// 需要在场景开始前就拿到附加内容的地方（等它加载完）：没有就是 null
export async function loadExtras(where, ctx) {
  const m = await load();
  try { return (m && m.attach && m.attach(where, ctx)) || null; } catch { return null; }
}
