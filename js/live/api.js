'use strict';
/* ================= СЕРВЕР =================
   Это рабочее приложение: те же экраны, что в прототипе (/demo/), но данные общие и лежат в базе.
   Все запросы идут в одну функцию okat_api; права, цены, остатки и время приёма проверяет сервер.
   Ключ ниже публичный: он только указывает на проект и сам по себе ничего не открывает. */
const CFG = { url: 'https://eslvntqovrpeqirsgjul.supabase.co', key: 'sb_publishable_C9Nm-vju4yjDbbcdDzvhYg_XdPHAFdv' };
const sb = supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: 'okat.auth' } });
const PHOTO = CFG.url + '/storage/v1/object/public/photos/';
const LIVE = {
  uid: null,
  ready: false, // данные загружены, можно показывать приложение
  screen: 'load', // экран до входа: load, auth, fail
  today: '', // дата на сервере
  skew: 0, // на сколько минут часы телефона расходятся с сервером
  near: { total: 0, by: {}, dishes: {} }, // сколько людей заказали с моей точки
  taken: {}, // сколько порций уже разобрали: { заведение: { блюдо: n } }
  past: {}, // история кухни за 30 дней
  pending: 0,
  ops: 0, // сколько изменений сейчас отправляется
  rev: 0, // растёт с каждым изменением: устаревший ответ не перезапишет новое
  chain: {},
  joined: false,
};
const NET = 'Нет связи. Проверьте интернет';

async function api(action, args = {}) {
  let r;
  try {
    r = await sb.rpc('okat_api', { action, args });
  } catch (err) {
    throw { text: NET, net: true };
  }
  if (!r.error) return r.data;
  const e = r.error;
  if (e.code === 'P0001') throw { text: e.message };
  if (e.code === '28000' || e.code === 'PGRST301' || e.code === 'PGRST303' || r.status === 401)
    throw { text: 'Войдите снова', auth: true };
  if (!r.status) throw { text: NET, net: true };
  console.error(action, e);
  throw { text: 'Не получилось. Попробуйте ещё раз' };
}

/* изменение: на экране оно уже видно, здесь уходит на сервер. Изменения с одним ключом идут по очереди.
   Когда всё отправлено, данные перечитываются; если сервер отказал — показываем причину и возвращаем как было */
function op(action, args, key = args.id || action) {
  LIVE.ops++;
  LIVE.rev++;
  const run = (LIVE.chain[key] || Promise.resolve()).then(() => api(action, args));
  const done = run.then(
    data => ({ ok: true, data }),
    e => {
      toast(e.text);
      if (e.auth) signedOut();
      return { ok: false, error: e };
    }
  );
  LIVE.chain[key] = done;
  done.then(() => {
    if (LIVE.chain[key] === done) delete LIVE.chain[key];
    LIVE.ops--;
    LIVE.rev++;
    if (!LIVE.ops) pullSoon('live', 0);
  });
  return done;
}

/* картинка из data-URL в хранилище; возвращает путь к файлу */
async function upload(bucket, dataUrl) {
  const bin = atob(dataUrl.split(',')[1]),
    buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const path = LIVE.uid + '/' + crypto.randomUUID() + '.jpg';
  const { error } = await sb.storage
    .from(bucket)
    .upload(path, new Blob([buf], { type: 'image/jpeg' }), { contentType: 'image/jpeg' });
  if (error) {
    console.error(error);
    throw { text: 'Картинка не загрузилась. Попробуйте ещё раз' };
  }
  return path;
}
/* чеки закрыты: ссылку на просмотр сервер выдаёт на час и только клиенту и его кухне */
const SIGNED = {};
receiptSrc = (o, r) => {
  const c = SIGNED[r.img];
  if (c && c.till > Date.now()) return c.url;
  if (!c || !c.wait) {
    SIGNED[r.img] = { wait: true };
    sb.storage
      .from('receipts')
      .createSignedUrl(r.img, 3600)
      .then(({ data }) => {
        SIGNED[r.img] = data ? { url: data.signedUrl, till: Date.now() + 3500e3 } : null;
        if (data) render();
      })
      .catch(() => (SIGNED[r.img] = null));
  }
  return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"/>');
};
