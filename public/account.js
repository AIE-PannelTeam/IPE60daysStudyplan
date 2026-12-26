import { $, api, esc, frame, message, planOf, store, forget, wa, greeting, PLANS } from './common.js';
import { flushAll } from './sync.js';
const q = new URLSearchParams(location.search), next = PLANS.includes(q.get('next')) ? q.get('next') : '';
const AREAS = ['Abids','Amberpet','Attapur','Azampura','Bahadurpura','Barkas','Begumpet','Chaderghat','Chandrayangutta','Charminar','Dabeerpura','Dilsukhnagar','Falaknuma','Golconda','Hafiz Baba Nagar','Himayatnagar','Kacheguda','Kukatpally','LB Nagar','Langar Houz','Madhapur','Malakpet','Malkajgiri','Mallepally','Mehdipatnam','Moghalpura','Moosarambagh','Nampally','Santosh Nagar','Saidabad','Secunderabad','Shaheen Nagar','Shah Ali Banda','Tolichowki','Uppal','Yakutpura'];
let me = null, tab = location.hash === '#signup' ? 'signup' : 'login';

const field = (n, label, attr = '', small = '', v = '') => `<label for="${n}">${label}${small && `<small>${small}</small>`}</label><input id="${n}" name="${n}" value="${esc(v)}" ${attr}>`;
const pick = (n, label, opts, v = '') => `<div><label for="${n}">${label}</label><select id="${n}" name="${n}"><option value="">Choose</option>${opts.map(([a, b]) => `<option value="${a}" ${String(v) === a ? 'selected' : ''}>${b}</option>`).join('')}</select></div>`;
const TEL = 'type="tel" inputmode="numeric" maxlength="16"', PIN = 'type="password" inputmode="numeric" maxlength="4"';
const details = d => field('name', 'Full name', 'autocomplete="name" maxlength="60"', '', d.name)
  + `<div class="two">${pick('year', 'Year', [['1', 'First year'], ['2', 'Second year']], d.year)}${pick('grp', 'Group', ['MPC', 'BiPC', 'CEC', 'MEC', 'ACE', 'HEC', 'Other'].map(g => [g, g]), d.grp)}</div>`
  + field('college', 'College name', 'maxlength="80"', '', d.college)
  + field('area', 'Area where you live', 'list="areas" maxlength="60" autocomplete="off"', '', d.area) + `<datalist id="areas">${AREAS.map(a => `<option value="${a}">`).join('')}</datalist>`;
const parent = v => `<fieldset><legend>For your parent (optional)</legend><p class="m">We may call your parent once to ask if they want information about our classes. Leave it empty if you do not want this. Your account works the same.</p>${field('parent_phone', 'Parent’s mobile number', TEL, '', v)}</fieldset>`;

function draw() {
  frame(me);
  if (me) return account();
  const planned = next ? { year: next.slice(-1), grp: { mpc: 'MPC', bipc: 'BiPC', cec: 'CEC' }[next.slice(0, -1)] } : {};
  $('v').innerHTML = `<div class="tb" role="tablist"><button role="tab" data-tab="login" aria-selected="${tab === 'login'}">Log in</button><button role="tab" data-tab="signup" aria-selected="${tab === 'signup'}">Create account</button></div>`
    + (tab === 'login' ? `<form id="fm" novalidate>${field('phone', 'Mobile number', TEL + ' autocomplete="username"')}${field('pin', '4-digit PIN', PIN + ' autocomplete="current-password"')}
      <p id="er" role="alert"></p><div class="rw"><button class="a">Log in</button></div><p><a href="${wa('Hello, I forgot my PIN for the 60-day study app. My name and mobile number are: ')}">Forgot your PIN? Message us on WhatsApp</a></p></form>`
    : `<form id="fm" novalidate><p class="m" style="margin-top:14px">Free. It keeps your ticks safe if you change your phone.</p>${details(planned)}
      ${field('phone', 'Your mobile number', TEL + ' autocomplete="username"', 'You log in with this number. We do not send an OTP. We may message you here about your study plan.')}
      ${field('pin', 'Choose a 4-digit PIN', PIN + ' autocomplete="new-password"', 'Do not use your ATM or UPI PIN.')}${parent('')}
      <label class="ck" for="guardian_ok"><input type="checkbox" id="guardian_ok" name="guardian_ok"><span>I am 18 or older, or my parent or guardian agrees that I make this account. I have read the <a href="/privacy" target="_blank">privacy page</a>.</span></label>
      <p id="er" role="alert"></p><div class="rw"><button class="a">Create account</button></div></form>`);
}

function account() {
  const plan = planOf(me);
  const hi = greeting.take();
  $('v').innerHTML = `${hi ? greeting.html(hi, me) : ''}<h2>${esc(me.name)}</h2><p class="m">Logged in with ${esc(me.phone)}</p>
    <div class="rw">${plan ? `<a class="a" href="/${plan}">Open today’s tasks</a>` : '<a class="a" href="/">See the plans</a>'}<button class="a o" data-out>Log out</button></div><p id="om" role="status"></p>
    ${plan ? '' : `<p class="nt">There is no 60-day plan for ${esc(me.grp)} yet. You can still use the guides of other groups.</p>`}
    <h3 style="margin-top:34px">My details</h3><form id="fm" novalidate>${details(me)}${parent(me.parent_phone)}<p id="er" role="alert"></p><div class="rw"><button class="a">Save details</button></div></form>
    <h3 style="margin-top:40px">Delete my account</h3><p>This removes your details and all your ticks. It cannot be undone.</p><div class="rw" id="del"><button class="a d" data-del>Delete account</button></div>`;
}

function fail(r) {
  const id = { weak_pin: 'pin', parent_same: 'parent_phone', guardian: 'guardian_ok', exists: 'phone' }[r.error] || r.error, el = $('fm').elements[id];
  $('er').innerHTML = `<span class="er">${esc(message(r))}</span>`;
  if (el) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'er'); el.closest('.ck') || el.insertAdjacentElement('afterend', $('er')); el.focus(); }
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button.a'), data = Object.fromEntries(new FormData(f));
  for (const x of f.querySelectorAll('[aria-invalid]')) x.removeAttribute('aria-invalid');
  $('er').textContent = '';
  if ('guardian_ok' in f.elements) { data.guardian_ok = f.elements.guardian_ok.checked; data.source = store.get('aie-src') || ''; }
  b.disabled = true;
  const r = await api(me ? 'update' : tab, data);
  // Some browsers drop the login cookie. Say so here, or the next page looks logged out for no reason.
  const c = r.me && !me ? await api('me') : r;
  b.disabled = false;
  if (r.error) return fail(r);
  if (!c.error && !c.me) return fail({ error: 'cookie' });
  if (me) { me = r.me; draw(); $('er').innerHTML = '<b>Details saved.</b>'; return; }
  me = r.me; greeting.set(tab === 'signup' ? 'new' : 'back');
  const to = next || planOf(me); // the plan page then sends the ticks already on this phone
  if (to) location.replace('/' + to); else { history.replaceState(null, '', '/account'); draw(); scrollTo(0, 0); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { const p = $('phone')?.value; tab = d.tab; history.replaceState(null, '', location.pathname + location.search + (tab === 'signup' ? '#signup' : '')); draw(); if (p) $('phone').value = p; document.querySelector(`[data-tab="${tab}"]`).focus(); }
  else if ('out' in d) {
    b.disabled = true;
    if (!d.sure && !await flushAll(PLANS)) { b.disabled = false; b.dataset.sure = '1'; b.textContent = 'Log out anyway'; $('om').innerHTML = '<span class="er">Some ticks are not saved yet because there is no connection. If you log out now, they are lost.</span>'; return; }
    const r = await api('logout');
    if (r.error) { b.disabled = false; $('om').innerHTML = `<span class="er">${esc(message(r))}</span>`; return; }
    forget(); me = null; tab = 'login'; draw();
  } else if ('del' in d) $('del').innerHTML = '<button class="a d" data-yes>Yes, delete everything</button><button class="a o" data-no>Keep my account</button>';
  else if ('no' in d) $('del').innerHTML = '<button class="a d" data-del>Delete account</button>';
  else if ('yes' in d) { b.disabled = true; const r = await api('delete_me'); if (r.ok) { forget(); location.href = '/'; } else { b.disabled = false; b.textContent = 'Could not delete. Try again'; } }
});

const r = await api('me'); me = r.me || null; draw();
if (r.error) $('v').insertAdjacentHTML('afterbegin', `<p class="nt" style="margin:0 0 16px">${esc(message(r))}</p>`);
