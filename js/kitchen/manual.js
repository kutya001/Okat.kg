'use strict';
/* ---------- заказ, который кухня вносит сама: позвонили или написали в WhatsApp ---------- */
A.manual = () => {
  S.sheet = { type: 'manual', items: {}, name: '', phone: '', note: '', pid: POINTS[0].id, pay: kitchen(S.kid).pay[0] };
  render();
};
I.mf = (d, el) => {
  S.sheet[d.f] = el.value;
};
C.mf = (d, el) => {
  S.sheet[d.f] = el.value;
  render();
};
A.mfPay = d => {
  S.sheet.pay = d.p;
  render();
};
A.mfQty = d => {
  const i = menuItems(S.kid).find(x => x.dishId === d.id),
    q = (S.sheet.items[d.id] || 0) + +d.n;
  S.sheet.items[d.id] = Math.max(0, Math.min(i.left, q));
  render();
};
SHEETS.manual = () => {
  const f = S.sheet,
    k = kitchen(S.kid),
    items = MENU[S.kid].today.published ? menuItems(S.kid).filter(i => i.left > 0 || f.items[i.dishId]) : [],
    sum = sumBy(items, i => i.price * (f.items[i.dishId] || 0));
  if (!items.length) return `<h2>Новый заказ</h2><p class="empty">Сначала опубликуйте меню на сегодня</p>`;
  return `<h2>Новый заказ</h2><div class="form">
  <div class="f2"><label class="fld"><small>Имя</small><input value="${esc(f.name)}" data-inp="mf" data-f="name" maxlength="40" autocomplete="off"></label><label class="fld"><small>Телефон</small><input type="tel" value="${esc(f.phone)}" data-inp="mf" data-f="phone" maxlength="20" placeholder="+996" autocomplete="off"></label></div>
  <label class="fld"><small>Точка</small><select data-chg="mf" data-f="pid">${POINTS.map(p => `<option value="${p.id}" ${p.id === f.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  <div class="rows">${items
    .map(i => {
      const q = f.items[i.dishId] || 0;
      return `<div class="row crow">${ph(i.dish)}<span><b>${esc(i.dish.name)}</b><small>${som(i.price)}</small></span><div class="stepper sm"><button data-act="mfQty" data-id="${i.dishId}" data-n="-1" ${q ? '' : 'disabled'} aria-label="Убрать порцию">${ic('minus', 16)}</button><span>${q}</span><button data-act="mfQty" data-id="${i.dishId}" data-n="1" ${q >= i.left ? 'disabled' : ''} aria-label="Добавить порцию">${ic('plus', 16)}</button></div></div>`;
    })
    .join('')}</div>
  <p class="cap">Оплата</p><div class="pays">${k.pay.map(x => `<button class="chip ${x === f.pay ? 'on' : ''}" data-act="mfPay" data-p="${x}">${PAY[x].s}</button>`).join('')}</div>
  <input class="cmt" value="${esc(f.note)}" data-inp="mf" data-f="note" maxlength="140" placeholder="Комментарий" aria-label="Комментарий">
  <button class="btn pri block big stick" data-act="manualSave" ${sum ? '' : 'disabled'}>${sum ? 'Добавить, ' + som(sum) : 'Выберите блюда'}</button>`;
};
A.manualSave = () => {
  const f = S.sheet,
    name = f.name.trim();
  if (!name) return toast('Напишите имя клиента');
  const tel = f.phone.replace(/\D/g, ''),
    known = tel.length >= 9 && PEOPLE.find(p => p.phone.replace(/\D/g, '') === tel),
    o = mkOrder({
      kid: S.kid,
      pointId: f.pid,
      clientId: known ? known.id : 'x' + (tel || Date.now().toString(36)),
      clientName: name,
      phone: f.phone.trim(),
      items: Object.entries(f.items).filter(x => x[1] > 0),
      status: 'confirmed',
      t: S.time,
      pay: f.pay,
      comment: f.note.trim(),
      fee: feeFor(kitchen(S.kid), f.pid),
      manual: true,
    });
  o.log.push(['confirmed', S.time]);
  S.sheet = null;
  S.kst = 'confirmed';
  toast(`№ ${o.num} добавлен`);
  render();
};
/* ---------- новое заведение: регистрация в прототипе ---------- */
A.knewOpen = () => {
  S.sheet = { type: 'knew' };
  render();
};
SHEETS.knew = () => `<h2>Новое заведение</h2><form class="form" id="knewForm" onsubmit="return false">
  <label class="fld"><small>Название</small><input name="nm" maxlength="40" autocomplete="off"></label>
  <label class="fld"><small>Тип</small><select name="tp">${Object.entries(TYPES)
    .map(([id, t]) => `<option value="${id}">${t.label}</option>`)
    .join('')}</select></label>
  <label class="fld"><small>Адрес</small><input name="ad" maxlength="80" autocomplete="off"></label>
  <label class="fld"><small>Телефон</small><input name="ph" type="tel" maxlength="20" placeholder="+996" autocomplete="off"></label>
  ${pickBox()}
  <button type="button" class="btn pri block" data-act="knewSave">Создать</button></form>`;
A.knewSave = () => {
  const f = $('#knewForm').elements,
    nm = f.nm.value.trim(),
    ad = f.ad.value.trim(),
    tel = f.ph.value.trim();
  if (!nm || !ad || tel.replace(/\D/g, '').length < 9) return toast('Заполните название, адрес и телефон');
  const n = KITCHENS.length,
    id = 'n' + Date.now().toString(36),
    def = { from: '07:00', to: '10:00', dFrom: '12:00', dTo: '13:00', min: 200 };
  KITCHENS.push({
    id,
    name: nm,
    type: f.tp.value,
    em: TYPES[f.tp.value].icon,
    color: ['#5B6BD6', '#2E9E8F', '#C0653A'][n % 3],
    addr: ad,
    ...pickPlace(),
    status: 'pending', // до подтверждения клиенты его не видят
    phone: tel,
    ...def,
    def,
    fee: 0,
    freeFrom: 0,
    pay: ['cash', 'mbank'],
    payTo: { num: tel, name: nm },
    rating: 'новое',
    r0: 0,
    rn: 0,
    note: '',
  });
  menuBook(id)[0] = mkMenu(kitchen(id), 0);
  S.kid = id;
  S.role = 'kitchen';
  S.mdoc = null;
  S.ktab = 'dash';
  S.kpoint = 'all';
  S.sheet = null;
  toast('Готово. Добавьте блюда, затем меню на сегодня');
  render();
};
