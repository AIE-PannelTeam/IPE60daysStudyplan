// Shared by every page.
export const WHATSAPP = '918142625611'; // institute WhatsApp, used for help and forgotten PINs
export const PLANS = ['mpc1', 'bipc1', 'cec1', 'mpc2', 'bipc2', 'cec2'];
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
export const wa = text => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

export async function api(a, body = {}, opt = {}) {
  try {
    const r = await fetch('/api/app', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a, ...body }), ...opt });
    return await r.json();
  } catch { return { error: 'offline' }; }
}

const MSG = {
  offline: 'No connection. Check your internet and try again.', server: 'The server did not answer. Please try again in a minute.',
  setup: 'Accounts are not switched on yet. You can still use the plan without one.', bad: 'Something went wrong. Reload the page and try again.',
  busy: 'Too many tries from this network. Please try again after some time.', wrong: 'The mobile number or PIN is not correct.',
  exists: 'This number already has an account. Log in instead.', login: 'You have been logged out. Please log in again.',
  name: 'Write your full name.', college: 'Write your college name.', area: 'Write your area.', year: 'Choose your year.', grp: 'Choose your group.',
  phone: 'Enter a 10-digit mobile number.', parent_phone: 'Enter a 10-digit mobile number, or leave it empty.', fake_phone: 'This does not look like a real mobile number. Enter the number you use.', fake_parent: 'This does not look like a real mobile number. Enter your parent’s real number, or leave it empty.',
  parent_same: 'This must be your parent’s number, not your own.',
  pin: 'The PIN must be 4 digits.', weak_pin: 'That PIN is too easy to guess. Choose another.', guardian: 'Please tick this box to continue.',
  cookie: 'Your number and PIN are correct, but this browser is not keeping you logged in. Allow cookies, or open this page in Chrome and log in there.',
};
export const message = r => r.error === 'locked'
  ? `Too many wrong PINs. Try again in ${r.minutes > 90 ? Math.ceil(r.minutes / 60) + ' hours' : r.minutes + ' minutes'}.` : MSG[r.error] || MSG.bad;

export const first = me => me.name.split(' ')[0];
// Shown once after a student logs in or creates an account. account.js sets it, the next page takes it.
export const greeting = {
  set: kind => store.set('aie-hi', kind),
  take() { const k = store.get('aie-hi'); store.del('aie-hi'); return k; },
  html: (kind, me, btn = '') => `<div class="my" style="margin-bottom:20px"><h2>${kind === 'new' ? 'Welcome' : 'Welcome back'}, ${esc(first(me))}!</h2><p>${kind === 'new' ? 'Your account is ready, and your progress is now saved in it.' : 'Your saved progress is here. Carry on from where you stopped.'} Study a little every day and you will be well prepared. Best of luck for your exams!</p>${btn}</div>`,
};

export const planOf = me => { const p = me && me.grp.toLowerCase() + me.year; return PLANS.includes(p) ? p : ''; };

// Remembers which reel or poster brought the student: links like /mpc1?src=reel1
const src = new URLSearchParams(location.search).get('src');
if (src) store.set('aie-src', src.slice(0, 30));

// Removes one student's ticks from this phone (log out, or another student logs in).
export const forget = () => { for (const p of PLANS) { store.del(`aie-${p}-60`); store.del(`aie-${p}-sync`); } };

// Phones opened from Instagram or Facebook use a small built-in browser that cannot save PDFs.
export const inApp = /Instagram|FBAN|FBAV/i.test(navigator.userAgent);

export function frame(me) {
  const el = $('acct');
  if (el) el.innerHTML = me ? `<a class="me" href="/account"><span>${esc(first(me))}</span></a>` : '<a class="me" href="/account"><span>Log in</span></a>';
  for (const a of document.querySelectorAll('[data-wa]')) a.href = wa('Hello, I need help with the 60-day study app.');
}
