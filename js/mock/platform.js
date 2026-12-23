'use strict';
/* ================= МАКЕТ УПРАВЛЕНИЯ ПЛАТФОРМОЙ =================
   Новое заведение сначала на проверке; администратор Okat подтверждает его, и тогда его видят клиенты. */
const pendingCnt = () => KITCHENS.filter(k => k.status === 'pending').length;
A.admin = () => {
  S.sheet = { type: 'admin' };
  render();
};
SHEETS.admin = () => {
  const ST = { pending: ['warn', 'Ждёт проверки'], active: ['ok', 'Работает'], blocked: ['bad', 'Скрыто'] },
    st = k => k.status || 'active',
    list = [...KITCHENS].sort((a, b) => (st(b) === 'pending') - (st(a) === 'pending')),
    n = ORDERS.filter(o => o.day === 0 && isActive(o)).length;
  return `<h2>Управление Okat</h2><p class="muted">${KITCHENS.length} ${pl(KITCHENS.length, ['заведение', 'заведения', 'заведений'])}, сегодня ${n} ${pl(n, P_ORD)}</p>
  <div class="rows">${list
    .map(k => {
      const s = st(k),
        c = ORDERS.filter(o => o.kid === k.id && o.day === 0 && isActive(o)).length;
      return `<div class="row adm" data-key="adm-${k.id}"><span><b>${esc(k.name)}</b><small>${TYPES[k.type].short}, ${esc(k.addr)}</small><small>${esc(k.phone)}</small><small>${c} ${pl(c, P_ORD)} сегодня</small></span><span class="adm-a"><i class="tagc ${ST[s][0]}">${ST[s][1]}</i>${s !== 'active' ? `<button class="btn sm ok" data-act="admSet" data-id="${k.id}" data-s="active">${s === 'pending' ? 'Подтвердить' : 'Вернуть'}</button>` : ''}${s !== 'blocked' ? `<button class="btn sm ghost warn" data-act="admSet" data-id="${k.id}" data-s="blocked">Скрыть</button>` : ''}</span></div>`;
    })
    .join('')}</div>`;
};
A.admSet = d => {
  const k = kitchen(d.id);
  k.status = d.s;
  notify(
    k.id,
    d.s === 'active' ? 'check' : 'x',
    d.s === 'active' ? 'Заведение подтверждено' : 'Заведение скрыто',
    d.s === 'active' ? 'Теперь его видят клиенты' : ''
  );
  toast(d.s === 'active' ? 'Клиенты видят заведение' : 'Заведение скрыто от клиентов');
  render();
};
/* первые шаги нового заведения и отметка о проверке */
const kDashBase = kDash;
kDash = (k, st) => {
  const ds = DISHES.filter(d => d.kid === k.id && !d.gone).length,
    m = MENU[k.id].today,
    note =
      k.status === 'pending'
        ? `<div class="k-note"><p>Заведение на проверке. Заполняйте блюда и меню: клиенты увидят вас после подтверждения.</p><button class="btn sm" data-act="admin">Подтвердить от лица Okat</button></div>`
        : k.status === 'blocked'
          ? `<div class="k-note bad"><p>Заведение скрыто от клиентов.</p></div>`
          : '';
  if (ds) return note + kDashBase(k, st);
  const step = (t, sub, act) =>
    `<button class="li" ${act}><span><b>${t}</b><small>${sub}</small></span>${ic('right', 18)}</button>`;
  return `${note}<section class="card first"><div class="card-h"><h2>Осталось для первых заявок</h2></div><div class="list">
    ${step('Оплата и доставка', 'Способы оплаты, получатель перевода, цена доставки', 'data-act="ktab" data-tab="profile"')}
    ${step('Блюда', 'Название, цена, себестоимость, фото', 'data-act="ktab" data-tab="dishes"')}
    ${step('Меню на сегодня', 'Выберите блюда, число порций и опубликуйте', `data-act="mOpen" data-d="${m.day}"`)}
  </div></section>`;
};
/* пункты в меню-гамбургере, в блоке «Демо-режим» */
const menuBase = SHEETS.menu;
SHEETS.menu = () => {
  const n = pendingCnt(),
    btn = `<button class="dr-i" data-act="admin">${ic('grid', 21)}<span>Управление Okat</span>${n ? `<i class="bdg">${n}</i>` : ''}</button>`,
    out = `<button class="dr-i" data-act="logout">${ic('x', 21)}<span>Выйти</span></button>`;
  return menuBase()
    .replace(/(<button class="dr-i" data-act="reset">)/, btn + '$1')
    .replace(/<\/div>$/, out + '</div>');
};
