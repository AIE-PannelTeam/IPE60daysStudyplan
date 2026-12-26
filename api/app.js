// The only server endpoint. The browser posts {a: "action", ...}; this checks the
// request, then calls one database function with the secret key.
import { createHash, randomBytes } from 'node:crypto';

const URL_ = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const KEY = (process.env.SUPABASE_SECRET_KEY || '').trim();
const STUDENT = '__Host-aie', ADMIN = '__Host-aie-admin';

const sha = s => createHash('sha256').update(s).digest('hex');
const str = (v, n = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
const phone = v => str(v, 30).replace(/[\s()-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

async function rpc(fn, args) {
  const headers = { 'content-type': 'application/json', apikey: KEY };
  if (!KEY.startsWith('sb_')) headers.authorization = `Bearer ${KEY}`; // old service_role keys only
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const reply = (body, status = 200, setCookie) => {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  if (setCookie) headers.set('set-cookie', setCookie);
  return new Response(JSON.stringify(body), { status, headers });
};

export async function POST(request) {
  // Other websites cannot send this content type or a matching origin.
  const origin = request.headers.get('origin'), host = request.headers.get('host');
  let sameSite = true;
  if (origin) { try { sameSite = new URL(origin).host === host; } catch { sameSite = false; } }
  if (!sameSite || !(request.headers.get('content-type') || '').startsWith('application/json')) return reply({ error: 'bad' }, 403);

  let b;
  try {
    const raw = await request.text();
    if (raw.length > 100000) return reply({ error: 'bad' }, 413);
    b = JSON.parse(raw);
  } catch { return reply({ error: 'bad' }, 400); }
  if (!b || typeof b !== 'object') return reply({ error: 'bad' }, 400);
  if (!URL_ || !KEY) return reply({ error: 'setup' }, 503);

  const jar = Object.fromEntries((request.headers.get('cookie') || '').split(/;\s*/).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
  const ip = sha(request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown').slice(0, 32);
  const mine = jar[STUDENT] ? sha(jar[STUDENT]) : '', admin = jar[ADMIN] ? sha(jar[ADMIN]) : '';
  const details = () => ({ name: str(b.name), college: str(b.college), area: str(b.area), year: str(b.year, 1), grp: str(b.grp, 10), parent_phone: phone(b.parent_phone) });

  try {
    switch (b.a) {
      case 'signup': case 'login': {
        const token = randomBytes(32).toString('base64url');
        const r = b.a === 'login'
          ? await rpc('app_login', { p_phone: phone(b.phone), p_pin: str(b.pin, 10), p_ip: ip, p_token: sha(token) })
          : await rpc('app_signup', { p: { ...details(), phone: phone(b.phone), pin: str(b.pin, 10), source: str(b.source, 60), guardian_ok: b.guardian_ok === true }, p_ip: ip, p_token: sha(token) });
        return reply(r, 200, r.me ? cookie(STUDENT, token, 120 * 86400) : undefined);
      }
      case 'me': return reply(mine ? await rpc('app_me', { p_token: mine }) : { me: null });
      case 'sync': return reply(await rpc('app_sync', { p_token: mine, p_plan: str(b.plan, 10), p_changes: b.changes && typeof b.changes === 'object' ? b.changes : null }));
      case 'update': return reply(await rpc('app_update', { p_token: mine, p: details() }));
      case 'logout': await rpc('app_logout', { p_token: mine }); return reply({ ok: true }, 200, cookie(STUDENT, '', 0));
      case 'delete_me': { const r = await rpc('app_delete_me', { p_token: mine }); return reply(r, 200, r.ok ? cookie(STUDENT, '', 0) : undefined); }
      case 'admin_login': {
        const token = randomBytes(32).toString('base64url');
        const r = await rpc('app_admin_login', { p_user: str(b.user, 40), p_pass: str(b.pass), p_ip: ip, p_token: sha(token) });
        return reply(r, 200, r.admin ? cookie(ADMIN, token, 12 * 3600) : undefined);
      }
      case 'admin_list': return reply(await rpc('app_admin_list', { p_token: admin, p_offset: Number.isInteger(b.offset) ? b.offset : 0 }));
      case 'admin_student': return reply(await rpc('app_admin_student', { p_token: admin, p_id: /^[0-9a-f-]{36}$/.test(b.id) ? b.id : null }));
      case 'admin_act': return reply(await rpc('app_admin_act', { p_token: admin, p_action: str(b.action, 20), p_id: /^[0-9a-f-]{36}$/.test(b.id) ? b.id : null, p_value: str(b.value) }));
      case 'admin_logout': await rpc('app_logout', { p_token: admin }); return reply({ ok: true }, 200, cookie(ADMIN, '', 0));
      default: return reply({ error: 'bad' }, 400);
    }
  } catch (e) {
    console.error('app', b.a, e.message); // never logs the request body
    return reply({ error: 'server' }, 502);
  }
}
