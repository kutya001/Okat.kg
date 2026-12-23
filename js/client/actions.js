'use strict';
/* ---------- действия клиента ---------- */
A.tab = d => {
  S.ctab = d.tab;
  S.cview = null;
  S.q = '';
  S.qopen = false;
  S.map.sel = null;
  render();
};
A.type = d => {
  S.typeFilter = d.t;
  S.map.sel = null;
  render();
};
A.openK = d => {
  S.sheet = null;
  S.kday = 0;
  S.cview = { kind: 'kitchen', id: d.id };
  S.map.sel = null;
  render();
};
A.back = () => {
  S.cview = S.cview && S.cview.kind === 'checkout' ? { kind: 'kitchen', id: S.cview.id } : null;
  render({ back: true });
};
A.jump = d => {
  const el = document.getElementById(d.to);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
A.add = d => {
  const mi = menuItems(d.k).find(i => i.dishId === d.id),
    c = (S.carts[d.k] ??= {}),
    q = c[d.id] || 0;
  if (!mi || q >= mi.left) {
    toast('Больше порций нет');
    return;
  }
  c[d.id] = q + 1;
  S.lastCart = d.k;
  render();
  fxBump('.cartbtn .q');
};
A.sub = d => {
  const c = S.carts[d.k] || {};
  if (c[d.id] > 1) c[d.id]--;
  else delete c[d.id];
  if (S.cview && S.cview.kind === 'checkout' && !cartCnt(d.k)) S.cview = { kind: 'kitchen', id: d.k };
  render();
  fxBump('.cartbtn .q');
};
/* оформление у каждой корзины своё: чек и комментарий одного заведения не попадут в другое */
function useCo(id) {
  S.co = S.coBy[id] ??= { comment: '', pay: null, receipt: '', rsum: 0 };
}
A.checkout = d => {
  useCo(d.id);
  S.cview = { kind: 'checkout', id: d.id };
  S.sheet = null;
  render();
};
A.pay = d => {
  S.co.pay = d.p;
  render();
};
I.comment = (d, el) => {
  S.co.comment = el.value;
};
A.setPoint = d => {
  S.me.pointId = d.id;
  S.sheet = null;
  S.map.client = null;
  S.map.sel = null;
  render();
};
A.submit = () => {
  const kid = S.cview.id,
    k = kitchen(kid),
    items = Object.entries(S.carts[kid] || {}).filter(([, q]) => q > 0);
  if (!items.length) return;
  /* пока клиент оформлял, приём могли закрыть, а порции — разобрать */
  if (winState(k) !== 'open' || !MENU[kid].today.published) {
    toast(winState(k) === 'pause' ? 'Кухня приостановила приём' : 'Приём заявок закрыт');
    render();
    return;
  }
  const cart = S.carts[kid],
    stock = menuItems(kid);
  let cutOff = 0;
  for (const [id, q] of items) {
    const left = (stock.find(i => i.dishId === id) || { left: 0 }).left;
    if (q <= left) continue;
    cutOff++;
    if (left) cart[id] = left;
    else delete cart[id];
  }
  if (cutOff) {
    toast('Часть порций разобрали — проверьте корзину');
    if (!cartCnt(kid)) S.cview = { kind: 'kitchen', id: kid };
    render();
    return;
  }
  const pay = payOf(k);
  if (pay !== 'cash' && !S.co.receipt) {
    toast('Прикрепите чек');
    return;
  }
  const o = mkOrder({
    kid,
    pointId: S.me.pointId,
    clientId: 'me',
    clientName: S.me.name,
    phone: S.me.phone,
    items,
    status: 'request',
    t: S.time,
    pay,
    receipt: pay !== 'cash' ? { img: S.co.receipt, t: S.time, sum: S.co.rsum } : null,
    comment: S.co.comment.trim(),
    office: S.me.office,
    fee: feeFor(k, S.me.pointId),
  });
  o.isNew = true;
  delete S.carts[kid];
  delete S.coBy[kid];
  S.co = { comment: '', pay: null, receipt: '', rsum: 0 };
  noteKitchen(o, 'receipt', `Новая заявка № ${o.num}`);
  autoKitchen(o);
  S.lastOrder = o.id;
  S.kid = kid;
  S.map.kitchen = null;
  S.kst = 'request';
  S.kpoint = 'all';
  S.cview = null;
  S.ctab = 'orders';
  S.otab = 'list';
  toast('Заявка отправлена');
  render();
};
A.cancel = d => {
  const o = order(d.id);
  if (o.status !== 'request') return;
  withUndo(
    [o],
    () => {
      o.status = 'cancelled';
      o.isNew = false;
      o.log.push(['cancelled', S.time]);
      noteKitchen(o, 'x', `№ ${o.num}: клиент отменил заявку`);
    },
    'Заявка отменена'
  );
};
/* чек об оплате в корзине; чеки к уже отправленному заказу — в order-edit.js */
C.coReceipt = (d, el) =>
  readImage(
    el.files && el.files[0],
    1200,
    img => {
      S.co.receipt = img;
      S.co.rsum = cartSum(S.cview.id) + feeFor(kitchen(S.cview.id), S.me.pointId);
      render();
    },
    () => toast('Не получилось открыть файл')
  );
A.coReceiptView = () => {
  S.sheet = { type: 'rcpt', img: S.co.receipt };
  render();
};
A.copyNum = d => {
  const ok = () => toast('Номер скопирован');
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(d.v).then(ok, () => toast(d.v));
  else toast(d.v);
};
/* шторка блюда и прокрутка ленты блюд в карточке заведения */
A.cdish = d => {
  S.sheet = { type: 'cdish', k: d.k, id: d.id };
  render();
};
A.rcScroll = (d, el) => {
  const sc = el.closest('.rc-wrap').querySelector('.rc-scroll');
  sc.scrollBy({ left: +d.dir * sc.clientWidth * 0.8, behavior: FX.off() ? 'auto' : 'smooth' });
};
A.cartClear = d => {
  const old = S.carts[d.id];
  delete S.carts[d.id];
  S.cview = { kind: 'kitchen', id: d.id };
  render();
  toast('Корзина очищена', () => {
    S.carts[d.id] = old;
    render();
  });
};
A.fav = d => {
  if (S.fav[d.id]) delete S.fav[d.id];
  else S.fav[d.id] = 1;
  if (S.typeFilter === 'fav' && !Object.keys(S.fav).length) S.typeFilter = 'all';
  render();
  fxBump('.rbtn.fav');
};
A.kday = d => {
  S.kday = +d.d;
  render();
};
A.again = d => {
  S.sheet = null;
  S.kday = 0;
  const o = order(d.id),
    k = kitchen(o.kid),
    m = MENU[o.kid].today;
  if (!m.published || winState(k) !== 'open') {
    S.cview = { kind: 'kitchen', id: o.kid };
    toast('Сейчас заказы не принимают');
    render();
    return;
  }
  const c = (S.carts[o.kid] = {});
  o.items.forEach(i => {
    const mi = menuItems(o.kid).find(x => x.dishId === i.dishId);
    if (mi && mi.left > 0) c[i.dishId] = Math.min(i.qty, mi.left);
  });
  S.lastCart = o.kid;
  S.cview = { kind: 'kitchen', id: o.kid };
  if (cartCnt(o.kid) >= sumBy(o.items, i => i.qty) && cartSum(o.kid) >= minFor(k)) return A.checkout({ id: o.kid });
  toast(cartCnt(o.kid) ? 'Часть блюд сегодня не готовят' : 'Этих блюд сегодня нет');
  render();
};
