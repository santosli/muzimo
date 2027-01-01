// The report: a wall with one cell per pose, then a card for each fault.
import { checks, gestureNames } from './review.mjs';

const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const comma = (n) => Math.round(n).toLocaleString('en');
const span = (s) => (s < 90 ? `${Math.round(s)} 秒` : `${Math.round(s / 60)} 分钟`);
export function reportPage({ name, names, looks, rows, poses, bad, seconds, fps, pictures }) {
  const walls = looks.map((look) => {
    const mine = rows.filter((r) => r.look === look), failed = mine.reduce((n, r) => n + r.marks.split('1').length - 1, 0);
    return `<section class="wall"><h2>${safe(names[look])}<small>${comma(mine.reduce((n, r) => n + r.marks.length, 0))} 个姿势 · ${failed ? `<b class="bad">${comma(failed)} 个穿帮</b>` : '<b class="good">没有穿帮</b>'}</small></h2><div class="rows">${mine.map((r) => `<div class="row${r.marks.includes('1') ? ' hit' : ''}"><span>${safe(gestureNames[r.id])}</span><canvas data-marks="${r.marks}" aria-label="${safe(gestureNames[r.id])}，${r.marks.length} 个姿势，${r.marks.split('1').length - 1} 个穿帮"></canvas></div>`).join('')}</div></section>`;
  }).join('');
  const cards = pictures.map(({ image, fault: f }) => `<figure><img src="${image}" alt=""><figcaption><b>${checks[f.check].name}</b><span>${safe(names[f.look])} · ${safe(gestureNames[f.gesture])} · ${f.t.toFixed(2)} 秒</span><em>${checks[f.check].unit} ${f.amount.toFixed(1)} 毫米</em><code>${safe(f.pair.join(' × '))}</code></figcaption></figure>`).join('');
  const hours = (poses * 5) / 3600;
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(name)} · 自动评审</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f1ec;color:#20263a;font:15px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}main{max-width:1240px;margin:auto;padding:36px 28px 60px}
h1{font-size:28px;margin:0 0 20px}h2{font-size:18px;margin:0 0 12px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}small{font-size:14px;font-weight:400;color:#667}
.top{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-bottom:22px}.top div{background:#fff;border-radius:16px;padding:16px 20px}.top strong{display:block;font-size:34px;line-height:1.25;font-variant-numeric:tabular-nums}
.bad{color:#d2362c}.good{color:#1c8a64}.wall{background:#fff;border-radius:16px;padding:20px 22px;margin-bottom:16px}.rows{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:5px 26px}
.row{display:grid;grid-template-columns:84px 1fr;align-items:center;gap:10px}.row span{text-align:right;font-size:13px;color:#667;white-space:nowrap}.row.hit span{color:#d2362c;font-weight:600}canvas{width:100%;height:15px;border-radius:3px;display:block}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px}figure{margin:0;background:#fff;border-radius:16px;overflow:hidden}img{width:100%;display:block}figcaption{padding:14px 18px;display:grid;gap:2px}figcaption b{font-size:17px}figcaption em{font-style:normal;color:#d2362c;font-weight:600}code{font-size:12px;color:#889;overflow-wrap:anywhere}
footer{margin-top:26px;color:#667;font-size:13px}@media(max-width:600px){main{padding:22px 14px}.cards,.rows{grid-template-columns:1fr}}</style>
<main><h1>${safe(name)} · 自动评审</h1><div class="top"><div>查了<strong>${comma(poses)}</strong>个姿势，${looks.length} 套衣服</div><div>穿帮<strong class="${bad ? 'bad' : 'good'}">${comma(bad)}</strong>个姿势</div><div>用时<strong>${span(seconds)}</strong>每个姿势看 5 秒要 ${hours < 1 ? Math.round(hours * 60) + ' 分钟' : hours.toFixed(1) + ' 小时'}</div></div>
${walls}${cards ? `<h2 style="margin:28px 0 14px">先看这几处</h2><div class="cards">${cards}</div>` : ''}
<footer>一格是一个姿势，每秒 ${fps} 个。红色超过下面的限度：${Object.values(checks).map((c) => `${c.name}，${c.unit}超过 ${c.limit} 毫米`).join('；')}。站着就缝在一起的部分不算，手插口袋不算。头发、裙摆、腿、两只手臂互相碰到，以及自由拖动的姿势不在范围内。</footer></main>
<script>for(const c of document.querySelectorAll('canvas')){const m=c.dataset.marks;c.width=m.length*4;c.height=15;const g=c.getContext('2d');[...m].forEach((v,i)=>{g.fillStyle=v==='1'?'#e5483d':'#3bab84';g.fillRect(i*4,0,3.2,15)})}</script></html>`;
}
