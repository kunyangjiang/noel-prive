// 节目单：猫推出来的那一张，点开是一份印刷的剧场节目单（三页，左右翻）。
// 封面的小字、封面的一句、最后一页的话都可以换（text）；最后一页的 Merry Christmas 先用手写体字体。
import { onTap } from '../icons.js';

const CAST = [
  ['The Lantern', 'Carried the whole show. Quite literally.'],
  ['The Cat', 'Skipped every rehearsal. Brilliant anyway.'],
  ['The Bird', 'Has not fully recovered from Act I.'],
  ['The Shadow Deer', 'Two sticks, a great deal of patience.'],
  ['The Little Deer', 'Still finding snow in odd places.'],
  ['The Glass Tree', 'Lost a piece during the bow. Nobody saw. Everybody saw.'],
];

export const PROGRAMME_TEXT = {
  kick: 'TONIGHT ONLY · ONE PERFORMANCE',
  cover: 'Thank you for coming.',
  note: 'The company thanks you<br>for watching,<br>and wishes you',
};
export function openProgramme({ text = PROGRAMME_TEXT, onClose }) {
  text = { ...PROGRAMME_TEXT, ...text };
  const css = document.createElement('style');
  css.textContent = `
  .pg-veil{position:fixed;inset:0;z-index:90;background:rgba(6,5,8,.55);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .6s;touch-action:none}
  .pg-veil.on{opacity:1}
  .pg-card{width:min(80vw,330px);aspect-ratio:3/4.3;position:relative;background:#f1e4c4;color:#3a2414;
    box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 60px rgba(120,80,30,.18);border-radius:2px;
    font-family:Georgia,"Times New Roman",serif;transform:translateY(16px) rotate(-1.2deg);transition:transform .7s cubic-bezier(.2,.8,.2,1)}
  .pg-veil.on .pg-card{transform:none}
  .pg-card::before{content:"";position:absolute;inset:10px;border:1.5px solid #8e1a22;pointer-events:none}
  .pg-card::after{content:"";position:absolute;inset:14px;border:.5px solid rgba(142,26,34,.5);pointer-events:none}
  .pg-page{position:absolute;inset:0;padding:38px 30px;display:flex;flex-direction:column;align-items:center;text-align:center;opacity:0;transition:opacity .5s;pointer-events:none}
  .pg-page.on{opacity:1}
  .pg-kick{font-size:9px;letter-spacing:.18em;white-space:nowrap;color:#8e1a22;margin-top:8px}
  .pg-title{font-size:30px;letter-spacing:.08em;margin:22px 0 4px;color:#2a160c}
  .pg-sub{font-style:italic;font-size:13px;color:#5a3a22}
  .pg-orn{margin:26px 0;width:70px;height:70px}
  .pg-small{font-size:10px;letter-spacing:.2em;color:#8e1a22;margin-top:auto}
  .pg-h{font-size:11px;letter-spacing:.3em;color:#8e1a22;margin:4px 0 16px}
  .pg-cast{width:100%;text-align:left}
  .pg-cast div{display:flex;flex-direction:column;padding:6px 0;border-bottom:.5px dotted rgba(90,58,34,.45)}
  .pg-cast b{font-weight:normal;font-size:13px;letter-spacing:.04em}
  .pg-cast i{font-size:11px;color:#6a4a32;margin-top:2px}
  .pg-note{font-size:14px;line-height:1.7;margin-top:30%;color:#2a160c}
  .pg-hand{margin-top:22px;width:100%;height:70px}
  .pg-hand text{font-family:"Segoe Script","Snell Roundhand","Apple Chancery","Brush Script MT",cursive;font-size:25px;fill:transparent;stroke:#2a3a6a;stroke-width:.7;stroke-dasharray:600;stroke-dashoffset:600}
  .pg-page.on .pg-hand text{animation:pgw 3.2s .6s ease forwards}
  @keyframes pgw{60%{fill:transparent}to{stroke-dashoffset:0;fill:#2a3a6a}}
  .pg-nav{position:absolute;bottom:-46px;left:0;right:0;display:flex;justify-content:center;gap:10px}
  .pg-nav i{width:6px;height:6px;border-radius:50%;background:rgba(241,228,196,.35)}
  .pg-nav i.on{background:#f1e4c4}
  .pg-close{position:absolute;top:-44px;right:-4px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(10,12,18,.55);color:#f4ecdc;font-size:18px;line-height:34px}`;
  document.head.appendChild(css);
  const veil = document.createElement('div'); veil.className = 'pg-veil';
  veil.innerHTML = `<div class="pg-card">
    <div class="pg-page on">
      <div class="pg-kick">${text.kick}</div>
      <div class="pg-title">NOËL PRIVÉ</div>
      <div class="pg-sub">A Christmas Play in Five Acts</div>
      <svg class="pg-orn" viewBox="0 0 70 70"><g fill="none" stroke="#8e1a22" stroke-width="1.1">
        <path d="M35 8v6M27 14h16M28 14c-2 4-3 8-3 13v20h20V27c0-5-1-9-3-13"/><rect x="24" y="47" width="22" height="4"/><path d="M35 26c-4 5-4 10 0 14 4-4 4-9 0-14z" fill="#e2a040" stroke="#8e1a22"/></g></svg>
      <div class="pg-sub">${text.cover}</div>
      <div class="pg-small">TAP TO TURN</div>
    </div>
    <div class="pg-page">
      <div class="pg-h">THE COMPANY</div>
      <div class="pg-cast">${CAST.map(([n, d]) => `<div><b>${n}</b><i>${d}</i></div>`).join('')}</div>
    </div>
    <div class="pg-page">
      <div class="pg-note">${text.note}</div>
      <svg class="pg-hand" viewBox="0 0 260 70"><text x="130" y="46" text-anchor="middle">Merry Christmas</text></svg>
    </div>
    <div class="pg-nav"><i class="on"></i><i></i><i></i></div>
    <button class="pg-close" aria-label="合上">×</button>
  </div>`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  const pages = [...veil.querySelectorAll('.pg-page')], dots = [...veil.querySelectorAll('.pg-nav i')];
  let i = 0, closed = false;
  const show = k => { i = Math.max(0, Math.min(pages.length - 1, k)); pages.forEach((p, j) => p.classList.toggle('on', j === i)); dots.forEach((d, j) => d.classList.toggle('on', j === i)); };
  const close = () => { if (closed) return; closed = true; veil.classList.remove('on'); setTimeout(() => { veil.remove(); css.remove(); }, 700); onClose && onClose(); };
  let sx = null;
  veil.addEventListener('pointerdown', e => { sx = e.clientX; });
  veil.addEventListener('pointerup', e => {
    if (sx === null || e.target.closest('.pg-close')) return;
    const d = e.clientX - sx; sx = null;
    if (Math.abs(d) > 40) show(i + (d < 0 ? 1 : -1));
    else if (e.clientX < innerWidth * .3) show(i - 1); else show(i + 1);
  });
  onTap(veil.querySelector('.pg-close'), close);
  return { close };
}
