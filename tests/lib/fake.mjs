// Подмена Supabase для проверки приложения: вход, функции и файлы — здесь, правила и данные — в настоящей схеме на PGlite.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { mk, call, addUser } from './db.mjs';
const ROOT = new URL('../../', import.meta.url).pathname;
const MIME = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
  webmanifest: 'application/json',
};
export const serve = () =>
  new Promise(ok => {
    const s = http.createServer((q, r) => {
      let f = path.join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/^\/Okat\.kg/, ''));
      if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': (MIME[f.split('.').pop()] || 'text/plain') + '; charset=utf-8' }).end(
        fs.readFileSync(f)
      );
    });
    s.listen(0, () => ok({ url: `http://localhost:${s.address().port}/Okat.kg/`, close: () => s.close() }));
  });
export async function fake() {
  const db = await mk(),
    files = {},
    log = [];
  const jwt = uid =>
    ['{"alg":"HS256"}', JSON.stringify({ sub: uid, exp: 4e9, role: 'authenticated' }), 'x']
      .map(x => Buffer.from(x).toString('base64url'))
      .join('.');
  const who = q => {
    try {
      return JSON.parse(Buffer.from((q.headers().authorization || '').split('.')[1], 'base64url')).sub;
    } catch {
      return null;
    }
  };
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
    'access-control-expose-headers': '*',
  };
  const st = { down: false };
  const handler = async route => {
    const q = route.request(),
      u = new URL(q.url()),
      p = u.pathname,
      say = (status, body) =>
        route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    if (st.down) return route.abort();
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (p === '/functions/v1/account') {
      const b = q.postDataJSON(),
        d = b.phone;
      if (b.action === 'reset') return say(200, { password: 'novyi-parol' });
      try {
        await addUser(db, b.name, `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`, b.password);
        return say(200, { ok: true });
      } catch (e) {
        return say(409, { error: 'Этот номер уже зарегистрирован. Войдите' });
      }
    }
    if (p === '/auth/v1/token') {
      const b = q.postDataJSON(),
        { rows } = await db.query('select id from auth.users where email = $1 and pw = $2', [b.email, b.password]);
      if (!rows[0]) return say(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return say(200, {
        access_token: jwt(rows[0].id),
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 1e6,
        expires_at: 4e9,
        user: { id: rows[0].id },
      });
    }
    if (p.startsWith('/auth/')) return say(200, { id: who(q) });
    if (p === '/rest/v1/rpc/okat_api') {
      const b = q.postDataJSON();
      log.push(b.action);
      try {
        return say(200, await call(db, who(q), b.action, b.args));
      } catch (e) {
        return say(e.code === '28000' ? 403 : 400, { code: e.code, message: e.message });
      }
    }
    if (p.startsWith('/storage/v1/object/sign/') && q.method() === 'POST')
      return say(200, { signedURL: p.replace('/storage/v1', '') + '?token=1' });
    if (p.startsWith('/storage/v1/object/')) {
      const key = p.replace(/^\/storage\/v1\/object\/(public\/)?/, '');
      if (q.method() === 'POST') {
        files[key] = 1;
        return say(200, { Key: key });
      }
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        headers: cors,
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#cde"/></svg>',
      });
    }
    return say(404, {});
  };
  return { db, files, log, handler, st };
}
