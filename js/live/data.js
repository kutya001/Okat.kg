'use strict';
/* ================= ДАННЫЕ С СЕРВЕРА =================
   Ответы сервера раскладываются в те же списки, с которыми работают экраны. Каталог (заведения, блюда, меню,
   отзывы, точки) и живая часть (заказы, остатки, уведомления) загружаются отдельно. */
const refill = (arr, src) => arr.splice(0, arr.length, ...src);
/* демо-данные из общих файлов рабочему приложению не нужны */
[POINTS, KITCHENS, DISHES, REVIEWS, PEOPLE, ORDERS].forEach(a => (a.length = 0));
Object.keys(MENU).forEach(k => delete MENU[k]);
Object.assign(S.me, { name: '', phone: '', pointId: null });
S.kid = null;

const dayOff = date => Math.round((Date.parse(date) - Date.parse(LIVE.today)) / 864e5);
const dateOf = off => new Date(Date.parse(LIVE.today) + off * 864e5).toISOString().slice(0, 10);
const mine = () => KITCHENS.filter(k => k.own);
const xy = ll => ({ x: Math.round(480 + (ll[1] - 74.6015) * 23500), y: Math.round(470 - (ll[0] - 42.8741) * 27600) });
const nowHM = () => new Date(Date.now() + (360 + LIVE.skew) * 6e4).toISOString().slice(11, 16);

function setClock(d) {
  if (LIVE.today && LIVE.today !== d.today) return location.reload(); // наступил новый день
  LIVE.today = d.today;
  const [y, m, day] = d.today.split('-').map(Number);
  NOW.setHours(12, 0, 0, 0);
  NOW.setFullYear(y, m - 1, day);
  LIVE.skew = 0;
  const diff = toMin(d.now) - toMin(nowHM());
  if (Math.abs(diff) > 1) LIVE.skew = diff;
  S.time = nowHM();
}

/* то, что уходит на сервер при сохранении заведения, блюда и меню */
const outKitchen = k => ({
  kid: k.id,
  ...Object.fromEntries(
    ['name', 'type', 'addr', 'phone', 'fee', 'freeFrom', 'pay', 'payTo', 'def'].map(f => [f, k[f]])
  ),
  lat: k.ll[0],
  lng: k.ll[1],
  paused: !!k.paused,
});
const outDish = d => ({
  ...Object.fromEntries(
    ['id', 'kid', 'name', 'cat', 'kind', 'price', 'cost', 'em', 'w', 'desc', 'kcal', 'p', 'f', 'c', 'tags'].map(f => [
      f,
      d[f],
    ])
  ),
  img: (d.img || '').replace(PHOTO, ''),
  gone: d.gone ? 1 : 0,
});
const outMenu = (kid, m) => ({
  kid,
  date: dateOf(m.day),
  ...Object.fromEntries(['published', 'note', 'from', 'to', 'dFrom', 'dTo', 'min', 'items'].map(f => [f, m[f]])),
});
/* BASE — что из своего уже лежит на сервере; отличия от него и есть несохранённые правки кухни */
let BASE = {};
function ownDocs() {
  const out = {};
  for (const k of mine()) {
    out['k:' + k.id] = ['kitchen_save', outKitchen(k)];
    for (const d of DISHES) if (d.kid === k.id) out['d:' + d.id] = ['dish', outDish(d)];
    for (const m of Object.values(MENU[k.id]))
      if (m.day >= 0) out['m:' + k.id + ':' + m.day] = ['menu', outMenu(k.id, m)];
  }
  return out;
}
const setBase = () => (BASE = Object.fromEntries(Object.entries(ownDocs()).map(([k, v]) => [k, JSON.stringify(v[1])])));
const dirty = () => {
  if (!BASE) return [];
  const now = ownDocs();
  return [
    ...Object.entries(now).filter(([k, v]) => BASE[k] !== JSON.stringify(v[1])),
    ...Object.keys(BASE)
      .filter(k => k[0] === 'm' && !now[k])
      .map(k => [k, ['menu', { kid: k.split(':')[1], date: dateOf(+k.split(':')[2]), del: true }]]),
  ];
};
let flushT, flushing;
const flushSoon = () => {
  clearTimeout(flushT);
  flushT = setTimeout(flush, 500);
};
async function flush() {
  if (!LIVE.ready || flushing) return;
  const list = dirty();
  if (!list.length) return;
  flushing = true;
  let bad = false;
  try {
    /* фото новых блюд сначала кладём в хранилище */
    for (const d of DISHES)
      if (d.img && d.img.startsWith('data:'))
        try {
          d.img = PHOTO + (await upload('photos', d.img));
        } catch (e) {
          d.img = '';
          toast(e.text || NET);
        }
    const rank = { k: 0, d: 1, m: 2 };
    for (const [key] of list.sort((a, b) => rank[a[0][0]] - rank[b[0][0]])) {
      const cur = ownDocs()[key],
        [action, args] = cur || ['menu', { kid: key.split(':')[1], date: dateOf(+key.split(':')[2]), del: true }],
        r = await op(action, args, 'own');
      if (!r.ok) {
        bad = true;
        break;
      }
      if (cur) BASE[key] = JSON.stringify(args);
      else delete BASE[key];
    }
  } finally {
    flushing = false;
  }
  if (bad) {
    BASE = null; // сервер не принял правку: показываем то, что сохранено на самом деле
    pullSoon('catalog', 0);
  } else if (dirty().length) flushSoon();
}

function applyCatalog(d) {
  if (setClock(d)) return;
  Object.assign(S.me, {
    name: d.me.name,
    phone: d.me.phone,
    office: d.me.office,
    notif: d.me.notif,
    pointId: d.me.pointId,
  });
  LIVE.admin = d.me.admin;
  S.fav = d.me.fav || {};
  refill(
    POINTS,
    d.points.map(p => ({ ...p, ll: [p.lat, p.lng], ...xy([p.lat, p.lng]) }))
  );
  if (!point(S.me.pointId)) S.me.pointId = null;
  refill(DISHES, []);
  Object.keys(MENU).forEach(k => delete MENU[k]);
  refill(
    KITCHENS,
    d.kitchens.map(({ dishes, menus, stars: avg, votes, lat, lng, ...k }) => ({
      ...k,
      em: TYPES[k.type].icon,
      ll: [lat, lng],
      ...xy([lat, lng]),
      rating: votes ? Number(avg).toFixed(1).replace('.', ',') : 'новое',
      rn: votes,
    }))
  );
  d.kitchens.forEach(({ dishes, menus }, i) => {
    const k = KITCHENS[i];
    DISHES.push(...dishes.map(x => ({ ...x, img: x.img ? PHOTO + x.img : '' })));
    const book = menuBook(k.id);
    for (const { date, ...m } of menus) book[dayOff(date)] = { day: dayOff(date), ...m };
    book[0] ??= mkMenu(k, 0);
    const t = menus.some(m => dayOff(m.date) === 0) ? book[0] : k.def;
    ['from', 'to', 'dFrom', 'dTo', 'min'].forEach(f => (k[f] = t[f]));
  });
  refill(
    REVIEWS,
    d.reviews.map(r => ({ ...r, day: dayOff(r.date), seed: 1 }))
  );
  if (!mine().some(k => k.id === S.kid)) {
    S.kid = mine().length ? mine()[0].id : null;
    S.mdoc = null;
  }
  if (S.mdoc != null && !(S.kid && MENU[S.kid][S.mdoc])) S.mdoc = null;
  if (S.cview && !kitchen(S.cview.id)) S.cview = null;
  setBase();
}
function applyLive(d) {
  if (setClock(d)) return;
  const had = new Set(NOTES.map(n => n.id)),
    first = !LIVE.ready;
  refill(
    ORDERS,
    d.orders.map(o => ({ ...o, day: dayOff(o.day) }))
  );
  Object.assign(LIVE, { near: d.near, taken: d.taken, pending: d.pending });
  refill(NOTES, d.notes);
  if (
    S.sheet &&
    S.sheet.id &&
    ['oedit', 'opay', 'rate', 'reject', 'rcpt', 'kchange', 'odet', 'cancel'].includes(S.sheet.type) &&
    !order(S.sheet.id)
  )
    S.sheet = null;
  if (S.sheet && S.sheet.type === 'kchange' && (order(S.sheet.id).change || {}).st !== 'wait') S.sheet = null;
  if (S.cview && S.cview.kind === 'checkout') {
    if (cartCnt(S.cview.id)) useCo(S.cview.id);
    else S.cview = { kind: 'kitchen', id: S.cview.id };
  }
  if (first) return;
  const fresh = NOTES.filter(n => !had.has(n.id) && !n.read);
  if (fresh.some(n => n.to !== 'me')) chime();
  const show = fresh.filter(n => n.to === noteTo()).pop();
  if (show) toast(show.title);
}

/* ---------- когда перечитывать ---------- */
const PT = {};
const pullSoon = (what, ms = 200) => {
  clearTimeout(PT[what]);
  PT[what] = setTimeout(() => pull(what), ms);
};
async function pull(what) {
  if (!LIVE.uid) return;
  /* свои правки ещё отправляются — подождём, чтобы не затереть их старым ответом */
  if (LIVE.ops || flushing || (what === 'catalog' && BASE && dirty().length)) {
    if (what === 'catalog') flushSoon();
    return pullSoon(what, 700);
  }
  const rev = LIVE.rev;
  try {
    const d = await api(what);
    if (rev !== LIVE.rev || (what === 'catalog' && BASE && dirty().length)) return pullSoon(what, 300);
    what === 'catalog' ? applyCatalog(d) : applyLive(d);
    LIVE.off = false;
    render();
  } catch (e) {
    if (e.auth) return signedOut();
    if (!e.net) throw e;
    if (!LIVE.off) toast(NET);
    LIVE.off = true;
  }
}
/* звук новой заявки в кабинете кухни */
let audio;
document.addEventListener('pointerdown', () => (audio ??= new (window.AudioContext || window.webkitAudioContext)()), {
  once: true,
});
function chime() {
  if (!audio) return;
  [660, 880].forEach((f, i) => {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime + i * 0.16;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.3);
  });
}
/* сервер сообщает об изменениях сразу; редкий опрос — на случай, если связь прервалась */
async function listen() {
  await sb.realtime.setAuth();
  const on = (topic, what, wait) =>
    sb
      .channel(topic, { config: { private: true } })
      .on('broadcast', { event: 'upd' }, () => {
        LIVE.heard = true;
        pullSoon(what, wait());
      })
      .subscribe(st => {
        if (topic[0] === 'u') LIVE.joined = st === 'SUBSCRIBED';
      });
  sb.getChannels().forEach(c => sb.removeChannel(c));
  on('all', 'catalog', () => 300 + Math.random() * 2500);
  on('u-' + LIVE.uid, 'live', () => 150);
  mine().forEach(k => on('k-' + k.id, 'live', () => 150));
}
let ticks = 0;
setInterval(() => {
  if (!LIVE.ready || document.hidden) return;
  ticks++;
  if (S.time !== nowHM()) {
    S.time = nowHM();
    render();
  }
  if (ticks % (LIVE.joined && LIVE.heard ? 6 : 2) === 0) pull('live');
  if (ticks % 20 === 0) pull('catalog');
}, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return flush();
  if (LIVE.ready) {
    pullSoon('live', 0);
    pullSoon('catalog', 100);
  }
});

/* ---------- расчёты, для которых клиенту не хватает чужих заказов: берём готовые числа ---------- */
const own = kid => (kitchen(kid) || {}).own;
const qtyLocal = qtyBy;
qtyBy = (kid, id, pred) => (own(kid) ? qtyLocal(kid, id, pred) : (LIVE.taken[kid] || {})[id] || 0);
const statsLocal = pointStats;
pointStats = pid => {
  const s = pid === S.me.pointId ? { total: LIVE.near.total, by: { ...LIVE.near.by } } : { total: 0, by: {} },
    loc = statsLocal(pid);
  mine().forEach(k => (s.by[k.id] = loc.by[k.id] || 0));
  return s;
};
dishFromPoint = (kid, pid) => (pid === S.me.pointId && LIVE.near.dishes[kid]) || {};
/* история кухни загружается, когда открывают выручку, клиентов или поиск */
past = kid => {
  if (!LIVE.past[kid]) {
    LIVE.past[kid] = [];
    api('history', { kid }).then(
      d => {
        LIVE.past[kid] = d.map(x => ({ ...x, day: dayOff(x.day) }));
        render();
      },
      e => {
        delete LIVE.past[kid];
        toast(e.text);
      }
    );
  }
  return LIVE.past[kid];
};
notify = () => {}; // уведомления создаёт сервер
const autoKitchen = () => {};

/* ---------- что запоминает сам телефон: корзины и открытый экран ---------- */
const VIEW = ['role', 'ctab', 'otab', 'cview', 'ktab', 'kst', 'kview', 'kid', 'mdoc'];
const lsKey = () => 'okat.app.' + LIVE.uid;
function localLoad() {
  try {
    const c = JSON.parse(localStorage.getItem(lsKey()) || 'null');
    if (c && c.date === LIVE.today) Object.assign(S, { carts: c.carts, coBy: c.coBy, lastCart: c.lastCart });
    const v = JSON.parse(sessionStorage.getItem('okat.app.view') || 'null');
    if (v) VIEW.forEach(x => x in v && (S[x] = v[x]));
  } catch (err) {}
  for (const id in S.carts) if (!kitchen(id)) delete S.carts[id];
}
let localT;
const localSave = () => {
  if (!LIVE.ready) return;
  try {
    sessionStorage.setItem('okat.app.view', JSON.stringify(Object.fromEntries(VIEW.map(x => [x, S[x]]))));
    localStorage.setItem(
      lsKey(),
      JSON.stringify({ date: LIVE.today, carts: S.carts, coBy: S.coBy, lastCart: S.lastCart })
    );
  } catch (err) {}
};
const storeSoon = () => {
  clearTimeout(localT);
  localT = setTimeout(localSave, 150);
  if (LIVE.ready) flushSoon();
};
document.addEventListener('change', () => LIVE.ready && flushSoon());
window.addEventListener('pagehide', localSave);
