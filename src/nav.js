// 左上角一个很淡的小记号（和关卡里「重来这一段」「提示」同一套细线）：点开是「回到上一关」和「从头开始」。
// 窗前开场时没有进度，不显示；进了第 1 关才出现。「从头开始」要点两次，免得误触把进度清掉。
import { load, previous, goTo } from './progress.js';

export function mountNav() {
  const css = document.createElement('style');
  css.textContent = `
  .nv-btn{position:fixed;z-index:60;top:calc(14px + env(safe-area-inset-top));left:12px;width:40px;height:40px;background:none;border:0;padding:0;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .8s}
  .nv-btn.on{opacity:.5;pointer-events:auto}
  .nv-btn i{position:absolute;left:12px;width:16px;height:1.6px;background:#9aa3b0;border-radius:1px}
  .nv-btn i:nth-child(1){top:13px}.nv-btn i:nth-child(2){top:19px}.nv-btn i:nth-child(3){top:25px}
  .nv-veil{position:fixed;inset:0;z-index:61;display:none}
  .nv-veil.on{display:block}
  .nv-card{position:absolute;left:14px;top:calc(60px + env(safe-area-inset-top));min-width:180px;padding:6px 0;background:rgba(14,18,26,.92);border:1px solid rgba(227,199,124,.4);border-radius:10px;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;opacity:0;transform:translateY(-6px);transition:all .25s}
  .nv-veil.on .nv-card{opacity:1;transform:none}
  .nv-card button{display:block;width:100%;text-align:left;background:none;border:0;padding:12px 18px;color:#ece6da;font-size:15px;cursor:pointer}
  .nv-card button+button:not([style*=none]){border-top:1px solid rgba(227,199,124,.18)}
  .nv-card button[style*=none]+button{border-top:0}
  .nv-card button.warn{color:#ffd98a}`;
  document.head.appendChild(css);

  const btn = document.createElement('button');
  btn.className = 'nv-btn'; btn.setAttribute('aria-label', '章节'); btn.innerHTML = '<i></i><i></i><i></i>';
  const veil = document.createElement('div'); veil.className = 'nv-veil';
  veil.innerHTML = '<div class="nv-card"><button data-k="back"></button><button data-k="restart">从头开始</button></div>';
  document.body.append(btn, veil);
  const back = veil.querySelector('[data-k=back]'), restart = veil.querySelector('[data-k=restart]');
  let armed = false;

  const show = () => btn.classList.toggle('on', !!load());
  show(); addEventListener('noel-progress', show);

  const close = () => { veil.classList.remove('on'); armed = false; restart.textContent = '从头开始'; restart.classList.remove('warn'); };
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.onclick = () => {
    const p = load(); if (!p) return;
    back.textContent = '回到上一关'; back.style.display = p.at === 'L1' ? 'none' : '';   // 第 1 关的上一步就是窗前，和「从头开始」一样，只留一个
    veil.classList.add('on');
  };
  veil.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === veil) close(); });
  back.onclick = () => { const p = load(); if (p) goTo(previous(p)); };
  restart.onclick = () => {
    if (!armed) { armed = true; restart.textContent = '再点一次，从头开始'; restart.classList.add('warn'); return; }
    goTo(null);
  };
}
