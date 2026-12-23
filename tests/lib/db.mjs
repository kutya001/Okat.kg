import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
export async function mk() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text unique, pw text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon,service_role;
 create schema realtime; create table realtime.messages(id serial, topic text, payload jsonb); alter table realtime.messages enable row level security;
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ insert into realtime.messages(topic) values($3) $$;
 create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic',true) $$;
 create schema storage; create table storage.buckets(id text,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security;
 create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $$;`);
  const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(dir + f, 'utf8'));
  return db;
}
/* вызов так, как его делает Data API: роль authenticated и личность из токена */
let q = Promise.resolve();
export const call = (db, uid, action, args = {}, fn = 'okat_api', role = 'authenticated') =>
  (q = q
    .catch(() => {})
    .then(() =>
      db.transaction(async t => {
        await t.query(`select set_config('request.uid', $1, true)`, [uid || '']);
        await t.query('set local role ' + role);
        return (await t.query(`select public.${fn}($1, $2) r`, [action, JSON.stringify(args)])).rows[0].r;
      })
    ));
export async function addUser(db, name, phone, pw = 'password') {
  const email = phone.replace(/\D/g, '') + '@phone.okat.invalid';
  const { rows } = await db.query('insert into auth.users(email, pw) values ($1, $2) returning id', [email, pw]);
  await call(db, null, 'register', { uid: rows[0].id, name, phone }, 'okat_service', 'service_role');
  return rows[0].id;
}
