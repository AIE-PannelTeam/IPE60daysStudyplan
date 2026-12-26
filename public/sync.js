// Keeps one plan's ticks on this phone and, when logged in, in the student's account.
// Only changes are sent, so a tick made on one phone never wipes a tick from another.
import { api, store, forget } from './common.js';
// t: day tasks, q: questions ticked one by one, s: starred questions, r: old New/Half/Done marks, kept but no longer shown,
// d: days with a tick, c: Sunday checks as 10 x questions + remembered.
const EMPTY = () => ({ v: 1, t: {}, r: {}, s: {}, q: {}, c: {}, d: {} }), SEC = ['t', 'r', 's', 'q', 'c', 'd'];
export const clean = o => { const z = EMPTY(); for (const k of SEC) for (const [a, b] of Object.entries((o && o[k]) || {})) if (/^[\w-]{1,30}$/.test(a) && (b === 1 || b === 2 || (k === 'c' && Number.isInteger(b) && b >= 10 && b <= 99))) z[k][a] = b; return z; };
const parse = s => { try { return JSON.parse(s); } catch { return null; } };

export function planStore(plan, onChange) {
  const K = `aie-${plan}-60`, M = `aie-${plan}-sync`;
  let S = clean(parse(store.get(K))), meta = parse(store.get(M)) || {}, timer, busy = false, wait = 1500;
  meta = { owner: meta.owner || null, todo: meta.todo || {} };
  let base = structuredClone(S);
  const x = { S, ok: true, me: null, status: 'guest' };
  const write = () => { x.ok = store.set(K, JSON.stringify(x.S)) && store.set(M, JSON.stringify(meta)); };
  const waiting = () => SEC.some(k => Object.keys(meta.todo[k] || {}).length);
  const note = () => { // record what changed since the last save
    for (const k of SEC) for (const id of new Set([...Object.keys(base[k]), ...Object.keys(x.S[k])]))
      if (base[k][id] !== x.S[k][id]) (meta.todo[k] ||= {})[id] = x.S[k][id] || 0;
    base = structuredClone(x.S);
  };
  async function push(opt) {
    if (!x.me || busy) return;
    busy = true; clearTimeout(timer);
    const sent = structuredClone(meta.todo), r = await api('sync', { plan, changes: sent }, opt);
    busy = false;
    if (r.state) {
      for (const k of SEC) for (const id in sent[k] || {}) if (meta.todo[k][id] === sent[k][id]) delete meta.todo[k][id];
      const n = clean(r.state);
      for (const k of SEC) for (const [id, v] of Object.entries(meta.todo[k] || {})) v ? n[k][id] = v : delete n[k][id];
      x.S = n; base = structuredClone(n); wait = 1500; x.status = 'saved'; x.savedAt = new Date(); write(); onChange();
      if (waiting()) later();
    } else if (r.error === 'login') { x.me = null; x.status = 'guest'; onChange(); }
    else { x.status = 'offline'; wait = Math.min(wait * 2, 60000); later(); onChange(); }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(push, wait); };
  x.save = () => { note(); write(); if (x.me) { x.status = 'saving'; later(); } };
  x.flush = () => push(); // the Save button: send now instead of after the short wait
  x.login = me => {
    if (!me) return;
    if (meta.owner && meta.owner !== me.id) { // another student used this phone
      forget(); x.S = EMPTY(); base = EMPTY(); meta = { owner: null, todo: {} };
    }
    if (!meta.owner) { // ticks made before the account existed move into it
      for (const k of SEC) for (const [id, v] of Object.entries(x.S[k])) (meta.todo[k] ||= {})[id] = v;
      meta.owner = me.id;
    }
    x.me = me; x.status = 'saving'; write(); onChange(); push();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (waiting()) push({ keepalive: true }); } else push(); });
  addEventListener('online', () => push());
  return x;
}

// Sends ticks from every plan on this phone, used before logging out. False when something could not be sent.
export async function flushAll(plans) {
  let ok = true;
  for (const plan of plans) {
    const m = parse(store.get(`aie-${plan}-sync`));
    if (m && m.owner && SEC.some(k => Object.keys((m.todo || {})[k] || {}).length)) ok = !!(await api('sync', { plan, changes: m.todo })).state && ok;
  }
  return ok;
}
