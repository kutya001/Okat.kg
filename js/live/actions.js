'use strict';
/* ================= ДЕЙСТВИЯ, КОТОРЫЕ ВЫПОЛНЯЕТ СЕРВЕР ================= */
/* пока идёт отправка, повторное нажатие не создаёт вторую заявку */
const once = fn => {
  let busy = false;
  return async (...a) => {
    if (busy) return;
    busy = true;
    try {
      await fn(...a);
    } catch (e) {
      if (!e.text) console.error(e);
      toast(e.text || (e instanceof TypeError && /fetch/i.test(e.message) ? NET : 'Не получилось. Попробуйте ещё раз'));
    } finally {
      busy = false;
    }
  };
};
const emptyCo = () => ({ comment: '', pay: null, receipt: '', rsum: 0 });

/* ---------- клиент ---------- */
A.submit = once(async () => {
  const kid = S.cview.id,
    k = kitchen(kid),
    cart = S.carts[kid] || {},
    menu = menuItems(kid),
    items = Object.fromEntries(Object.entries(cart).filter(([id, q]) => q > 0 && menu.some(i => i.dishId === id))),
    pay = payOf(k),
    co = S.co;
  if (!Object.keys(items).length) return;
  if (pay !== 'cash' && !co.receipt) return toast('Прикрепите чек');
  toast('Отправляем…');
  const args = { kid, items, pay, comment: co.comment.trim(), expect: cartSum(kid) + feeFor(k, S.me.pointId) };
  if (pay !== 'cash') {
    /* если заявка не прошла и её отправляют снова, тот же чек второй раз не загружаем */
    if (!LIVE.sent || LIVE.sent.img !== co.receipt)
      LIVE.sent = { img: co.receipt, path: await upload('receipts', co.receipt) };
    args.receipt = LIVE.sent.path;
    args.rsum = co.rsum;
  }
  const r = await op('submit', args);
  if (!r.ok) {
    /* порции разобрали или цена изменилась: обновляем меню и подрезаем корзину до остатков */
    await Promise.all([pull('catalog'), pull('live')]);
    for (const [id, q] of Object.entries(cart)) {
      const left = (menuItems(kid).find(i => i.dishId === id) || { left: 0 }).left;
      if (q > left) left ? (cart[id] = left) : delete cart[id];
    }
    if (S.cview && !cartCnt(kid)) S.cview = { kind: 'kitchen', id: kid };
    return render();
  }
  delete S.carts[kid];
  delete S.coBy[kid];
  S.co = emptyCo();
  S.cview = null;
  S.ctab = 'orders';
  S.otab = 'list';
  toast('Заявка отправлена');
  await pull('live');
  render();
});
A.cancel = d => {
  S.sheet = { type: 'cancel', id: d.id };
  render();
};
SHEETS.cancel = () => {
  const o = order(S.sheet.id);
  return `<h2>Отменить заявку № ${o.num}?</h2>${sentSum(o) > 0 ? `<p class="muted">Кухня вернёт ${som(sentSum(o))}.</p>` : ''}<button class="btn block pri bad" data-act="cancelOk">Отменить заявку</button><button class="btn block ghost" data-act="closeSheet">Оставить</button>`;
};
A.cancelOk = () => {
  const o = order(S.sheet.id);
  o.status = 'cancelled';
  S.sheet = null;
  toast('Заявка отменена');
  render();
  op('cancel', { id: o.id });
};
A.oeSave = once(async () => {
  const o = order(S.sheet.id),
    req = o.status === 'request',
    r = await op(req ? 'edit' : 'change', { id: o.id, items: S.sheet.items, note: S.sheet.note.trim() });
  if (!r.ok) return;
  await pull('live');
  toast(req ? 'Заявка изменена' : 'Уточнение отправлено кухне');
  S.sheet = req && order(o.id) && dueSum(order(o.id)) > 0 ? { type: 'opay', id: o.id } : null;
  render();
});
C.oReceipt = (d, el) =>
  readImage(
    el.files && el.files[0],
    1200,
    once(async img => {
      toast('Отправляем чек…');
      const r = await op('receipt', { id: d.id, path: await upload('receipts', img) });
      if (!r.ok) return;
      S.sheet = null;
      toast('Чек отправлен кухне');
      render();
    }),
    () => toast('Не получилось открыть файл')
  );
A.rateSave = once(async () => {
  const s = S.sheet,
    text = [s.tags.join(', '), s.text.trim()].filter(Boolean).join('. ');
  const r = await op('review', { id: s.id, stars: s.stars, text });
  if (!r.ok) return;
  S.sheet = null;
  render();
  toast('Спасибо за отзыв');
  pull('catalog');
});
const favBase = A.fav;
A.fav = d => {
  favBase(d);
  op('profile', { fav: S.fav }, 'me');
};
C.notif = (d, el) => {
  S.me.notif = el.checked;
  render();
  op('profile', { notif: el.checked }, 'me');
};
SHEETS.me = () => `<h2>Ваши данные</h2><form class="form" id="meForm" onsubmit="return false">
  <label class="fld"><small>Имя</small><input name="nm" value="${esc(S.me.name)}" maxlength="40" autocomplete="name"></label>
  <label class="fld"><small>Телефон — это ваш логин</small><input value="${esc(S.me.phone)}" disabled></label>
  <label class="fld"><small>Этаж и офис</small><input name="of" value="${esc(S.me.office)}" maxlength="40" placeholder="4 этаж, офис 412"></label>
  <button type="button" class="btn pri block" data-act="meSave">Сохранить</button></form>`;
A.meSave = () => {
  const f = $('#meForm').elements,
    name = f.nm.value.trim(),
    office = f.of.value.trim();
  if (!name) return (toast('Напишите имя'), f.nm.focus());
  Object.assign(S.me, { name, office });
  S.sheet = null;
  toast('Сохранено');
  render();
  op('profile', { name, office }, 'me');
};
const notesBase = A.notes;
A.notes = () => {
  const n = unread();
  notesBase();
  if (n) op('notes_read', S.role === 'client' ? {} : { kid: S.kid }, 'notes');
};

/* ---------- кухня: заказы ---------- */
const setStatusBase = setStatus;
setStatus = (o, status, reason) => {
  setStatusBase(o, status, reason);
  op('status', { id: o.id, status, reason });
};
withUndo = (list, fn, msg) => {
  const was = list.map(o => ({ id: o.id, status: o.status, reason: o.reason, refunded: o.refunded }));
  fn();
  render();
  toast(msg, () => {
    was.forEach(w => {
      const o = order(w.id);
      if (!o) return;
      if (o.status !== w.status) {
        o.status = w.status;
        op('status', { id: w.id, status: w.status, reason: w.reason, silent: true });
      }
      if (o.refunded > w.refunded) {
        op('refund', { id: w.id, undo: true, sum: o.refunded - w.refunded });
        o.refunded = w.refunded;
      }
    });
    render();
  });
};
A.refund = d => {
  const o = order(d.id),
    sum = overSum(o);
  if (!sum) return;
  withUndo(
    [o],
    () => {
      o.refunded += sum;
      op('refund', { id: o.id });
    },
    `№ ${o.num}: возврат ${som(sum)} отмечен`
  );
};
A.ordPaid = d => {
  const o = order(d.id);
  o.paid = !o.paid;
  toast(o.paid ? `№ ${o.num} оплачен` : `№ ${o.num}: оплата снята`);
  render();
  op('paid', { id: o.id, paid: o.paid });
};
const check = ok =>
  once(async () => {
    const o = order(S.sheet.id),
      r = await op('check', { id: o.id, ok });
    if (!r.ok) return;
    S.sheet = null;
    render();
    toast(
      ok
        ? `№ ${o.num}: оплата подтверждена${r.data.due ? `, ждём доплату ${som(r.data.due)}` : ''}`
        : `№ ${o.num}: клиент пришлёт новый чек`
    );
  });
A.rcptOk = check(true);
A.rcptBad = check(false);
const answer = ok =>
  once(async () => {
    const o = order(S.sheet.id),
      r = await op('answer', { id: o.id, ok });
    if (!r.ok) return;
    S.sheet = null;
    render();
    toast(ok ? `№ ${o.num}: заказ изменён` : `№ ${o.num}: заказ оставлен прежним`);
  });
A.chgOk = answer(true);
A.chgNo = answer(false);
const manualBase = A.manual;
A.manual = () => (POINTS.length ? manualBase() : toast('Сначала нужен хотя бы один адрес доставки'));
A.manualSave = once(async () => {
  const f = S.sheet;
  if (!f.name.trim()) return toast('Напишите имя клиента');
  const r = await op('manual', {
    kid: S.kid,
    name: f.name,
    phone: f.phone,
    pointId: f.pid,
    items: f.items,
    pay: f.pay,
    note: f.note,
  });
  if (!r.ok) return;
  S.sheet = null;
  S.kst = 'confirmed';
  render();
  toast(`№ ${r.data.num} добавлен`);
});
A.rvSave = once(async () => {
  const x = REVIEWS.find(y => y.id === S.sheet.id),
    text = $('#rvText').value.trim(),
    r = await op('reply', { id: x.id, text });
  if (!r.ok) return;
  x.reply = text;
  S.sheet = null;
  render();
  toast('Сохранено');
});

/* ---------- заведение: создать, указать место на карте ---------- */
SHEETS.knew = () => `<h2>Новое заведение</h2><form class="form" id="knewForm" onsubmit="return false">
  <label class="fld"><small>Название</small><input name="nm" maxlength="40" autocomplete="off"></label>
  <label class="fld"><small>Тип</small><select name="tp">${Object.entries(TYPES)
    .map(([id, t]) => `<option value="${id}">${t.label}</option>`)
    .join('')}</select></label>
  <label class="fld"><small>Телефон для клиентов</small><input name="ph" type="tel" maxlength="20" value="${esc(S.me.phone)}" autocomplete="off"></label>
  <label class="fld"><small>Адрес</small><input name="ad" maxlength="80" autocomplete="off"></label>
  ${pickBox()}
  <button type="button" class="btn pri block" data-act="knewSave">Создать</button></form>`;
A.knewSave = once(async () => {
  const f = $('#knewForm').elements,
    name = f.nm.value.trim(),
    addr = f.ad.value.trim(),
    phone = f.ph.value.trim();
  if (!name || !addr || phone.replace(/\D/g, '').length < 9) return toast('Заполните название, адрес и телефон');
  if (!PICK.moved) return toast('Поставьте метку на карте');
  const r = await op('kitchen_new', { name, addr, phone, type: f.tp.value, lat: PICK.ll[0], lng: PICK.ll[1] });
  if (!r.ok) return;
  S.sheet = null;
  await pull('catalog');
  Object.assign(S, { kid: r.data.id, role: 'kitchen', mdoc: null, ktab: 'dash', kpoint: 'all' });
  render();
  toast('Готово. Добавьте блюда, затем меню на сегодня');
  listen();
});
A.kloc = () => {
  S.sheet = { type: 'kloc', ll: kitchen(S.kid).ll };
  render();
};
SHEETS.kloc = () =>
  `<h2>Место на карте</h2><div class="form">${pickBox()}<button class="btn pri block" data-act="klocSave">Сохранить</button></div>`;
A.klocSave = () => {
  const k = kitchen(S.kid);
  Object.assign(k, { ll: PICK.ll.slice() }, xy(PICK.ll));
  S.sheet = null;
  S.map.kitchen = null;
  toast('Сохранено');
  render();
};
const kProfileBase = kProfile;
kProfile = k =>
  `${kProfileBase(k)}<div class="list" style="margin-top:14px"><button class="li" data-act="kloc">${ic('pin')}<span><b>Место на карте</b></span>${ic('right', 18)}</button></div>`;

/* первые шаги нового заведения и отметка о проверке */
const kDashBase = kDash;
kDash = (k, st) => {
  const ds = DISHES.filter(d => d.kid === k.id && !d.gone).length,
    m = MENU[k.id].today,
    note =
      k.status === 'pending'
        ? `<p class="k-note">Заведение на проверке. Блюда и меню уже можно заполнять, а клиенты увидят вас сразу после подтверждения.</p>`
        : k.status === 'blocked'
          ? `<p class="k-note bad">Заведение скрыто. Свяжитесь с администратором Okat.</p>`
          : '';
  if (ds && (m.published || st.os.length)) return note + kDashBase(k, st);
  const step = (ok, t, sub, act) =>
    `<button class="li ${ok ? 'done' : ''}" ${act}><span class="ava">${ok ? ic('check', 18) : ''}</span><span><b>${t}</b><small>${sub}</small></span>${ic('right', 18)}</button>`;
  return `${note}<section class="card first"><div class="card-h"><h2>Осталось для первых заявок</h2></div><div class="list">
    ${step(k.payTo.name, 'Оплата и доставка', 'Способы оплаты, получатель перевода, цена доставки', 'data-act="ktab" data-tab="profile"')}
    ${step(ds, 'Блюда', ds ? `${ds} ${pl(ds, P_DISH)}` : 'Название, цена, себестоимость, фото', 'data-act="ktab" data-tab="dishes"')}
    ${step(m.published, 'Меню на сегодня', 'Выберите блюда, число порций и опубликуйте', 'data-act="mOpen" data-d="0"')}
  </div></section>${ds ? kDashBase(k, st) : ''}`;
};

/* ---------- роли и меню ---------- */
const roleBase = A.role;
A.role = d => {
  if (d.role === 'kitchen' && !S.kid) return A.knewOpen();
  roleBase(d);
};
const homeBase = cHome;
cHome = () =>
  KITCHENS.length
    ? homeBase()
    : `<div class="blank"><div class="blank-em">🍲</div><b>Заведений пока нет</b><p class="muted">Готовите обеды? Станьте первой кухней.</p><button class="btn pri" data-act="role" data-role="kitchen">Добавить заведение</button></div>`;
const acctRows =
  () => `${LIVE.admin ? `<button class="li" data-act="admin">${ic('grid')}<span><b>Управление Okat</b></span>${LIVE.pending ? `<i class="bdg">${LIVE.pending}</i>` : ''}${ic('right', 18)}</button>` : ''}
    <button class="li" data-act="sheet" data-sheet="pass">${ic('edit')}<span><b>Сменить пароль</b></span>${ic('right', 18)}</button>
    <button class="li" data-act="logout">${ic('x')}<span><b>Выйти</b></span></button>`;
const profBase = cProfile;
cProfile = () => {
  /* последний список прототипа (кабинет и сброс демо) заменяем настройками аккаунта */
  const h = profBase(),
    i = h.lastIndexOf('<div class="list">');
  return `${h.slice(0, i)}<div class="list">
    <button class="li" data-act="role" data-role="kitchen">${ic('store')}<span><b>${S.kid ? 'Кабинет заведения' : 'Добавить заведение'}</b></span>${ic('right', 18)}</button>
    ${acctRows()}</div>`;
};
const menuBase = SHEETS.menu;
SHEETS.menu = () => {
  const h = menuBase(),
    client = S.role === 'client',
    ks = mine();
  return `${h.slice(0, h.indexOf('<p class="cap">Демо-режим</p>'))}<div class="dr-set">
    ${!client && ks.length > 1 ? `<label class="dr-i">${ic('store', 21)}<span>Заведение</span><select data-chg="kid" aria-label="Заведение">${ks.map(x => `<option value="${x.id}" ${x.id === S.kid ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <button class="dr-i" data-act="role" data-role="${client ? 'kitchen' : 'client'}">${ic(client ? 'store' : 'bag', 21)}<span>${client ? (S.kid ? 'Кабинет заведения' : 'Добавить заведение') : 'Заказать обед'}</span></button>
    ${client ? '' : `<button class="dr-i" data-act="knewOpen">${ic('plus', 21)}<span>Новое заведение</span></button>`}
    ${LIVE.admin ? `<button class="dr-i" data-act="admin">${ic('grid', 21)}<span>Управление Okat</span>${LIVE.pending ? `<i class="bdg">${LIVE.pending}</i>` : ''}</button>` : ''}
    <button class="dr-i" data-act="logout">${ic('x', 21)}<span>Выйти</span></button></div>`;
};

/* ---------- управление платформой ---------- */
A.admin = once(async () => {
  LIVE.adm = await api('admin');
  S.sheet = { type: 'admin' };
  render();
});
SHEETS.admin = () => {
  const d = LIVE.adm,
    ST = { pending: ['warn', 'Ждёт проверки'], active: ['ok', 'Работает'], blocked: ['bad', 'Скрыто'] };
  return `<h2>Управление Okat</h2><p class="muted">${d.people} ${pl(d.people, P_MAN)}, сегодня ${d.today} ${pl(d.today, P_ORD)}</p>
  ${d.kitchens.length ? `<div class="rows">${d.kitchens.map(k => `<div class="row adm" data-key="adm-${k.id}"><span><b>${esc(k.name)}</b><small>${TYPES[k.type].short}, ${esc(k.addr)}</small><small>${esc(k.owner)}, <a class="tel" href="tel:${esc(k.phone.replace(/\s/g, ''))}">${esc(k.phone)}</a></small><small>${k.orders} ${pl(k.orders, P_ORD)} за 30 дней</small></span><span class="adm-a"><i class="tagc ${ST[k.status][0]}">${ST[k.status][1]}</i>${k.status !== 'active' ? `<button class="btn sm ok" data-act="admSet" data-id="${k.id}" data-s="active">${k.status === 'pending' ? 'Подтвердить' : 'Вернуть'}</button>` : ''}${k.status !== 'blocked' ? `<button class="btn sm ghost warn" data-act="admSet" data-id="${k.id}" data-s="blocked">Скрыть</button>` : ''}</span></div>`).join('')}</div>` : '<p class="empty">Заведений пока нет</p>'}
  <p class="cap">Сбросить пароль</p><div class="form"><label class="fld"><input id="admTel" type="tel" maxlength="20" placeholder="Телефон человека" aria-label="Телефон человека"></label>
  ${LIVE.newPw ? `<p class="k-note">Новый пароль: <b>${esc(LIVE.newPw)}</b><br>Передайте его человеку лично.</p>` : ''}
  <button class="btn sec block" data-act="admPass">Выдать новый пароль</button></div>`;
};
A.admSet = once(async d => {
  const r = await op('kitchen_status', { id: d.id, status: d.s });
  if (!r.ok) return;
  LIVE.adm = await api('admin');
  render();
  toast(d.s === 'active' ? 'Клиенты видят заведение' : 'Заведение скрыто');
});
A.admPass = once(async () => {
  const phone = telDigits($('#admTel').value);
  if (!/^996\d{9}$/.test(phone)) return toast('Проверьте номер телефона');
  const { data } = await sb.auth.getSession(),
    r = await fetch(CFG.url + '/functions/v1/account', {
      method: 'POST',
      headers: {
        apikey: CFG.key,
        Authorization: 'Bearer ' + data.session.access_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'reset', phone }),
    }),
    d = await r.json();
  if (!r.ok) return toast(d.error);
  LIVE.newPw = d.password;
  render();
});
const closeBase = A.closeSheet;
A.closeSheet = () => {
  LIVE.newPw = '';
  closeBase();
};
