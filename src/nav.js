// 左上角一个很淡的小记号（和关卡里「重来这一段」「提示」同一套细线）：点开是「回到上一关」和「从头开始」。
// 窗前开场时没有进度，不显示；进了第 1 关才出现。「从头开始」要点两次，免得误触把进度清掉。
import { load, previous, goTo, cleared } from './progress.js';
import { ICONS, ICON_BTN, onTap } from './icons.js';

export function mountNav() {
  const css = document.createElement('style');
  css.textContent = `
  .nv-btn{position:fixed;z-index:60;top:calc(14px + env(safe-area-inset-top));left:12px;border:0;padding:0;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .8s;${ICON_BTN};background-image:${ICONS.menu('#f4ecdc')}}
  .nv-btn.on{opacity:.92;pointer-events:auto}
  .nv-veil{position:fixed;inset:0;z-index:61;display:none;touch-action:none}
  .nv-veil.on{display:block}
  .nv-card{position:absolute;left:14px;top:calc(60px + env(safe-area-inset-top));min-width:180px;padding:6px 0;background:rgba(14,18,26,.92);border:1px solid rgba(227,199,124,.4);border-radius:10px;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;opacity:0;transform:translateY(-6px);transition:all .25s}
  .nv-veil.on .nv-card{opacity:1;transform:none}
  .nv-card button{display:block;width:100%;text-align:left;background:none;border:0;padding:12px 18px;color:#ece6da;font-size:15px;cursor:pointer}
  .nv-card button+button:not([style*=none]){border-top:1px solid rgba(227,199,124,.18)}
  .nv-card button[style*=none]+button{border-top:0}
  .nv-card button.warn{color:#ffd98a}
  .nv-ch{display:none;border-top:1px solid rgba(227,199,124,.32);padding-top:4px;margin-top:2px}
  .nv-ch.on{display:block}
  .nv-ch small{display:block;padding:8px 18px 2px;font-size:11px;letter-spacing:.08em;color:rgba(236,230,218,.5)}
  .nv-ch button{padding:9px 18px;font-size:14px}
  .nv-ch button.cur{color:#ffd98a}`;
  document.head.appendChild(css);

  const btn = document.createElement('button');
  btn.className = 'nv-btn'; btn.setAttribute('aria-label', '章节'); btn.innerHTML = '';
  const veil = document.createElement('div'); veil.className = 'nv-veil';
  // 通关以后多一段"选一场"：开场、五关、圣诞树、谢幕（sub 9：直接停在合上的窗前谢幕）
  // 玻璃球（木雕一段 + 毛毡三段）对玩家是同一关：内部仍记作 L3 / L4，菜单里合成「玻璃球」一项
  const CH = [['窗前', null], ['纸剧场', { at: 'L1', sub: 0 }], ['皮影', { at: 'L2', sub: 0 }], ['玻璃球', { at: 'L3', sub: 0 }],
    ['彩色玻璃', { at: 'L5', sub: 0 }], ['圣诞树', { at: 'epi', sub: 0 }], ['谢幕', { at: 'epi', sub: 9 }]];   // 不写序号，每一场直接用名字
  const same = (c, p) => (c.at === p.at || (c.at === 'L3' && p.at === 'L4')) && (c.sub === 9) === (p.sub === 9);
  veil.innerHTML = '<div class="nv-card"><button data-k="back"></button><button data-k="restart">从头开始</button><div class="nv-ch"><small>选一场</small>'
    + CH.map(([n], i) => `<button data-c="${i}">${n}</button>`).join('') + '</div></div>';
  document.body.append(btn, veil);
  const back = veil.querySelector('[data-k=back]'), restart = veil.querySelector('[data-k=restart]');
  let armed = false;

  const ch = veil.querySelector('.nv-ch');
  const show = () => btn.classList.toggle('on', !!load() || cleared());
  show(); addEventListener('noel-progress', show);

  const close = () => { veil.classList.remove('on'); armed = false; restart.textContent = '从头开始'; restart.classList.remove('warn'); };
  onTap(btn, () => {
    const p = load(); if (!p && !cleared()) return;
    back.textContent = '回到上一关'; back.style.display = !p || p.at === 'L1' ? 'none' : '';
    ch.classList.toggle('on', cleared());
    ch.querySelectorAll('button').forEach(b => { const c = CH[+b.dataset.c][1]; b.classList.toggle('cur', p ? !!c && same(c, p) : !c); });   // 第 1 关的上一步就是窗前，和「从头开始」一样，只留一个
    veil.classList.add('on');
  });
  veil.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === veil) close(); });
  ch.querySelectorAll('button').forEach(b => onTap(b, () => goTo(CH[+b.dataset.c][1])));
  onTap(back, () => { const p = load(); if (p) goTo(previous(p)); });
  onTap(restart, () => {
    if (!armed) { armed = true; restart.textContent = '再点一次，从头开始'; restart.classList.add('warn'); return; }
    goTo(null);
  });
}
