import { $, api, esc, message, planOf, PLANS } from './common.js';
import { analyse, due, tag, paperCard, many, nearest, checks, skipped, streak, inDays, between } from './stats.js';
const plans = Object.fromEntries((await Promise.all(PLANS.map(p => fetch(`/plans/${p}.json`).then(r => r.json()).catch(() => null)))).filter(Boolean).map(p => [p.id, p]));
let D = null, rows = [], limit = 100;
const F = { q: '', year: '', grp: '', act: '', consent: '', source: '', tag: '', plan: '' };
const TAGS = ['Not started', 'Inactive', 'Behind', 'On track', 'Ahead'];
let mode = 'students';
const CONSENT = { none: 'No parent number', requested: 'Ask the parent', confirmed: 'Parent said yes', declined: 'Parent said no' };
const day = s => new Date(s + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const ago = s => s ? Math.round((Date.parse(D.today) - Date.parse(s)) / 864e5) : 999;
// Works out one student's progress: in the plan of their group, or in the plan they used most when their group has none.
function study(s) {
  const all = Object.entries(s.work).filter(([p]) => plans[p]).map(([p, S]) => ({ plan: plans[p], S, a: analyse(plans[p], S) }));
  const own = plans[planOf(s)], x = own ? all.find(x => x.plan === own) || { plan: own, S: { t: {} }, a: analyse(own, { t: {} }) } : all.sort((a, b) => b.a.done - a.a.done)[0];
  s.study = x && (own || x.a.done) ? { ...x, tag: tag(x.plan, x.a, D.today, ago(s.last_day)) } : null;
  return s;
}
// The WhatsApp message for a student, by tag. It is about their own plan only, never about our courses.
function note(s) {
  const { plan, a, tag } = s.study, { c, p } = nearest(a), url = `${location.origin}/${plan.id}`, hi = `Hello ${s.name.split(' ')[0]}, this is Ahmed's Institute.`;
  const exam = a.papers.filter(p => p.exam >= D.today).sort((x, y) => x.exam < y.exam ? -1 : 1)[0], soon = exam ? ` ${inDays(between(D.today, exam.exam), exam.name)}.` : '';
  const win = [c && `Only ${many(c.total - c.done, 'question')} left to finish ${c.t} (${c.s}).`, p && `${many(p.next.need, 'well-chosen question')} can take you to the ${p.next.name} in ${p.name}.`].filter(Boolean).join(' ');
  return `${hi} ${{
    'Not started': `Your 60-day plan for ${plan.title} is ready, but you have not ticked a question yet.${soon} Start with just one question today.`,
    Inactive: `We have not seen you on the study app for ${many(ago(s.last_day), 'day')}.${soon} You have already done ${many(a.done, 'question')}, so do not stop now. ${win}`,
    Behind: `You have done ${many(a.done, 'question')}. That is a start, and you can still catch up.${soon} ${win}`,
    'On track': `Well done, you are on time with ${a.done} questions done. ${win}`,
    Ahead: `Excellent work! You are ahead of the plan with ${a.done} questions done. ${win}`,
  }[tag].trim()}\n\n${url}\n\nIf a chapter is difficult, reply here and we will help you.`;
}
const msg = (s, cls = '') => s.study ? `<a ${cls && `class="${cls}"`} data-msg="${s.id}" href="https://wa.me/91${esc(s.phone)}?text=${encodeURIComponent(note(s))}" target="_blank" rel="noopener">WhatsApp</a>` : '';
const last = s => { const c = checks(s.study?.S || {}).at(-1); return c ? `${c.got} of ${c.of}` : ''; };
const pct = s => s.study ? Math.round(s.study.a.done / s.study.a.total * 100) : null;

function login(err) {
  $('an').innerHTML = '';
  $('v').innerHTML = `<h2>Admin login</h2><form id="lf"><label for="user">Username</label><input id="user" autocomplete="username" autocapitalize="none"><label for="pass">Password</label><input id="pass" type="password" autocomplete="current-password">${err ? `<span class="er" role="alert">${esc(err)}</span>` : ''}<div class="rw"><button class="a">Log in</button></div></form>`;
  $('lf').onsubmit = async e => {
    e.preventDefault(); const r = await api('admin_login', { user: $('user').value, pass: $('pass').value });
    r.admin ? load(true) : login(r.error === 'wrong' ? 'The username or password is not correct.' : message(r));
  };
}

async function load(fresh) {
  let all = [], r;
  do { r = await api('admin_list', { offset: all.length }); if (r.error) return r.error === 'login' ? login(fresh ? 'The password is correct, but this browser is not keeping you logged in. Allow cookies, or use Chrome.' : '') : login(message(r)); all = all.concat(r.students); } while (r.students.length && all.length < r.total);
  D = { ...r, students: [...new Map(all.map(s => [s.id, s])).values()] };
  D.students.forEach(study);
  page();
}

const count = (list, f) => { // spelling differences in capitals and spaces count as one
  const m = new Map();
  for (const s of list) { const v = f(s) || '(not known)', k = v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const x = m.get(k) || { v, n: 0, a: 0 }; x.n++; if (ago(s.last_day) < 7) x.a++; m.set(k, x); }
  return [...m.values()].sort((a, b) => b.n - a.n);
};
const table = (title, list) => `<section><h3>${title}</h3><table><tr><th></th><th class="n">Students</th><th class="n">Active, 7 days</th></tr>${list.slice(0, 8).map(x => `<tr><td>${esc(x.v)}</td><td class="n">${x.n}</td><td class="n">${x.a}</td></tr>`).join('') || '<tr><td colspan="3" class="m">No students yet</td></tr>'}</table>${list.length > 8 ? `<p class="m">and ${list.length - 8} more in the download</p>` : ''}</section>`;
const sel = (k, label, opts) => `<label>${label}<select data-k="${k}"><option value="">All</option>${opts.map(([a, b]) => `<option value="${esc(a)}" ${F[k] === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;

function page() {
  const S = D.students, max = Math.max(1, ...D.days.map(d => d.n)), src = [...new Set(S.map(s => s.source).filter(Boolean))].sort();
  $('an').innerHTML = `<span>${esc(D.admin)}</span><button class="a" data-x="out">Log out</button>`;
  const tabs = `<div class="tb" role="tablist">${[['students', 'Students'], ['ideas', 'Content ideas']].map(([m, t]) => `<button role="tab" data-mode="${m}" aria-selected="${mode === m}">${t}</button>`).join('')}</div>`;
  if (mode === 'ideas') { $('v').innerHTML = tabs + '<div id="id"></div>'; return ideas(); }
  $('v').innerHTML = `${tabs}<h2 style="margin-top:24px">Students</h2>
  <div class="k">${[[S.length, 'accounts'], [S.filter(s => s.last_day === D.today).length, 'active today'], [S.filter(s => ago(s.last_day) < 7).length, 'active in 7 days'], [S.filter(s => s.consent === 'requested').length, 'parents to ask']].map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('')}</div>
  <h3>Students active each day, last 30 days</h3><div class="ch">${D.days.map(d => `<button aria-label="${day(d.d)}: ${d.n} students"><i style="height:${d.n / max * 100}%"></i><span>${day(d.d)}: ${d.n}</span></button>`).join('')}</div><div class="cx"><span>${day(D.days[0].d)}</span><span>Highest: ${Math.max(...D.days.map(d => d.n))}</span><span>Today</span></div>
  <div class="br">${table('Group', count(S, s => `${s.grp} ${s.year === 1 ? 'First' : 'Second'} Year`))}${table('Area', count(S, s => s.area))}${table('College', count(S, s => s.college))}${table('Came from', count(S, s => s.source || 'direct'))}</div>
  <h2 style="margin-top:36px">Student list</h2><div class="fl"><label>Search<input data-k="q" type="search" placeholder="Name, number, college or area" value="${esc(F.q)}"></label>
  ${sel('year', 'Year', [['1', 'First'], ['2', 'Second']])}${sel('grp', 'Group', ['MPC', 'BiPC', 'CEC', 'MEC', 'ACE', 'HEC', 'Other'].map(g => [g, g]))}${sel('act', 'Activity', [['7', 'Active in 7 days'], ['idle', 'Not active for 7 days'], ['zero', 'No question done']])}${sel('consent', 'Parent', Object.entries(CONSENT))}${sel('source', 'Came from', [['-', 'direct'], ...src.map(s => [s, s])])}</div>
  <div class="rw"><button class="a" data-x="all">Download this list (Excel)</button><button class="a o" data-x="mk">Download parents who said yes</button></div><p id="msg" role="status"></p><h3>Follow up</h3><div class="fu" id="fu"></div><div id="tb"></div><dialog id="dg"></dialog>`;
  list();
}

// Reel topics: chapters that students who have started either skip or star, for one group. No names.
function ideas() {
  const n = p => D.students.filter(s => s.study?.plan.id === p && s.study.a.done), ids = PLANS.filter(p => plans[p]);
  F.plan ||= [...ids].sort((a, b) => n(b).length - n(a).length)[0];
  const P = plans[F.plan], S = n(F.plan), m = {};
  for (const [k, s] of Object.entries(P.subj)) for (const [c, h] of Object.entries(s.ch)) m[k + c] = { t: h.t, s: s.name, k: k + c, skip: 0, star: 0, q: {} };
  for (const { study } of S) {
    for (const c of skipped(P, study.S, D.today)) m[c].skip++;
    const seen = new Set();
    for (const q of Object.keys(study.S.s || {})) { const x = /^([A-Z])(\d+)([A-Z])(\d+)$/.exec(q), c = x && m[x[1] + x[2]]; if (!c) continue; seen.add(c); const l = `${P.names[x[3]]} ${x[4]}`; c.q[l] = (c.q[l] || 0) + 1; }
    for (const c of seen) c.star++;
  }
  const L = Object.values(m).filter(c => c.skip || c.star).sort((a, b) => b.skip + b.star - a.skip - a.star).slice(0, 15), top = c => Object.entries(c.q).sort((a, b) => b[1] - a[1])[0];
  $('id').innerHTML = `<h2 style="margin-top:24px">Content ideas</h2><p>Chapters that students skip or mark ★ to revise. No names are used here.</p>
  <label style="max-width:320px">Group<select data-k="plan">${ids.map(p => `<option value="${p}" ${p === F.plan ? 'selected' : ''}>${esc(plans[p].title)} (${n(p).length})</option>`).join('')}</select></label>
  <p class="m">From ${many(S.length, 'student')} who ticked at least one question.${S.length && S.length < 20 ? ' With so few students, treat this as a hint, not a trend.' : ''}</p>
  ${L.length ? `<div class="sc"><table class="idt"><tr><th>Chapter</th><th class="n">Skipped by</th><th class="n">Starred by</th><th>Most starred</th><th>Reel topic</th></tr>${L.map(c => { const q = top(c); return `<tr><td><b>${esc(c.t)}</b><br><span class="m">${esc(c.s)}</span></td><td class="n">${c.skip}</td><td class="n">${c.star}</td><td>${q ? esc(q[0]) : ''}</td><td>${c.star >= c.skip && q ? `Solve ${esc(q[0])} of ${esc(c.t)}, step by step` : `${esc(c.t)}: where to start and what to write`}</td></tr>`; }).join('')}</table></div><p class="m">Skipped means the plan has passed the chapter and at least half of its questions are not done.</p>` : '<p class="nt">Nothing here yet. Chapters appear when students star questions or fall behind the plan in a chapter.</p>'}`;
}

function list() {
  const q = F.q.toLowerCase().trim();
  rows = D.students.filter(s => (!q || [s.name, s.phone, s.parent_phone, s.college, s.area].some(v => v.toLowerCase().includes(q))) && (!F.year || String(s.year) === F.year) && (!F.grp || s.grp === F.grp)
    && (!F.act || (F.act === '7' ? ago(s.last_day) < 7 : F.act === 'idle' ? ago(s.last_day) >= 7 : !s.study?.a.done)) && (!F.consent || s.consent === F.consent) && (!F.source || (s.source || '-') === F.source));
  $('fu').innerHTML = [['', 'All'], ...TAGS.map(t => [t, t])].map(([v, t]) => `<button class="a ${F.tag === v ? '' : 'o'}" data-tag="${v}" aria-pressed="${F.tag === v}">${t} ${v ? rows.filter(s => s.study?.tag === v).length : rows.length}</button>`).join('');
  if (F.tag) rows = rows.filter(s => s.study?.tag === F.tag);
  $('tb').innerHTML = `<p class="m">${rows.length} ${rows.length === 1 ? 'student' : 'students'}. Tap a name to open it.</p><div class="sc"><table><tr><th>Name</th><th>Mobile</th><th>Class</th><th>College</th><th>Area</th><th class="n">Questions done</th><th>Status</th><th>Message</th><th class="n">Sunday check</th><th class="n">Days active</th><th>Last active</th><th>Parent</th></tr>${rows.slice(0, limit).map(s => `<tr><td><button data-id="${s.id}">${esc(s.name)}</button></td><td>${esc(s.phone)}</td><td>${esc(s.grp)} ${s.year}</td><td class="wr">${esc(s.college)}</td><td class="wr">${esc(s.area)}</td><td class="n">${s.study ? `${s.study.a.done} of ${s.study.a.total}` : 'no plan'}</td><td>${s.study ? `<span class="tg">${s.study.tag}</span>` : ''}</td><td>${msg(s)}${s.msg_at ? `<br><span class="m">opened ${day(s.msg_at.slice(0, 10))}</span>` : ''}</td><td class="n">${last(s)}</td><td class="n">${s.active_days}</td><td>${s.last_day ? day(s.last_day) : ''}</td><td>${CONSENT[s.consent]}</td></tr>`).join('')}</table></div>${rows.length > limit ? '<div class="rw"><button class="a o" data-x="more">Show more</button></div>' : ''}`;
}

// The study part of a profile: tag, last 30 days, and every paper with its zone and chapters.
function profile(s, x) {
  const idle = ago(s.last_day), st = s.study, days = new Set(x?.days || []), t = Date.parse(D.today);
  const strip = [...Array(30)].map((_, i) => new Date(t - (29 - i) * 864e5).toISOString().slice(0, 10));
  const gap = st && due(st.plan, D.today) - st.a.done;
  return `<div class="tgs"><span class="tg">${idle === 0 ? 'Active today' : idle < 7 ? `Active, last seen ${many(idle, 'day')} ago` : idle < 999 ? `Not active for ${many(idle, 'day')}` : 'Never active'}</span>${st ? `<span class="tg">${st.tag}</span>${streak(st.S, D.today) > 1 ? `<span class="tg">${streak(st.S, D.today)} study days in a row</span>` : ''}` : ''}</div>
  ${x ? `<div class="dy" role="img" aria-label="Opened the app on ${days.size} of the last 30 days">${strip.map(d => `<i class="${days.has(d) ? 'on' : ''}" title="${day(d)}${days.has(d) ? ': opened the app' : ''}"></i>`).join('')}</div><p class="m">Opened the app on ${days.size} of the last 30 days. ${x.saved_at ? `Last tick saved ${new Date(x.saved_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'No ticks saved yet.'}</p>` : ''}
  ${st ? `<h2 style="margin-top:20px">${esc(st.plan.title)}</h2><p><b>${st.a.done}</b> of ${st.a.total} questions done, ${st.a.total - st.a.done} left. ${gap > 0 ? `${many(gap, 'question')} behind the plan.` : 'Up to date with the plan.'}</p><p>Sunday checks: ${checks(st.S).map(c => `${day(c.week)}: ${c.got} of ${c.of}`).join(', ') || 'none yet'}</p><div class="rw">${msg(s, 'a')}</div>${s.msg_at ? `<p class="m">Message last opened on ${day(s.msg_at.slice(0, 10))} by ${esc(s.msg_by)}.</p>` : ''}${st.a.papers.map(p => paperCard(p, { student: false, today: D.today })).join('')}<p class="m">Marks are estimated from the questions the student ticked.</p>` : `<p class="nt">There is no 60-day plan for ${esc(s.grp)} yet, and no ticks in another plan.</p>`}`;
}

async function refresh(s) {
  const x = await api('admin_student', { id: s.id });
  if (x.error || $('dg').dataset.id !== s.id || !$('dg').open) return;
  study(Object.assign(s, x.student)); $('pf').innerHTML = profile(s, x); list();
}

function detail(s, note = '') {
  const g = $('dg'), fresh = !g.open;
  g.innerHTML = `<h2>${esc(s.name)}</h2><div id="pf">${profile(s)}</div><h2 style="margin-top:20px">Contact and account</h2><dl><dt>Mobile</dt><dd><a href="tel:+91${esc(s.phone)}">${esc(s.phone)}</a></dd><dt>Class</dt><dd>${esc(s.grp)}, year ${s.year}</dd><dt>College</dt><dd>${esc(s.college)}</dd><dt>Area</dt><dd>${esc(s.area)}</dd><dt>Joined</dt><dd>${day(s.created_at.slice(0, 10))}, from ${esc(s.source || 'direct')}</dd>
  <dt>Parent</dt><dd>${s.parent_phone ? `<a href="tel:+91${esc(s.parent_phone)}">${esc(s.parent_phone)}</a><br>` : ''}${CONSENT[s.consent]}${s.consent_by ? ` (${esc(s.consent_by)}, ${day(s.consent_at.slice(0, 10))})` : ''}</dd></dl><div id="nw">${note}</div>
  ${s.parent_phone ? `<p class="m">Speak to the parent before you mark this.</p><div class="rw"><button class="a" data-act="consent" data-val="confirmed">Parent said yes</button><button class="a o" data-act="consent" data-val="declined">Parent said no</button></div>` : ''}
  <div class="rw"><button class="a o" data-act="reset_pin">Give a new PIN</button><button class="a d" data-act="delete">Delete student</button><button class="a o" data-x="close">Close</button></div>`;
  g.dataset.id = s.id; if (fresh) { g.showModal(); g.scrollTop = 0; } else if (note) $('nw')?.scrollIntoView({ block: 'center' });
  refresh(s);
}

// Excel treats cells that begin with = + - @ as formulas, so those get a leading apostrophe.
const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
async function download(name, head, data) {
  const r = await api('admin_act', { action: 'export', value: `${name}, ${data.length} rows` });
  if (r.error) return r.error === 'login' ? login('Please log in again.') : void ($('msg').textContent = message(r));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...data].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${D.today}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('msg').textContent = `${data.length} rows downloaded. Keep the file private: it holds students’ numbers.`;
}

document.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { F[k] = e.target.value; limit = 100; k === 'plan' ? ideas() : list(); } });
document.addEventListener('click', async e => {
  const w = e.target.closest('[data-msg]'); // WhatsApp opens by itself; this notes that it was opened
  if (w) { const s = D.students.find(s => s.id === w.dataset.msg), r = await api('admin_act', { action: 'contact', id: s.id }); if (r.ok) { s.msg_at = D.today; s.msg_by = D.admin; list(); } return; }
  const b = e.target.closest('button'); if (!b) return; const { x, id, act, val } = b.dataset;
  if (b.dataset.mode) { mode = b.dataset.mode; return page(); }
  if ('tag' in b.dataset) { F.tag = b.dataset.tag; limit = 100; list(); return document.querySelector(`[data-tag="${F.tag}"]`).focus(); }
  if (id) return detail(D.students.find(s => s.id === id));
  if (x === 'close') return $('dg').close();
  if (x === 'more') { limit += 200; return list(); }
  if (x === 'out') { await api('admin_logout'); D = null; return login(); }
  if (x === 'all') return download('students', ['Name', 'Mobile', 'Group', 'Year', 'College', 'Area', 'Questions done', 'Questions in plan', 'Plan done %', 'Status', 'Last Sunday check', 'Message opened', 'Days active', 'Last active', 'Joined', 'Came from', 'Parent mobile', 'Parent answer', 'Can send offers'], rows.map(s => [s.name, s.phone, s.grp, s.year, s.college, s.area, s.study?.a.done ?? '', s.study?.a.total ?? '', pct(s) ?? '', s.study?.tag ?? '', last(s), s.msg_at?.slice(0, 10) ?? '', s.active_days, s.last_day, s.created_at.slice(0, 10), s.source || 'direct', s.parent_phone, CONSENT[s.consent], s.consent === 'confirmed' ? 'Yes, to parent' : 'No']));
  if (x === 'mk') return download('parents-said-yes', ['Parent mobile', 'Student name', 'Group', 'Year', 'College', 'Area', 'Said yes on', 'Noted by'], rows.filter(s => s.consent === 'confirmed').map(s => [s.parent_phone, s.name, s.grp, s.year, s.college, s.area, s.consent_at.slice(0, 10), s.consent_by]));
  if (act) {
    const s = D.students.find(s => s.id === $('dg').dataset.id);
    if ((act === 'delete' || act === 'reset_pin') && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = act === 'delete' ? 'Tap again to delete for ever' : 'Tap again: the old PIN stops working'; return; }
    b.disabled = true;
    const r = await api('admin_act', { action: act, id: s.id, value: val || '' });
    if (r.error) return r.error === 'login' ? ($('dg').close(), login('Please log in again.')) : detail(s, `<span class="er">${r.error === 'gone' ? 'This student has deleted the account.' : esc(message(r))}</span>`);
    if (act === 'delete') { D.students = D.students.filter(x => x !== s); $('dg').close(); return page(); }
    if (act === 'consent') { s.consent = val; s.consent_by = D.admin; s.consent_at = D.today; list(); return detail(s); }
    detail(s, `<p>New PIN, shown only now:</p><b class="pin">${esc(r.pin)}</b><p>Give it only on a call to ${esc(s.phone)}, so that nobody else can take the account.</p>`);
  }
});
load();
