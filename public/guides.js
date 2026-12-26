import { $, api, frame, inApp } from './common.js';
frame(null);
$('ia').hidden = !inApp;
const show = g => {
  for (const b of $('f').children) { const on = b.dataset.f === g; b.classList.toggle('o', !on); b.setAttribute('aria-pressed', on); }
  for (const a of document.querySelectorAll('[data-g]')) a.hidden = !!g && !a.dataset.g.split(' ').includes(g);
};
$('f').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.f); });
const want = new URLSearchParams(location.search).get('g');
if (['mpc', 'bipc', 'cec'].includes(want)) show(want);
api('me').then(r => frame(r.me));
