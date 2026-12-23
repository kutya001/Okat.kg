'use strict';
/* ================= СОХРАНЕНИЕ =================
   Прототип живёт без сервера: всё, что изменили клиент и кухня, хранится в браузере. Общие данные лежат
   в localStorage, поэтому две вкладки (клиент и кухня) видят изменения друг друга сразу. Какой экран открыт —
   у каждой вкладки свой, в sessionStorage. Демо-день начинается заново со следующей даты: остаются профиль,
   адреса и избранное. */
const STORE = { key: 'okat.data.v1', view: 'okat.view.v1', last: '', off: false, t: 0, warned: false, ready: false };
const dateKey = () => [NOW.getFullYear(), NOW.getMonth() + 1, NOW.getDate()].join('-');
const VIEW = ['started', 'role', 'ctab', 'otab', 'cview', 'ktab', 'kst', 'kview', 'kid', 'mdoc', 'kday'];
function storeData() {
  return {
    date: dateKey(),
    me: S.me,
    fav: S.fav,
    time: S.time,
    auto: S.auto,
    carts: S.carts,
    coBy: S.coBy,
    lastCart: S.lastCart,
    seq: ORD_SEQ,
    points: POINTS.filter(p => p.custom),
    kitchens: KITCHENS,
    dishes: DISHES,
    menu: MENU,
    orders: ORDERS,
    reviews: REVIEWS,
    notes: NOTES,
  };
}
const refill = (arr, src) => arr.splice(0, arr.length, ...src);
function storeApply(d) {
  Object.assign(S.me, d.me);
  S.fav = d.fav || {};
  POINTS.splice(0, POINTS.length, ...POINTS.filter(p => !p.custom), ...(d.points || []));
  if (d.date === dateKey()) {
    S.time = d.time;
    S.auto = !!d.auto;
    S.carts = d.carts || {};
    S.coBy = d.coBy || {};
    S.lastCart = d.lastCart;
    ORD_SEQ = d.seq;
    refill(KITCHENS, d.kitchens);
    refill(DISHES, d.dishes);
    refill(ORDERS, d.orders);
    refill(REVIEWS, d.reviews);
    refill(NOTES, d.notes);
    for (const k of KITCHENS) {
      const doc = MENU[k.id] || menuBook(k.id);
      Object.keys(doc).forEach(x => delete doc[x]);
      Object.assign(doc, d.menu[k.id]);
    }
    for (const id in PAST) delete PAST[id];
  }
  if (!point(S.me.pointId)) S.me.pointId = POINTS[0].id;
}
function storeLoad() {
  try {
    const raw = localStorage.getItem(STORE.key);
    if (raw) {
      storeApply(JSON.parse(raw));
      STORE.last = raw;
    }
    const v = JSON.parse(sessionStorage.getItem(STORE.view) || 'null');
    if (v) VIEW.forEach(x => x in v && (S[x] = v[x]));
  } catch (err) {
    console.warn('Сохранённые данные не прочитались, начинаем с демо-данных', err);
  }
  if (!kitchen(S.kid)) S.kid = 'k1';
  if (S.mdoc != null && !MENU[S.kid][S.mdoc]) S.mdoc = null;
  if (S.cview && !kitchen(S.cview.id)) S.cview = null;
  if (S.cview && S.cview.kind === 'checkout') {
    if (cartCnt(S.cview.id)) useCo(S.cview.id);
    else S.cview = { kind: 'kitchen', id: S.cview.id };
  }
  STORE.ready = true;
}
function storeSave() {
  clearTimeout(STORE.t);
  if (STORE.off || !STORE.ready) return;
  try {
    sessionStorage.setItem(STORE.view, JSON.stringify(Object.fromEntries(VIEW.map(x => [x, S[x]]))));
    const raw = JSON.stringify(storeData());
    if (raw === STORE.last) return;
    localStorage.setItem(STORE.key, raw);
    STORE.last = raw;
  } catch (err) {
    if (!STORE.warned) toast('Память браузера заполнена: новые изменения пропадут после перезагрузки');
    STORE.warned = true;
  }
}
const storeSoon = () => {
  clearTimeout(STORE.t);
  STORE.t = setTimeout(storeSave, 150);
};
window.addEventListener('pagehide', storeSave);
/* изменения из соседней вкладки: перерисовываем экран и показываем новое уведомление */
window.addEventListener('storage', e => {
  if (e.key !== STORE.key) return;
  if (!e.newValue) return location.reload();
  const had = new Set(NOTES.map(n => n.id));
  try {
    clearTimeout(STORE.t);
    storeApply(JSON.parse(e.newValue));
    STORE.last = e.newValue;
  } catch (err) {
    return;
  }
  if (S.cview && S.cview.kind === 'checkout') useCo(S.cview.id);
  const fresh = NOTES.filter(n => !had.has(n.id) && n.to === noteTo());
  if (S.sheet && S.sheet.id && String(S.sheet.id).startsWith('o') && !order(S.sheet.id)) S.sheet = null;
  if (S.started) render();
  if (S.started && fresh.length) toast(fresh[fresh.length - 1].title);
});
A.reset = () => {
  S.sheet = { type: 'reset' };
  render();
};
A.resetOk = () => {
  STORE.off = true;
  try {
    localStorage.removeItem(STORE.key);
    sessionStorage.removeItem(STORE.view);
  } catch (err) {}
  history.replaceState(null, '');
  location.reload();
};
SHEETS.reset = () =>
  `<h2>Начать заново?</h2><p class="muted">Заказы, меню и отзывы вернутся к демо-данным.</p><button class="btn block pri bad" data-act="resetOk">Начать заново</button><button class="btn block ghost" data-act="closeSheet">Отмена</button>`;
