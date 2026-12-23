// Регистрация по номеру телефона и сброс пароля администратором.
// Номер превращается во внутренний логин: письма и СМС не отправляются, поэтому платный СМС-провайдер не нужен.
// Функция открыта для всех (verify_jwt = false): регистрируется человек без аккаунта. Защита — лимиты и проверки ниже.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
const db = createClient(Deno.env.get('SUPABASE_URL')!, keys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const say = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const svc = async (action: string, args: unknown) => {
  const { data, error } = await db.rpc('okat_service', { action, args });
  if (error) throw error;
  return data;
};
const login = (d: string) => `${d}@phone.okat.invalid`;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return say({ error: 'POST' }, 405);
  try {
    const b = await req.json(),
      d = String(b.phone ?? '').replace(/\D/g, '');
    if (!/^996\d{9}$/.test(d)) return say({ error: 'Проверьте номер телефона' }, 400);
    const phone = `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;

    if (b.action === 'reset') {
      const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
      const { data: who } = await db.auth.getUser(token);
      if (!who?.user || !(await svc('admin', { uid: who.user.id })).ok) return say({ error: 'Недостаточно прав' }, 403);
      const { uid } = await svc('find', { phone });
      if (!uid) return say({ error: 'Такого номера нет' }, 404);
      const abc = 'abcdefghjkmnpqrstuvwxyz23456789',
        password = [...crypto.getRandomValues(new Uint8Array(10))].map(x => abc[x % abc.length]).join('');
      const { error } = await db.auth.admin.updateUserById(uid, { password });
      if (error) throw error;
      return say({ password });
    }

    const name = String(b.name ?? '').trim(),
      password = String(b.password ?? '');
    if (!name) return say({ error: 'Напишите имя' }, 400);
    if (password.length < 8 || password.length > 72) return say({ error: 'Пароль — от 8 символов' }, 400);
    /* в офисе у всех один адрес, поэтому лимит на адрес просторный */
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'none';
    if (!(await svc('throttle', { key: 'ip:' + ip, max: 40 })).ok || !(await svc('throttle', { key: 'all', max: 400 })).ok)
      return say({ error: 'Слишком много регистраций. Попробуйте через час' }, 429);
    const { data, error } = await db.auth.admin.createUser({ email: login(d), password, email_confirm: true });
    if (error) {
      if (error.code === 'email_exists' || /already/i.test(error.message)) return say({ error: 'Этот номер уже зарегистрирован. Войдите' }, 409);
      if (error.code === 'weak_password') return say({ error: 'Слишком простой пароль' }, 400);
      throw error;
    }
    try {
      await svc('register', { uid: data.user.id, name, phone });
    } catch (e) {
      await db.auth.admin.deleteUser(data.user.id);
      throw e;
    }
    return say({ ok: true });
  } catch (e) {
    console.error(e);
    return say({ error: 'Не получилось. Попробуйте ещё раз' }, 500);
  }
});
