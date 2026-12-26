import { $, api, esc, frame, planOf, store, PLANS } from './common.js';
frame(null);
const index = fetch('/plans/index.json').then(r => r.json()).catch(() => ({}));
const ymd = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
async function card(plan, me) {
  const p = (await index)[plan];
  if (!p) return;
  const now = new Date(), [y, m, d] = p.exam.split('-').map(Number);
  const left = Math.round((Date.UTC(y, m - 1, d) - ymd(now)) / 864e5), day = Math.round((ymd(now) - Date.UTC(2026, 11, 26)) / 864e5) + 1;
  $('my').innerHTML = `<div class="my"><h2>${me ? esc(me.name.split(' ')[0]) + ', this is your plan' : 'Your plan'}</h2>
    <p>${p.title}${day >= 1 && day <= 60 ? ` · Day ${day} of 60` : ''}${left > 0 ? ` · ${left} ${left === 1 ? 'day' : 'days'} to your first exam` : ''}</p>
    <div class="rw" style="margin-bottom:0"><a class="a" href="/${plan}">Open today’s tasks</a></div></div>`;
  $('pick').textContent = 'All groups'; $('pick').style.marginTop = '28px';
}
// A plan already used on this phone comes first.
const used = PLANS.find(p => { try { return Object.keys(JSON.parse(store.get(`aie-${p}-60`)).t).length; } catch { return false; } });
if (used) card(used);
api('me').then(r => { frame(r.me); const p = planOf(r.me); if (p) card(p, r.me); });
