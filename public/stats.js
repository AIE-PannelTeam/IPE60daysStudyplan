// Turns a student's ticks into progress, estimated marks and zones. The tracker and the admin page both use it.
import { esc } from './common.js';
import { MARKS } from './marks.js';

export const ZONES = ['Starting zone', 'Passing zone', 'Safe zone', 'Scoring zone'];
export const taskQs = t => t.q ? Object.entries(t.q).flatMap(([s, v]) => v.map(i => t.k + t.c + s + i)) : [];
export const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// A question is done when its day task is ticked, or when it is ticked by itself.
export function doneQs(D, S) {
  const z = new Set(Object.keys(S.q || {}));
  for (const x of D.days) for (const t of x.t) if (S.t[t.id]) for (const q of taskQs(t)) z.add(q);
  return z;
}

export function analyse(D, S) {
  const z = doneQs(D, S), subjects = {}, M = MARKS[D.id];
  for (const [k, s] of Object.entries(D.subj)) {
    const ch = Object.entries(s.ch).map(([c, h]) => {
      const n = {}; let done = 0, total = 0;
      for (const [t, all] of Object.entries(h.q)) { n[t] = 0; for (let i = 1; i <= all; i++) if (z.has(k + c + t + i)) n[t]++; done += n[t]; total += all; }
      return { k, c, t: h.t, q: h.q, n, done, total, status: !done ? 'New' : done === total ? 'Done' : done * 2 >= total ? 'Half done' : 'Started' };
    });
    subjects[k] = { k, name: s.name, ch, done: ch.reduce((a, x) => a + x.done, 0), total: ch.reduce((a, x) => a + x.total, 0) };
  }
  const papers = M.papers.map(p => {
    const secs = []; // one entry per section: marks ready now, the most it can give, and what each open question adds
    for (const [k, list] of Object.entries(p.parts)) for (const [types, each, answer, printed, w] of list) {
      const rows = subjects[k].ch.map((c, i) => {
        const ts = [...types].filter(t => c.q[t]), total = ts.reduce((a, t) => a + c.q[t], 0);
        return { c, total, done: ts.reduce((a, t) => a + c.n[t], 0), w: total ? (w ? w[i] : total) : 0 };
      }).filter(r => r.total);
      const sum = rows.reduce((a, r) => a + r.w, 0); // marks of chapters without practice questions go to the others
      for (const r of rows) r.gain = r.w / sum * printed * each / r.total;
      secs.push({ got: rows.reduce((a, r) => a + r.gain * r.done, 0), cap: answer * each, rows });
    }
    const raw = secs.reduce((a, s) => a + Math.min(s.got, s.cap), 0), marks = Math.floor(raw + 1e-6), zone = M.zones.filter(m => marks >= m).length;
    const subs = Object.keys(p.parts).map(k => subjects[k]), done = subs.reduce((a, s) => a + s.done, 0), total = subs.reduce((a, s) => a + s.total, 0);
    let next = null;
    if (zone < 3) { // the fewest questions that reach the next zone, most marks per question first
      const at = M.zones[zone], open = secs.flatMap(s => s.rows.map(r => ({ s, r, left: r.total - r.done }))).filter(o => o.left && o.r.gain).sort((a, b) => b.r.gain - a.r.gain);
      const got = new Map(secs.map(s => [s, s.got])), first = new Map(); let now = raw, need = 0;
      for (const o of open) while (o.left && now < at - 1e-6 && got.get(o.s) < o.s.cap - 1e-6) {
        const before = Math.min(got.get(o.s), o.s.cap); got.set(o.s, before + o.r.gain); now += Math.min(before + o.r.gain, o.s.cap) - before;
        o.left--; need++; first.set(o.r.c, (first.get(o.r.c) || 0) + 1);
      }
      next = { name: ZONES[zone + 1], at, need, first: [...first].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c, n]) => ({ c, n })) };
    }
    const exam = D.exam.find(x => x.note.startsWith('EXAM') && x.note.replace('Mathematics', 'Maths').includes(p.name))?.d;
    return { name: p.name, exam, max: p.max, zones: M.zones, marks, zone, next, subs, done, total };
  });
  const all = Object.values(subjects);
  return { subjects, papers, done: all.reduce((a, s) => a + s.done, 0), total: all.reduce((a, s) => a + s.total, 0) };
}

// Questions the plan has asked for in the days before a date (or up to and including it).
export const due = (D, day, incl) => D.days.filter(x => x.d < day || (incl && x.d === day)).reduce((a, x) => a + x.t.reduce((b, t) => b + taskQs(t).length, 0), 0);

// The two closest wins: the chapter nearest to done and the paper nearest to its next zone.
export const nearest = a => ({
  c: Object.values(a.subjects).flatMap(s => s.ch.filter(c => c.done && c.done < c.total).map(c => ({ ...c, s: s.name }))).sort((x, y) => x.total - x.done - y.total + y.done)[0],
  p: a.papers.filter(p => p.next).sort((x, y) => x.next.need - y.next.need)[0],
});

// ---------- days: streak, exams and the Sunday check ----------
export const plus = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// S.d holds the days on which the student ticked something. Yesterday still counts until today is over.
export function streak(S, today) {
  let d = S.d?.[today] ? today : plus(today, -1), n = 0;
  while (S.d?.[d]) { n++; d = plus(d, -1); }
  return n;
}
export const inDays = (n, what) => n === 0 ? `${what} is today` : `${many(n, 'day')} to ${what}`;

// The check opens each Sunday and stays open until the next one. S.c = { '2026-12-27': 53 } means 3 of 5 on that Sunday.
export const sunday = today => plus(today, -new Date(today).getUTCDay());
export const checks = S => Object.entries(S.c || {}).sort().map(([week, v]) => ({ week, got: v % 10, of: Math.floor(v / 10) }));
export const checkOpen = (D, S, today) => { const w = sunday(today); return w >= D.days[0].d && !S.c?.[w] && doneQs(D, S).size >= 5 ? w : ''; };
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return (h ^ h >>> 13) >>> 0; };
// Five ticked questions, taken from the papers in turn. The same week gives the same questions, so reloading does not help.
export function checkQs(D, S, week, who) {
  const left = Object.values([...doneQs(D, S)].sort((a, b) => hash(who + week + a) - hash(who + week + b)).reduce((m, q) => { (m[q[0]] ||= []).push(q); return m; }, {})), out = [];
  while (out.length < 5 && left.some(l => l.length)) for (const l of left) if (l.length && out.length < 5) out.push(l.shift());
  return out;
}

// Chapters the plan has already reached where a student left at least half of the questions undone.
export function skipped(D, S, today) {
  const z = doneQs(D, S), m = {};
  for (const x of D.days) if (x.d < today) for (const t of x.t) for (const q of taskQs(t)) { const c = m[t.k + t.c] ||= [0, 0]; c[0]++; if (!z.has(q)) c[1]++; }
  return Object.keys(m).filter(c => m[c][1] * 2 >= m[c][0]);
}

// The one-word label an admin sees. idle = days since the student last opened the app.
export function tag(D, a, today, idle) {
  if (!a.done) return 'Not started';
  if (idle >= 7) return 'Inactive';
  if (a.done >= due(D, today, true)) return 'Ahead';
  return a.done >= due(D, today) * 0.75 ? 'On track' : 'Behind';
}

export const advice = p => p.done === p.total ? 'Every question is done. Keep revising the ★ ones.'
  : p.zone === 3 ? `You are in the Scoring zone. Finish the last ${many(p.total - p.done, 'question')} and revise the ★ ones.`
  : `${p.zone === 2 ? 'You are safe here. Now go for more: ' : p.zone === 1 ? 'You can pass. Now make it safe: ' : ''}<b>${many(p.next.need, 'well-chosen question')}</b> can take you to the ${p.next.name} (${p.next.at} marks).`;

const bar = (done, total) => `<span class="pb"><i style="width:${done / total * 100}%"></i></span>`;
const meter = p => `<div class="zb" role="img" aria-label="About ${p.marks} of ${p.max} marks, ${ZONES[p.zone]}"><i style="width:${p.marks / p.max * 100}%"></i>${p.zones.map(m => `<u style="left:${m / p.max * 100}%"></u>`).join('')}</div>
<div class="zl" aria-hidden="true">${p.zones.map((m, i) => `<span style="left:${m / p.max * 100}%" class="${p.zone > i ? 'on' : ''}">${m}<br>${['Pass', 'Safe', 'Score'][i]}</span>`).join('')}</div>`;

// One exam paper: estimated marks, zones, and every chapter with its done and pending questions.
export function paperCard(p, { student = true, open, today } = {}) {
  return `<section class="pc"><div class="ph"><h3>${esc(p.name)}</h3><span class="tg z${p.zone}">${ZONES[p.zone]}</span></div>
<p class="pm"><b>${p.marks}</b> of ${p.max} marks ready <span class="m">· ${p.done} of ${p.total} questions, ${p.total - p.done} left</span></p>${today && p.exam >= today ? `<p class="m">${inDays(between(today, p.exam), 'the exam')}, ${new Date(p.exam + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}</p>` : ''}${meter(p)}
${student ? `<p>${advice(p)}</p>${p.next?.first.length ? `<div class="rw">${p.next.first.map(({ c, n }) => `<button class="a o" data-ch="${c.k + c.c}">${esc(c.t)}, ${many(n, 'question')}</button>`).join('')}</div>` : ''}${p.zone ? `<div class="rw"><button class="a o" data-share="${esc(p.name)}">Share my ${ZONES[p.zone]}</button></div>` : ''}` : ''}
${p.subs.map(s => `<details data-c="p${s.k}" ${open?.['p' + s.k] ? 'open' : ''}><summary><span>${p.subs.length > 1 ? esc(s.name) + ': see' : 'See'} all ${s.ch.length} chapters</span><span class="m">${s.done}/${s.total}</span></summary>
${s.ch.map(c => `<div class="cr"><span>${c.c}. ${esc(c.t)}</span><span class="m">${c.status}</span>${bar(c.done, c.total)}<span class="m">${c.done === c.total ? 'all ' + c.total : `${c.done} of ${c.total}, ${c.total - c.done} left`}</span></div>`).join('')}</details>`).join('')}</section>`;
}
