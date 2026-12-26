-- Ahmed's Institute study app: database setup.
-- Paste this whole file in Supabase > SQL Editor > New query, then press Run.
-- It is safe to run again: it does not delete data.
--
-- How access works: no table can be read from a browser. The website's server
-- (api/app.js) calls the app_* functions below with the secret key, and each
-- function checks the login token before it returns anything.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.students (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 2 and 60),
  phone          text not null unique check (phone ~ '^[6-9][0-9]{9}$'),
  pin_hash       text not null,
  college        text not null check (char_length(college) between 2 and 80),
  area           text not null check (char_length(area) between 2 and 60),
  year           smallint not null check (year in (1, 2)),
  grp            text not null check (grp in ('MPC','BiPC','CEC','MEC','ACE','HEC','Other')),
  source         text not null default '' check (char_length(source) <= 30),
  parent_phone   text check (parent_phone ~ '^[6-9][0-9]{9}$'),
  -- none: no parent number. requested: student gave the number, parent not asked yet.
  -- confirmed / declined: set by an admin after speaking to the parent.
  consent        text not null default 'none' check (consent in ('none','requested','confirmed','declined')),
  consent_at     timestamptz,
  consent_by     text,
  guardian_ok_at timestamptz not null default now(),
  fails          int not null default 0,
  locked_until   timestamptz,
  created_at     timestamptz not null default now(),
  last_seen      timestamptz not null default now()
);

-- When an admin last opened a WhatsApp message to the student from the follow-up list.
alter table public.students add column if not exists msg_at timestamptz, add column if not exists msg_by text;

create table if not exists public.admins (
  username     text primary key,
  pass_hash    text not null,
  fails        int not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.sessions (
  token_hash text primary key,
  student_id uuid references public.students on delete cascade,
  admin      text references public.admins on delete cascade,
  expires_at timestamptz not null,
  check ((student_id is null) <> (admin is null))
);
create index if not exists sessions_student on public.sessions (student_id);

create table if not exists public.progress (
  student_id uuid not null references public.students on delete cascade,
  plan       text not null check (plan ~ '^(mpc|bipc|cec)[12]$'),
  state      jsonb not null default '{"t":{},"r":{},"s":{},"q":{}}',
  tasks_done int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, plan)
);

create table if not exists public.activity (
  student_id uuid not null references public.students on delete cascade,
  day        date not null,
  primary key (student_id, day)
);
create index if not exists activity_day on public.activity (day);

create table if not exists public.attempts (
  ip   text not null,
  kind text not null,
  at   timestamptz not null default now()
);
create index if not exists attempts_ip on public.attempts (ip, kind, at);

create table if not exists public.admin_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  admin  text not null,
  action text not null,
  detail text not null default ''
);

-- ---------- helpers ----------

create or replace function public.app_today() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.app_tidy(v text) returns text
language sql immutable set search_path = '' as
$$ select btrim(regexp_replace(coalesce(v, ''), '\s+', ' ', 'g')) $$;

create or replace function public.app_weak_pin(pin text, phone text) returns boolean
language sql immutable set search_path = '' as
$$ select pin ~ '^(.)\1{3}$'
       or position(pin in '01234567890') > 0
       or position(pin in '09876543210') > 0
       or pin = right(phone, 4) $$;

-- True for numbers people make up: 9999999999, 9898989898, 9876543210, 9000000001, 9012390123.
-- It cannot prove that a number is in use or belongs to the student; only a code sent to the phone can.
create or replace function public.app_fake_phone(p text) returns boolean
language sql immutable set search_path = '' as
$$ select p ~ '(.)\1{5}'                                                          -- the same digit 6 times in a row
       or p ~ '^(.{5})\1$'                                                       -- the same 5 digits twice
       or (select count(distinct c) from regexp_split_to_table(p, '') as c) <= 2 -- only one or two different digits
       or exists (select from generate_series(1, 5) as i                         -- 6 digits counting up or down
                  where position(substr(p, i, 6) in '01234567890') > 0 or position(substr(p, i, 6) in '09876543210') > 0) $$;

-- True when this connection made too many tries in the last hour. Limits are high
-- because many phones on one mobile network or college wifi share an address.
create or replace function public.app_too_many(p_ip text, p_kind text, p_max int) returns boolean
language plpgsql set search_path = '' as $$
begin
  if random() < 0.02 then
    delete from public.attempts where at < now() - interval '1 day';
    delete from public.sessions where expires_at < now();
  end if;
  return (select count(*) >= p_max from public.attempts
          where ip = p_ip and kind = p_kind and at > now() - interval '1 hour');
end $$;

create or replace function public.app_student(p_token text) returns uuid
language sql stable set search_path = '' as
$$ select student_id from public.sessions
   where token_hash = p_token and student_id is not null and expires_at > now() $$;

create or replace function public.app_admin(p_token text) returns text
language sql stable set search_path = '' as
$$ select admin from public.sessions
   where token_hash = p_token and admin is not null and expires_at > now() $$;

create or replace function public.app_profile(p_id uuid) returns jsonb
language sql stable set search_path = '' as
$$ select jsonb_build_object('id', id, 'name', name, 'phone', phone, 'college', college,
     'area', area, 'year', year, 'grp', grp, 'parent_phone', coalesce(parent_phone, ''), 'consent', consent)
   from public.students where id = p_id $$;

-- Checks the details form. Returns an error code, or null when all is well.
create or replace function public.app_check_details(p jsonb) returns text
language sql immutable set search_path = '' as
$$ select case
     when char_length(public.app_tidy(p->>'name')) not between 2 and 60 then 'name'
     when char_length(public.app_tidy(p->>'college')) not between 2 and 80 then 'college'
     when char_length(public.app_tidy(p->>'area')) not between 2 and 60 then 'area'
     when coalesce(p->>'year', '') not in ('1','2') then 'year'
     when coalesce(p->>'grp', '') not in ('MPC','BiPC','CEC','MEC','ACE','HEC','Other') then 'grp'
     when coalesce(p->>'parent_phone', '') <> '' and p->>'parent_phone' !~ '^[6-9][0-9]{9}$' then 'parent_phone'
     when coalesce(p->>'parent_phone', '') <> '' and public.app_fake_phone(p->>'parent_phone') then 'fake_parent'
   end $$;

-- ---------- students ----------

create or replace function public.app_signup(p jsonb, p_ip text, p_token text) returns jsonb
language plpgsql set search_path = '' as $$
declare e text; v_id uuid; v_phone text := coalesce(p->>'phone', ''); v_pin text := coalesce(p->>'pin', '');
        v_parent text := nullif(p->>'parent_phone', '');
begin
  if public.app_too_many(p_ip, 'signup', 150) then return '{"error":"busy"}'; end if;
  insert into public.attempts (ip, kind) values (p_ip, 'signup');
  e := public.app_check_details(p);
  if e is not null then return jsonb_build_object('error', e); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then return '{"error":"phone"}'; end if;
  if public.app_fake_phone(v_phone) then return '{"error":"fake_phone"}'; end if;
  if v_parent = v_phone then return '{"error":"parent_same"}'; end if;
  if v_pin !~ '^[0-9]{4}$' then return '{"error":"pin"}'; end if;
  if public.app_weak_pin(v_pin, v_phone) then return '{"error":"weak_pin"}'; end if;
  if (p->>'guardian_ok') is distinct from 'true' then return '{"error":"guardian"}'; end if;
  insert into public.students (name, phone, pin_hash, college, area, year, grp, source, parent_phone, consent)
  values (public.app_tidy(p->>'name'), v_phone, extensions.crypt(v_pin, extensions.gen_salt('bf', 8)),
          public.app_tidy(p->>'college'), public.app_tidy(p->>'area'), (p->>'year')::smallint, p->>'grp',
          left(regexp_replace(lower(coalesce(p->>'source', '')), '[^a-z0-9_-]', '', 'g'), 30),
          v_parent, case when v_parent is null then 'none' else 'requested' end)
  on conflict (phone) do nothing returning id into v_id;
  if v_id is null then return '{"error":"exists"}'; end if;
  insert into public.sessions (token_hash, student_id, expires_at) values (p_token, v_id, now() + interval '120 days');
  insert into public.activity values (v_id, public.app_today()) on conflict do nothing;
  return jsonb_build_object('me', public.app_profile(v_id));
end $$;

-- Wrong PINs: 5 in a row lock the number for 15 minutes; from the 10th on, every 5th locks it for a day.
create or replace function public.app_login(p_phone text, p_pin text, p_ip text, p_token text) returns jsonb
language plpgsql set search_path = '' as $$
declare s public.students; n int;
begin
  if public.app_too_many(p_ip, 'login', 60) then return '{"error":"busy"}'; end if;
  select * into s from public.students where phone = p_phone for update;
  if s.id is null then
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf', 8)); -- same time as a real check
    insert into public.attempts (ip, kind) values (p_ip, 'login');
    return '{"error":"wrong"}';
  end if;
  if s.locked_until > now() then
    return jsonb_build_object('error', 'locked', 'minutes', ceil(extract(epoch from s.locked_until - now()) / 60));
  end if;
  if extensions.crypt(coalesce(p_pin, ''), s.pin_hash) is distinct from s.pin_hash then
    n := s.fails + 1;
    update public.students set fails = n, locked_until = case when n % 5 <> 0 then null
      when n >= 10 then now() + interval '1 day' else now() + interval '15 minutes' end where id = s.id;
    insert into public.attempts (ip, kind) values (p_ip, 'login');
    return '{"error":"wrong"}';
  end if;
  update public.students set fails = 0, locked_until = null, last_seen = now() where id = s.id;
  insert into public.sessions (token_hash, student_id, expires_at) values (p_token, s.id, now() + interval '120 days');
  insert into public.activity values (s.id, public.app_today()) on conflict do nothing;
  return jsonb_build_object('me', public.app_profile(s.id));
end $$;

create or replace function public.app_me(p_token text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id uuid := public.app_student(p_token);
begin
  if v_id is null then return '{"me":null}'; end if;
  return jsonb_build_object('me', public.app_profile(v_id));
end $$;

create or replace function public.app_logout(p_token text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  delete from public.sessions where token_hash = p_token;
  return '{"ok":true}';
end $$;

create or replace function public.app_update(p_token text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id uuid := public.app_student(p_token); e text; v_parent text := nullif(p->>'parent_phone', '');
begin
  if v_id is null then return '{"error":"login"}'; end if;
  e := public.app_check_details(p);
  if e is not null then return jsonb_build_object('error', e); end if;
  if v_parent = (select phone from public.students where id = v_id) then return '{"error":"parent_same"}'; end if;
  update public.students set name = public.app_tidy(p->>'name'), college = public.app_tidy(p->>'college'),
    area = public.app_tidy(p->>'area'), year = (p->>'year')::smallint, grp = p->>'grp',
    -- a changed parent number must be confirmed again
    consent    = case when v_parent is null then 'none' when v_parent is distinct from parent_phone then 'requested' else consent end,
    consent_at = case when v_parent is not distinct from parent_phone then consent_at end,
    consent_by = case when v_parent is not distinct from parent_phone then consent_by end,
    parent_phone = v_parent
  where id = v_id;
  return jsonb_build_object('me', public.app_profile(v_id));
end $$;

-- Students cannot delete an account themselves; an admin does it when asked.
drop function if exists public.app_delete_me(text);

-- p_changes = {"t":{"A1V1":1},"q":{"A1V2":1},"s":{"A1V3":0}}; 0 removes the mark.
-- t: day tasks, q: single questions, s: starred questions, r: old chapter marks,
-- d: days with a tick, c: Sunday checks as 10 x questions + remembered, so 53 is 3 of 5.
-- Only what changed is sent, so two phones do not wipe each other's ticks.
create or replace function public.app_sync(p_token text, p_plan text, p_changes jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id uuid := public.app_student(p_token); st jsonb; sec text; k text; v jsonb; part jsonb;
        empty constant jsonb := '{"t":{},"r":{},"s":{},"q":{}}';
begin
  if v_id is null then return '{"error":"login"}'; end if;
  if p_plan !~ '^(mpc|bipc|cec)[12]$' then return '{"error":"plan"}'; end if;
  insert into public.progress (student_id, plan) values (v_id, p_plan) on conflict do nothing;
  select state into st from public.progress where student_id = v_id and plan = p_plan for update;
  st := coalesce(st, empty);
  if p_changes is not null and jsonb_typeof(p_changes) = 'object' then
    foreach sec in array array['t','r','s','q','c','d'] loop
      if jsonb_typeof(p_changes->sec) is distinct from 'object' then continue; end if;
      part := coalesce(st->sec, '{}');
      for k, v in select * from jsonb_each(p_changes->sec) limit 3000 loop
        if k !~ '^[A-Za-z0-9_-]{1,30}$' then continue; end if;
        if v = '0'::jsonb then part := part - k;
        elsif v in ('1'::jsonb, '2'::jsonb) or (sec = 'c' and v::text ~ '^[1-9][0-9]$') then part := part || jsonb_build_object(k, v); end if;
      end loop;
      st := jsonb_set(st, array[sec], part);
    end loop;
    if length(st::text) > 60000 then return '{"error":"too_big"}'; end if;
    update public.progress set state = st, updated_at = now(),
      tasks_done = (select count(*) from jsonb_object_keys(st->'t')) where student_id = v_id and plan = p_plan;
  end if;
  update public.students set last_seen = now() where id = v_id;
  insert into public.activity values (v_id, public.app_today()) on conflict do nothing;
  return jsonb_build_object('state', st);
end $$;

-- ---------- admins ----------

-- Run by hand in the SQL Editor to add an admin or change a password:
--   select create_admin('ahmed', 'a long password');
create or replace function public.create_admin(p_user text, p_pass text) returns text
language plpgsql set search_path = '' as $$
begin
  if p_user !~ '^[a-z0-9_.-]{3,30}$' then raise exception 'Username: 3 to 30 small letters or digits'; end if;
  if char_length(p_pass) < 10 then raise exception 'Password: at least 10 characters'; end if;
  insert into public.admins (username, pass_hash) values (p_user, extensions.crypt(p_pass, extensions.gen_salt('bf', 10)))
  on conflict (username) do update set pass_hash = excluded.pass_hash, fails = 0, locked_until = null;
  delete from public.sessions where admin = p_user;
  return 'Admin saved: ' || p_user;
end $$;

create or replace function public.app_admin_login(p_user text, p_pass text, p_ip text, p_token text) returns jsonb
language plpgsql set search_path = '' as $$
declare a public.admins;
begin
  if public.app_too_many(p_ip, 'admin', 20) then return '{"error":"busy"}'; end if;
  select * into a from public.admins where username = lower(btrim(p_user)) for update;
  if a.locked_until > now() then
    return jsonb_build_object('error', 'locked', 'minutes', ceil(extract(epoch from a.locked_until - now()) / 60));
  end if;
  if a.username is null or extensions.crypt(coalesce(p_pass, ''), a.pass_hash) is distinct from a.pass_hash then
    insert into public.attempts (ip, kind) values (p_ip, 'admin');
    update public.admins set fails = fails + 1,
      locked_until = case when (fails + 1) % 5 = 0 then now() + interval '15 minutes' end where username = a.username;
    return '{"error":"wrong"}';
  end if;
  update public.admins set fails = 0, locked_until = null where username = a.username;
  insert into public.sessions (token_hash, admin, expires_at) values (p_token, a.username, now() + interval '12 hours');
  insert into public.admin_log (admin, action) values (a.username, 'login');
  return jsonb_build_object('admin', a.username);
end $$;

-- What an admin sees of one student. work holds the ticks; the page turns them into marks and zones.
create or replace function public.app_admin_row(s public.students) returns jsonb
language sql stable set search_path = '' as
$$ select jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone, 'college', s.college, 'area', s.area,
     'year', s.year, 'grp', s.grp, 'source', s.source, 'parent_phone', coalesce(s.parent_phone, ''),
     'consent', s.consent, 'consent_at', s.consent_at, 'consent_by', s.consent_by, 'msg_at', s.msg_at, 'msg_by', s.msg_by, 'created_at', s.created_at,
     'last_day', (select max(a.day) from public.activity a where a.student_id = s.id),
     'active_days', (select count(*) from public.activity a where a.student_id = s.id),
     'work', coalesce((select jsonb_object_agg(p.plan, p.state - 'r')
                       from public.progress p where p.student_id = s.id), '{}')) $$;

-- One student, read again when an admin opens the profile, with the last 30 days and the last save.
create or replace function public.app_admin_student(p_token text, p_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare s public.students;
begin
  if public.app_admin(p_token) is null then return '{"error":"login"}'; end if;
  select * into s from public.students where id = p_id;
  if s.id is null then return '{"error":"gone"}'; end if;
  return jsonb_build_object('student', public.app_admin_row(s),
    'days', (select coalesce(jsonb_agg(a.day order by a.day), '[]') from public.activity a
             where a.student_id = p_id and a.day > public.app_today() - 30),
    'saved_at', (select max(p.updated_at) from public.progress p where p.student_id = p_id and p.state->'t' || coalesce(p.state->'q', '{}') <> '{}'));
end $$;

create or replace function public.app_admin_list(p_token text, p_offset int) returns jsonb
language plpgsql set search_path = '' as $$
declare v_admin text := public.app_admin(p_token);
begin
  if v_admin is null then return '{"error":"login"}'; end if;
  return jsonb_build_object('admin', v_admin, 'today', public.app_today(),
    'total', (select count(*) from public.students),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d::date, 'n',
               (select count(*) from public.activity a where a.day = g.d::date)) order by g.d), '[]')
             from generate_series(public.app_today() - 29, public.app_today(), interval '1 day') as g(d)),
    'students', (select coalesce(jsonb_agg(public.app_admin_row(x::public.students) order by x.created_at desc, x.id), '[]') from (
       select * from public.students s order by s.created_at desc, s.id limit 500 offset greatest(p_offset, 0)) x)); -- 500 keeps one answer small enough for Vercel
end $$;

create or replace function public.app_admin_act(p_token text, p_action text, p_id uuid, p_value text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_admin text := public.app_admin(p_token); v_phone text; v_pin text; b bytea;
begin
  if v_admin is null then return '{"error":"login"}'; end if;
  if p_action = 'export' then
    insert into public.admin_log (admin, action, detail) values (v_admin, 'export', left(p_value, 200));
    return '{"ok":true}';
  end if;
  select phone into v_phone from public.students where id = p_id for update;
  if v_phone is null then return '{"error":"gone"}'; end if;
  if p_action = 'reset_pin' then
    loop
      b := extensions.gen_random_bytes(4);
      v_pin := lpad(((get_byte(b,0)*16777216::bigint + get_byte(b,1)*65536 + get_byte(b,2)*256 + get_byte(b,3)) % 10000)::text, 4, '0');
      exit when not public.app_weak_pin(v_pin, v_phone);
    end loop;
    update public.students set pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf', 8)), fails = 0, locked_until = null where id = p_id;
    delete from public.sessions where student_id = p_id;
  elsif p_action = 'consent' and p_value in ('requested','confirmed','declined') then
    if (select parent_phone from public.students where id = p_id) is null then return '{"error":"no_parent"}'; end if;
    update public.students set consent = p_value, consent_at = now(), consent_by = v_admin where id = p_id;
  elsif p_action = 'contact' then
    update public.students set msg_at = now(), msg_by = v_admin where id = p_id;
  elsif p_action = 'delete' then
    delete from public.students where id = p_id;
  else
    return '{"error":"action"}';
  end if;
  insert into public.admin_log (admin, action, detail)
  values (v_admin, p_action, p_id::text || case when p_action = 'consent' then ' ' || p_value else '' end);
  return jsonb_build_object('ok', true, 'pin', v_pin);
end $$;

-- ---------- lock everything: only the server's secret key may use it ----------

do $$
declare r record;
begin
  for r in select unnest(array['students','admins','sessions','progress','activity','attempts','admin_log']) as t loop
    execute format('alter table public.%I enable row level security', r.t);
    execute format('revoke all on public.%I from public, anon, authenticated', r.t);
    execute format('grant select, insert, update, delete on public.%I to service_role', r.t);
  end loop;
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'app\_%' or p.proname = 'create_admin') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.proname <> 'create_admin' then execute format('grant execute on function %s to service_role', r.f);
    else execute format('revoke all on function %s from service_role', r.f); end if;
  end loop;
end $$;
grant usage on schema public, extensions to service_role;
notify pgrst, 'reload schema';
