// Local test copy of the app: node local/server.mjs   (Ctrl+C to stop)
// Runs the real api/app.js and the real supabase/schema.sql, without Vercel or Supabase:
//   - Postgres is PGlite, running inside this process. Data is kept in local/db.
//   - A small stand-in for Supabase's /rest/v1/rpc answers api/app.js.
//   - Login cookies lose their https-only marks, because Safari drops those on http://localhost.
//   - Pages are served with the rewrites and headers from vercel.json.
// Never deployed (.vercelignore). To start with empty data: stop, delete local/db, start.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = dirname(HERE), PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000, HOST = '127.0.0.1';
const ADMIN = { user: 'ahmed', pass: 'local-test-1234' }; // for this local database only

// ---------- database ----------
const db = await PGlite.create({ dataDir: process.env.LOCAL_DB || join(HERE, 'db'), extensions: { pgcrypto } });
await db.exec(`do $$ begin
  if not exists (select from pg_roles where rolname = 'service_role') then
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  end if; end $$;`); // Supabase has these roles already
await db.exec(await readFile(join(ROOT, 'supabase/schema.sql'), 'utf8'));
if (!(await db.query('select 1 from public.admins limit 1')).rows.length) await db.query('select public.create_admin($1, $2)', [ADMIN.user, ADMIN.pass]);

const listen = (server, port) => new Promise((ok, no) => server.once('error', no).listen(port, HOST, () => ok(server.address().port)));
const read = async req => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a); };

// ---------- stand-in for Supabase ----------
const KEY = 'sb_secret_local_' + randomBytes(16).toString('hex');
const rest = http.createServer(async (req, res) => {
  const send = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  try {
    const fn = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url)?.[1];
    if (req.headers.apikey !== KEY) return send(401, { message: 'Invalid API key' });
    if (req.method !== 'POST' || !fn) return send(404, { message: 'Not found' });
    const args = JSON.parse(await read(req)), names = Object.keys(args);
    if (!names.every(n => /^[a-z_]+$/.test(n))) return send(400, { message: 'Bad argument name' });
    const out = await db.transaction(async tx => {
      await tx.exec('set local role service_role'); // same rights as the secret key
      return (await tx.query(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, Object.values(args))).rows[0].r;
    });
    send(200, out);
  } catch (e) { send(400, { message: e.message }); }
});
process.env.SUPABASE_URL = `http://${HOST}:${await listen(rest, 0)}`;
process.env.SUPABASE_SECRET_KEY = KEY;
const { POST } = await import('../api/app.js'); // reads the two settings above

// ---------- website ----------
const vercel = JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8'));
const rewrites = vercel.rewrites.map(r => [new RegExp('^' + r.source.replace(/:\w+(?=\()/g, '') + '$'), r.destination]);
const headers = vercel.headers.map(h => [new RegExp('^' + h.source + '$'), h.headers]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.woff2': 'font/woff2' };
const isFile = async f => (await stat(f).catch(() => null))?.isFile();

const site = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    for (const [re, list] of headers) if (re.test(path)) for (const h of list) res.setHeader(h.key, h.value);

    if (path === '/api/app') {
      if (req.method !== 'POST') return res.writeHead(405).end();
      const h = new Headers();
      for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v));
      if (h.has('cookie')) h.set('cookie', h.get('cookie').replace(/(^|;\s*)local-aie/g, '$1__Host-aie'));
      h.set('x-real-ip', req.socket.remoteAddress);
      const r = await POST(new Request(`http://${req.headers.host}/api/app`, { method: 'POST', headers: h, body: await read(req) }));
      const out = Object.fromEntries(r.headers);
      if (out['set-cookie']) out['set-cookie'] = out['set-cookie'].replace('__Host-aie', 'local-aie').replace('; Secure', '');
      return res.writeHead(r.status, out).end(await r.text());
    }

    if (path.endsWith('.html')) return res.writeHead(308, { location: path.replace(/(index)?\.html$/, '') + url.search }).end();
    path = rewrites.find(([re]) => re.test(path))?.[1] ?? path;
    let file = normalize(join(PUBLIC, path === '/' ? 'index.html' : path)), code = 200;
    if (!file.startsWith(PUBLIC + sep)) return res.writeHead(400).end();
    if (!await isFile(file)) file += '.html';
    if (!await isFile(file)) { file = join(PUBLIC, '404.html'); code = 404; }
    if (!res.hasHeader('cache-control')) res.setHeader('cache-control', 'no-cache');
    res.writeHead(code, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file));
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }
});
await listen(site, PORT);
console.log(`App:    http://localhost:${PORT}\nAdmin:  http://localhost:${PORT}/admin   (${ADMIN.user} / ${ADMIN.pass}, unless you changed it)`);

for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { await db.close(); process.exit(0); });
