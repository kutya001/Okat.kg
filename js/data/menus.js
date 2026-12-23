'use strict';
/* Меню на день — отдельный документ на каждую дату (ключ — смещение в днях от сегодня: 0, 1, -1…).
   У документа свои блюда, цены, число порций, время приёма заявок и доставки. */
const MENU = {};
const mkMenu = (k, day, src) => ({
  day,
  published: false,
  note: '',
  from: k.def.from,
  to: k.def.to,
  dFrom: k.def.dFrom,
  dTo: k.def.dTo,
  min: k.def.min,
  items: [],
  ...src,
});
/* книга меню заведения: today — сегодняшнее */
function menuBook(kid) {
  const o = (MENU[kid] = {});
  Object.defineProperty(o, 'today', {
    get() {
      return this[0];
    },
  });
  return o;
}
KITCHENS.forEach(k => {
  k.def = {
    from: k.from,
    to: k.to,
    dFrom: k.dFrom,
    dTo: k.dTo,
    min: k.min,
  }; /* значения по умолчанию для новых меню; k.from, k.to, k.min… — значения сегодняшнего меню */
  const all = DISHES.filter(d => d.kid === k.id),
    skip = k.id === 'k1' ? ['k1d3', 'k1d7'] : [],
    it = d => ({ dishId: d.id, price: d.price, limit: LIM[d.cat] });
  const o = menuBook(k.id);
  o[0] = mkMenu(k, 0, { published: k.id !== 'k6', note: k.note, items: all.filter(d => !skip.includes(d.id)).map(it) });
  /* две кухни уже выложили меню на завтра — клиент видит его заранее */
  if (['k2', 'k4'].includes(k.id))
    o[1] = mkMenu(k, 1, { published: true, items: all.filter((x, i) => i % 4 !== 1).map(it) });
  for (const d of [-1, -2, -3]) {
    if (dayDate(d).getDay() === 0) continue;
    o[d] = mkMenu(k, d, { published: true, items: all.filter((x, i) => (i - d) % 4 !== 0).map(it) });
  }
});
/* минимальная сумма заказа на сегодня: берётся из сегодняшнего меню */
const minFor = k => (MENU[k.id].today && MENU[k.id].today.min != null ? MENU[k.id].today.min : k.min);
