// 节目单：猫推出来的那一张，点开是一份印刷的剧场节目单（三页，左右翻）。
// 封面的小字、封面的一句、最后一页的话都可以换（text）；最后一页的 Merry Christmas 和结尾窗上那行是同一套笔画，用墨水一笔一笔写出来。
import { onTap } from '../icons.js';
import { greetingStrokes } from '../art/greeting.js';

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
const HAND = greetingStrokes();
// auto：自己打开、自己翻页、写完停一会儿自己合上（谢幕全程不用点屏幕；点了也照样能翻）
export function openProgramme({ text = PROGRAMME_TEXT, onClose, auto = false }) {
  text = { ...PROGRAMME_TEXT, ...text };
  const css = document.createElement('style');
  css.textContent = `
  .pg-veil{position:fixed;inset:0;z-index:90;background:rgba(6,5,8,.55);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .6s;touch-action:none}
  .pg-veil.on{opacity:1}
  .pg-card{width:min(80vw,330px);aspect-ratio:3/4.3;position:relative;background:#f1e4c4 url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20width%3D%27160%27%20height%3D%27160%27%3E%3Cpath%20d%3D%27M20.0%2024.0l8.00%200.00M20.0%2024.0l4.00%206.93M20.0%2024.0l-4.00%206.93M20.0%2024.0l-8.00%200.00M20.0%2024.0l-4.00%20-6.93M20.0%2024.0l4.00%20-6.93M25.31%2025.78L24.40%2024.00L25.31%2022.22M21.11%2029.49L22.20%2027.81L24.20%2027.70M15.80%2027.70L17.80%2027.81L18.89%2029.49M14.69%2022.22L15.60%2024.00L14.69%2025.78M18.89%2018.51L17.80%2020.19L15.80%2020.30M24.20%2020.30L22.20%2020.19L21.11%2018.51%27%20stroke%3D%27%238e1a22%27%20stroke-width%3D%27.75%27%20fill%3D%27none%27%20stroke-linecap%3D%27round%27%20opacity%3D%270.15%27/%3E%3Cpolygon%20points%3D%2772.00%2C13.00%2072.74%2C14.98%2074.85%2C15.07%2073.20%2C16.39%2073.76%2C18.43%2072.00%2C17.26%2070.24%2C18.43%2070.80%2C16.39%2069.15%2C15.07%2071.26%2C14.98%27%20fill%3D%27%23c9963a%27%20opacity%3D%270.34%27/%3E%3Cpath%20d%3D%27M130.0%2072.0l6.00%200.00M130.0%2072.0l3.00%205.20M130.0%2072.0l-3.00%205.20M130.0%2072.0l-6.00%200.00M130.0%2072.0l-3.00%20-5.20M130.0%2072.0l3.00%20-5.20M133.98%2073.34L133.30%2072.00L133.98%2070.66M130.83%2076.12L131.65%2074.86L133.15%2074.78M126.85%2074.78L128.35%2074.86L129.17%2076.12M126.02%2070.66L126.70%2072.00L126.02%2073.34M129.17%2067.88L128.35%2069.14L126.85%2069.22M133.15%2069.22L131.65%2069.14L130.83%2067.88%27%20stroke%3D%27%23c9963a%27%20stroke-width%3D%27.75%27%20fill%3D%27none%27%20stroke-linecap%3D%27round%27%20opacity%3D%270.26%27/%3E%3Cpolygon%20points%3D%2742.00%2C77.60%2042.59%2C79.18%2044.28%2C79.26%2042.96%2C80.31%2043.41%2C81.94%2042.00%2C81.01%2040.59%2C81.94%2041.04%2C80.31%2039.72%2C79.26%2041.41%2C79.18%27%20fill%3D%27%238e1a22%27%20opacity%3D%270.17%27/%3E%3Cpath%20d%3D%27M74.0%20138.0l9.00%200.00M74.0%20138.0l4.50%207.79M74.0%20138.0l-4.50%207.79M74.0%20138.0l-9.00%200.00M74.0%20138.0l-4.50%20-7.79M74.0%20138.0l4.50%20-7.79M79.97%20140.01L78.95%20138.00L79.97%20135.99M75.25%20144.17L76.47%20142.29L78.72%20142.17M69.28%20142.17L71.53%20142.29L72.75%20144.17M68.03%20135.99L69.05%20138.00L68.03%20140.01M72.75%20131.83L71.52%20133.71L69.28%20133.83M78.72%20133.83L76.47%20133.71L75.25%20131.83%27%20stroke%3D%27%238e1a22%27%20stroke-width%3D%27.75%27%20fill%3D%27none%27%20stroke-linecap%3D%27round%27%20opacity%3D%270.12%27/%3E%3Cpolygon%20points%3D%27142.00%2C135.20%20142.69%2C137.05%20144.66%2C137.13%20143.12%2C138.36%20143.65%2C140.27%20142.00%2C139.18%20140.35%2C140.27%20140.88%2C138.36%20139.34%2C137.13%20141.31%2C137.05%27%20fill%3D%27%23c9963a%27%20opacity%3D%270.32%27/%3E%3Cpath%20d%3D%27M108%2029.5Q108%2034%20112.5%2034Q108%2034%20108%2038.5Q108%2034%20103.5%2034Q108%2034%20108%2029.5Z%27%20fill%3D%27%23c9963a%27%20opacity%3D%270.32%27/%3E%3Cpath%20d%3D%27M26%20120.4Q26%20124%2029.6%20124Q26%20124%2026%20127.6Q26%20124%2022.4%20124Q26%20124%2026%20120.4Z%27%20fill%3D%27%23c9963a%27%20opacity%3D%270.28%27/%3E%3Cpath%20d%3D%27M96%2097Q96%20100%2099%20100Q96%20100%2096%20103Q96%20100%2093%20100Q96%20100%2096%2097Z%27%20fill%3D%27%238e1a22%27%20opacity%3D%270.16%27/%3E%3Ccircle%20cx%3D%2710%27%20cy%3D%2784%27%20r%3D%271%27%20fill%3D%27%23c9963a%27%20opacity%3D%27.4%27/%3E%3Ccircle%20cx%3D%2784%27%20cy%3D%2748%27%20r%3D%27.9%27%20fill%3D%27%238e1a22%27%20opacity%3D%27.22%27/%3E%3Ccircle%20cx%3D%27150%27%20cy%3D%2718%27%20r%3D%27.9%27%20fill%3D%27%23c9963a%27%20opacity%3D%27.4%27/%3E%3Ccircle%20cx%3D%27122%27%20cy%3D%27118%27%20r%3D%271%27%20fill%3D%27%23c9963a%27%20opacity%3D%27.35%27/%3E%3C/svg%3E") 0 0/128px 128px;color:#3a2414;
    box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 60px rgba(120,80,30,.22),inset 0 0 18px rgba(201,150,58,.25);border-radius:2px;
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
  .pg-deco{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}   /* 业主：每一页都像贺卡——四角冬青、顶上蝴蝶结、底下一枝松，纸面印着淡淡的雪花和星 */
  .pg-flour{width:120px;height:22px;margin:-6px 0 10px}
  .pg-tree{margin:auto 0 10px;width:96px;height:104px}   /* 业主：最后一页加点装饰——一棵和封面同样红墨线印的小圣诞树 */
  .pg-hand path{fill:none;stroke:#2a3a6a;stroke-linecap:round;stroke-linejoin:round}
  .pg-nav{position:absolute;bottom:-46px;left:0;right:0;display:flex;justify-content:center;gap:10px}
  .pg-nav i{width:6px;height:6px;border-radius:50%;background:rgba(241,228,196,.35)}
  .pg-nav i.on{background:#f1e4c4}
  .pg-close{position:absolute;top:-44px;right:-4px;width:34px;height:34px;border:0;background:transparent;color:#f4ecdc;font-size:24px;line-height:34px;filter:drop-shadow(0 1px 3px rgba(0,0,0,.8))}   /* 和其它按钮一样只留图形、不要外圈 */`;
  document.head.appendChild(css);
  const veil = document.createElement('div'); veil.className = 'pg-veil';
  veil.innerHTML = `<div class="pg-card">
    <svg class="pg-deco" viewBox="0 0 300 430" preserveAspectRatio="none"><rect x="19.5" y="19.5" width="261" height="391" fill="none" stroke="#c9963a" stroke-width=".7" stroke-dasharray=".1 3.2" stroke-linecap="round"/><path d="M36 22Q81.0 33.5 126 15" fill="none" stroke="#2f5a3a" stroke-width="2.6" stroke-linecap="round"/><path d="M39.8 22.9l0.3 2.6M39.8 22.9l-0.3 2.6M43.5 23.7l-2.5 0.7M43.5 23.7l2.5 0.7M47.2 24.4l1.0 2.4M47.2 24.4l-1.0 2.4M51.0 25.0l-2.3 1.3M51.0 25.0l2.3 1.3M54.8 25.5l1.6 2.1M54.8 25.5l-1.6 2.1M58.5 25.9l-1.8 1.8M58.5 25.9l1.8 1.8M62.2 26.2l2.1 1.6M62.2 26.2l-2.1 1.6M66.0 26.3l-1.3 2.2M66.0 26.3l1.3 2.2M69.8 26.4l2.4 1.0M69.8 26.4l-2.4 1.0M73.5 26.4l-0.7 2.5M73.5 26.4l0.7 2.5M77.2 26.2l2.6 0.4M77.2 26.2l-2.6 0.4M81.0 26.0l-0.0 2.6M81.0 26.0l0.0 2.6M84.8 25.7l-2.6 0.3M84.8 25.7l2.6 0.3M88.5 25.2l0.6 2.5M88.5 25.2l-0.6 2.5M92.2 24.7l-2.4 1.0M92.2 24.7l2.4 1.0M96.0 24.0l1.3 2.3M96.0 24.0l-1.3 2.3M99.8 23.2l-2.1 1.6M99.8 23.2l2.1 1.6M103.5 22.4l1.8 1.9M103.5 22.4l-1.8 1.9M107.2 21.4l-1.6 2.0M107.2 21.4l1.6 2.0M111.0 20.3l2.2 1.3M111.0 20.3l-2.2 1.3M114.8 19.2l-1.0 2.4M114.8 19.2l1.0 2.4M118.5 17.9l2.5 0.7M118.5 17.9l-2.5 0.7M122.3 16.5l-0.4 2.6M122.3 16.5l0.4 2.6" stroke="#3f7a4c" stroke-width=".8" stroke-linecap="round"/><path d="M63.0 26.2v5" stroke="#8e5a1a" stroke-width=".5"/><rect x="61.7" y="30.7" width="2.6" height="1.6" fill="#c9963a"/><circle cx="63.0" cy="35.2" r="3.4" fill="#b8262c" stroke="#7a1418" stroke-width=".6"/><circle cx="61.9" cy="34.1" r=".9" fill="#fff" opacity=".55"/><path d="M91.8 24.7v5" stroke="#8e5a1a" stroke-width=".5"/><rect x="90.5" y="29.2" width="2.6" height="1.6" fill="#c9963a"/><circle cx="91.8" cy="33.7" r="3.4" fill="#e2a040" stroke="#8e5a1a" stroke-width=".6"/><circle cx="90.7" cy="32.6" r=".9" fill="#fff" opacity=".55"/><path d="M174 15Q219.0 33.5 264 22" fill="none" stroke="#2f5a3a" stroke-width="2.6" stroke-linecap="round"/><path d="M177.8 16.5l0.3 2.6M177.8 16.5l-0.3 2.6M181.5 17.9l-2.5 0.7M181.5 17.9l2.5 0.7M185.2 19.2l1.0 2.4M185.2 19.2l-1.0 2.4M189.0 20.3l-2.3 1.3M189.0 20.3l2.3 1.3M192.8 21.4l1.6 2.1M192.8 21.4l-1.6 2.1M196.5 22.4l-1.8 1.8M196.5 22.4l1.8 1.8M200.2 23.2l2.1 1.6M200.2 23.2l-2.1 1.6M204.0 24.0l-1.3 2.2M204.0 24.0l1.3 2.2M207.8 24.7l2.4 1.0M207.8 24.7l-2.4 1.0M211.5 25.2l-0.7 2.5M211.5 25.2l0.7 2.5M215.2 25.7l2.6 0.4M215.2 25.7l-2.6 0.4M219.0 26.0l-0.0 2.6M219.0 26.0l0.0 2.6M222.8 26.2l-2.6 0.3M222.8 26.2l2.6 0.3M226.5 26.4l0.6 2.5M226.5 26.4l-0.6 2.5M230.2 26.4l-2.4 1.0M230.2 26.4l2.4 1.0M234.0 26.3l1.3 2.3M234.0 26.3l-1.3 2.3M237.8 26.2l-2.1 1.6M237.8 26.2l2.1 1.6M241.5 25.9l1.8 1.9M241.5 25.9l-1.8 1.9M245.2 25.5l-1.6 2.0M245.2 25.5l1.6 2.0M249.0 25.0l2.2 1.3M249.0 25.0l-2.2 1.3M252.8 24.4l-1.0 2.4M252.8 24.4l1.0 2.4M256.5 23.7l2.5 0.7M256.5 23.7l-2.5 0.7M260.2 22.9l-0.4 2.6M260.2 22.9l0.4 2.6" stroke="#3f7a4c" stroke-width=".8" stroke-linecap="round"/><path d="M201.0 23.4v5" stroke="#8e5a1a" stroke-width=".5"/><rect x="199.7" y="27.9" width="2.6" height="1.6" fill="#c9963a"/><circle cx="201.0" cy="32.4" r="3.4" fill="#b8262c" stroke="#7a1418" stroke-width=".6"/><circle cx="199.9" cy="31.3" r=".9" fill="#fff" opacity=".55"/><path d="M229.8 26.4v5" stroke="#8e5a1a" stroke-width=".5"/><rect x="228.5" y="30.9" width="2.6" height="1.6" fill="#c9963a"/><circle cx="229.8" cy="35.4" r="3.4" fill="#e2a040" stroke="#8e5a1a" stroke-width=".6"/><circle cx="228.7" cy="34.3" r=".9" fill="#fff" opacity=".55"/><polygon points="14.50,210.80 15.54,213.57 18.49,213.70 16.18,215.55 16.97,218.40 14.50,216.76 12.03,218.40 12.82,215.55 10.51,213.70 13.46,213.57" fill="#e2a040" stroke="#8e5a1a" stroke-width=".5"/><polygon points="285.50,210.80 286.54,213.57 289.49,213.70 287.18,215.55 287.97,218.40 285.50,216.76 283.03,218.40 283.82,215.55 281.51,213.70 284.46,213.57" fill="#e2a040" stroke="#8e5a1a" stroke-width=".5"/><polygon points="14.50,118.00 14.99,119.32 16.40,119.38 15.30,120.26 15.68,121.62 14.50,120.84 13.32,121.62 13.70,120.26 12.60,119.38 14.01,119.32" fill="#e2a040" opacity=".9"/><polygon points="285.50,118.00 285.99,119.32 287.40,119.38 286.30,120.26 286.68,121.62 285.50,120.84 284.32,121.62 284.70,120.26 283.60,119.38 285.01,119.32" fill="#e2a040" opacity=".9"/><polygon points="14.50,308.00 14.99,309.32 16.40,309.38 15.30,310.26 15.68,311.62 14.50,310.84 13.32,311.62 13.70,310.26 12.60,309.38 14.01,309.32" fill="#e2a040" opacity=".9"/><polygon points="285.50,308.00 285.99,309.32 287.40,309.38 286.30,310.26 286.68,311.62 285.50,310.84 284.32,311.62 284.70,310.26 283.60,309.38 285.01,309.32" fill="#e2a040" opacity=".9"/><g transform="translate(17,17) scale(1,1)" fill="#3f7a4c" stroke="#2f5a3a" stroke-width=".7" stroke-linejoin="round"><g><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(8)"/><path d="M1 .2L24 3.5" transform="rotate(8)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(78)"/><path d="M.2 1L3.5 24" transform="rotate(-12)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><g fill="#b8262c" stroke="#7a1418" stroke-width=".5"><circle cx="5" cy="5" r="2.8"/><circle cx="10" cy="3.4" r="2.5"/><circle cx="3.6" cy="10" r="2.5"/></g><g fill="#fff" opacity=".6"><circle cx="4.2" cy="4.1" r=".7"/><circle cx="9.3" cy="2.6" r=".6"/><circle cx="2.9" cy="9.2" r=".6"/></g></g></g><g transform="translate(283,17) scale(-1,1)" fill="#3f7a4c" stroke="#2f5a3a" stroke-width=".7" stroke-linejoin="round"><g><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(8)"/><path d="M1 .2L24 3.5" transform="rotate(8)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(78)"/><path d="M.2 1L3.5 24" transform="rotate(-12)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><g fill="#b8262c" stroke="#7a1418" stroke-width=".5"><circle cx="5" cy="5" r="2.8"/><circle cx="10" cy="3.4" r="2.5"/><circle cx="3.6" cy="10" r="2.5"/></g><g fill="#fff" opacity=".6"><circle cx="4.2" cy="4.1" r=".7"/><circle cx="9.3" cy="2.6" r=".6"/><circle cx="2.9" cy="9.2" r=".6"/></g></g></g><g transform="translate(17,413) scale(1,-1)" fill="#3f7a4c" stroke="#2f5a3a" stroke-width=".7" stroke-linejoin="round"><g><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(8)"/><path d="M1 .2L24 3.5" transform="rotate(8)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(78)"/><path d="M.2 1L3.5 24" transform="rotate(-12)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><g fill="#b8262c" stroke="#7a1418" stroke-width=".5"><circle cx="5" cy="5" r="2.8"/><circle cx="10" cy="3.4" r="2.5"/><circle cx="3.6" cy="10" r="2.5"/></g><g fill="#fff" opacity=".6"><circle cx="4.2" cy="4.1" r=".7"/><circle cx="9.3" cy="2.6" r=".6"/><circle cx="2.9" cy="9.2" r=".6"/></g></g></g><g transform="translate(283,413) scale(-1,-1)" fill="#3f7a4c" stroke="#2f5a3a" stroke-width=".7" stroke-linejoin="round"><g><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(8)"/><path d="M1 .2L24 3.5" transform="rotate(8)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><path d="M0 0Q4-6 7-3Q9-7 13-4Q16-8 19-4Q22-7 26 0Q22 7 19 4Q16 8 13 4Q9 7 7 3Q4 6 0 0Z" transform="rotate(78)"/><path d="M.2 1L3.5 24" transform="rotate(-12)" fill="none" stroke="#2f5a3a" stroke-width=".6"/><g fill="#b8262c" stroke="#7a1418" stroke-width=".5"><circle cx="5" cy="5" r="2.8"/><circle cx="10" cy="3.4" r="2.5"/><circle cx="3.6" cy="10" r="2.5"/></g><g fill="#fff" opacity=".6"><circle cx="4.2" cy="4.1" r=".7"/><circle cx="9.3" cy="2.6" r=".6"/><circle cx="2.9" cy="9.2" r=".6"/></g></g></g><g transform="translate(150,13)" stroke="#7a1418" stroke-width=".7" stroke-linejoin="round"><path d="M0 0C-6-8-18-10-19-3C-20 3-8 4 0 0Z" fill="#b8262c"/><path d="M0 0C6-8 18-10 19-3C20 3 8 4 0 0Z" fill="#b8262c"/><path d="M-1 1L-7 13L-4 12L-2 15L1 2Z" fill="#a3202a"/><path d="M1 1L7 13L4 12L2 15L-1 2Z" fill="#a3202a"/><ellipse rx="3" ry="3.4" fill="#e2a040" stroke="#8e5a1a"/></g><g transform="translate(150,417)" fill="none" stroke="#2f5a3a" stroke-width=".9" stroke-linecap="round"><path d="M-26 0Q0-3 26 0"/><path d="M-22 0l3.5-4M-22 0l3.5 4"/><path d="M-16 -0.4l3.5-4M-16 0l3.5 4"/><path d="M-10 -0.4l3.5-4M-10 0l3.5 4"/><path d="M10 -0.4l-3.5-4M10 0l-3.5 4"/><path d="M16 -0.4l-3.5-4M16 0l-3.5 4"/><path d="M22 0l-3.5-4M22 0l-3.5 4"/><circle r="3" fill="#e2a040" stroke="#8e5a1a" stroke-width=".6"/><path d="M-1.2-3.2h2.4" stroke="#8e5a1a"/></g></svg>
    <div class="pg-page on">
      <div class="pg-kick">${text.kick}</div>
      <div class="pg-title">NOËL PRIVÉ</div>
      <div class="pg-sub">A Christmas Play in Five Acts</div>
      <svg class="pg-orn" viewBox="0 0 70 70"><g fill="none" stroke="#8e1a22" stroke-width="1.1">
        <path d="M35 8v6M27 14h16M28 14c-2 4-3 8-3 13v20h20V27c0-5-1-9-3-13"/><rect x="24" y="47" width="22" height="4"/><path d="M35 26c-4 5-4 10 0 14 4-4 4-9 0-14z" fill="#e2a040" stroke="#8e1a22"/></g></svg>
      <div class="pg-sub">${text.cover}</div>
      ${auto ? '' : '<div class="pg-small">TAP TO TURN</div>'}
    </div>
    <div class="pg-page">
      <div class="pg-h">THE COMPANY</div>
      <svg class="pg-flour" viewBox="0 0 120 22"><g fill="none" stroke="#8e1a22" stroke-width=".8" stroke-linecap="round"><path d="M8 11H46M74 11H112"/><path d="M46 11q5-5 10 0M64 11q5-5 10 0" stroke-width=".7"/></g><g transform="translate(60,11)" fill="#3f7a4c" stroke="#2f5a3a" stroke-width=".5"><path d="M0 0Q-3-4-5-2Q-6-5-9-3Q-11-5-13 0Q-11 5-9 3Q-6 5-5 2Q-3 4 0 0Z"/><path d="M0 0Q3-4 5-2Q6-5 9-3Q11-5 13 0Q11 5 9 3Q6 5 5 2Q3 4 0 0Z"/><circle r="2.2" fill="#b8262c" stroke="#7a1418"/></g></svg>
      <div class="pg-cast">${CAST.map(([n, d]) => `<div><b>${n}</b><i>${d}</i></div>`).join('')}</div>
    </div>
    <div class="pg-page">
      <div class="pg-note">${text.note}</div>
      <svg class="pg-hand" viewBox="-4 10 ${HAND.W + 8} 46"><g transform="translate(6,0) skewX(-12)">${HAND.tracks.map((tr, k) => tr.map(p => `<path data-k="${k}" d="${p.d}" stroke-width="${(p.w * .62).toFixed(2)}"/>`).join('')).join('')}</g></svg>
      <svg class="pg-tree" viewBox="0 0 70 76"><g fill="none" stroke="#8e1a22" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">
        <path d="M35 15L26 31L30.5 30.4L19 46L24.5 45.4L13 61Q35 57 57 61L45.5 45.4L51 46L39.5 30.4L44 31Z"/>
        <path d="M26 31Q35 34 44 31M19 46Q35 50 51 46" stroke-width=".6"/>
        <path d="M27.5 37Q35 41 43.5 36M21 53Q35 58 49.5 52" stroke="#c9963a" stroke-width=".9" stroke-dasharray=".1 2.2"/>
        <rect x="31.5" y="59.5" width="7" height="6.5"/><path d="M20 66.5h30" stroke-width=".6"/>
        <polygon points="35.00,4.90 36.12,7.96 39.37,8.08 36.81,10.09 37.70,13.22 35.00,11.40 32.30,13.22 33.19,10.09 30.63,8.08 33.88,7.96" fill="#e2a040"/>
        <g fill="#e2a040" stroke-width=".7"><circle cx="31" cy="39.5" r="1.7"/><circle cx="40.5" cy="44" r="1.7"/><circle cx="27" cy="55" r="1.7"/><circle cx="43" cy="55.5" r="1.7"/><circle cx="36" cy="26" r="1.5"/></g>
      </g></svg>
    </div>
    <div class="pg-nav"><i class="on"></i><i></i><i></i></div>
    <button class="pg-close" aria-label="合上">×</button>
  </div>`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  const pages = [...veil.querySelectorAll('.pg-page')], dots = [...veil.querySelectorAll('.pg-nav i')];
  // 最后一页的 Merry Christmas：先整行藏好（没翻到之前一点墨迹都没有），翻到这一页时两支笔同时一笔一笔写
  const ink = [...veil.querySelectorAll('.pg-hand path')].map(p => { const L = p.getTotalLength() + .5; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; return { p, L, k: +p.dataset.k }; });
  const SPEED = 62 * 1.1 * 1.25, PAUSE = .08, DELAY = .45;   // 和结尾窗上那行一样快
  const sumL = k => ink.filter(o => o.k === k).reduce((a, o) => a + o.L, 0), T = Math.max(sumL(0), sumL(1)) / SPEED;
  const write = () => [0, 1].forEach(k => {
    const list = ink.filter(o => o.k === k), v = sumL(k) / Math.max(.1, T); let at = DELAY;
    list.forEach(o => { const d = o.L / v; o.p.style.transition = 'none'; o.p.style.strokeDashoffset = o.L; o.p.getBoundingClientRect();
      o.p.style.transition = `stroke-dashoffset ${d.toFixed(2)}s linear ${at.toFixed(2)}s`; o.p.style.strokeDashoffset = 0; at += d + PAUSE; });
  });
  const hide = () => ink.forEach(o => { o.p.style.transition = 'none'; o.p.style.strokeDashoffset = o.L; });
  let i = 0, closed = false;
  const show = k => { const was = i; clearTimeout(tick); i = Math.max(0, Math.min(pages.length - 1, k)); if (i !== was) { if (i === pages.length - 1) write(); else if (was === pages.length - 1) hide(); } pages.forEach((p, j) => p.classList.toggle('on', j === i)); dots.forEach((d, j) => d.classList.toggle('on', j === i)); schedule(); };
  // 每页停多久：封面 3.6 秒，演员表 8 秒（六行小字），最后一页等 Merry Christmas 写完再停 3.5 秒，然后合上
  let tick = 0;
  function schedule() { if (!auto || closed) return; clearTimeout(tick); const last = i === pages.length - 1;
    tick = setTimeout(() => last ? close() : show(i + 1), 1000 * (last ? DELAY + T + 3.5 : i === 0 ? 3.6 : 8)); }
  const close = () => { if (closed) return; closed = true; clearTimeout(tick); veil.classList.remove('on'); setTimeout(() => { veil.remove(); css.remove(); }, 700); onClose && onClose(); };
  let sx = null;
  veil.addEventListener('pointerdown', e => { sx = e.clientX; });
  veil.addEventListener('pointerup', e => {
    if (sx === null || e.target.closest('.pg-close')) return;
    const d = e.clientX - sx; sx = null;
    const next = Math.abs(d) > 40 ? d < 0 : e.clientX >= innerWidth * .3;
    if (next && i === pages.length - 1) close();   // 最后一页再往后翻：合上（业主：不用干等计时）
    else show(i + (next ? 1 : -1));
  });
  onTap(veil.querySelector('.pg-close'), close);   // 自动翻页时也能随时合上
  setTimeout(schedule, 600);
  return { close };
}
