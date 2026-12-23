'use strict';
/* ---------- шторка: точка доставки и свой адрес ---------- */
SHEETS.points = () => `<h2>Точка доставки</h2>
  <div class="list">${POINTS.map(p => `<div class="li-w"><button class="li ${p.id === S.me.pointId ? 'sel' : ''}" data-act="setPoint" data-id="${p.id}">${ic('pin')}<span><b>${esc(p.name)}</b><small>${esc(p.addr)}</small></span>${p.id === S.me.pointId ? ic('check') : ''}</button>${p.custom ? `<button class="rbtn" data-act="addrDel" data-id="${p.id}" aria-label="Удалить адрес ${esc(p.name)}">${ic('x', 18)}</button>` : ''}</div>`).join('')}</div>
  <button class="btn sec block" data-act="sheet" data-sheet="addr">${ic('plus', 18)}Другой адрес</button>`;
SHEETS.addr = () => `<h2>Новый адрес</h2>
  <form class="form" id="addrForm" onsubmit="return false">
  <label class="fld"><small>Название</small><input name="nm" maxlength="40" placeholder="Офис, склад, школа" autocomplete="off"></label>
  <label class="fld"><small>Адрес</small><input name="ad" maxlength="80" placeholder="ул. Абдрахманова, 170" autocomplete="street-address"></label>
  <label class="fld"><small>Рядом с</small><select name="near">${POINTS.filter(p => !p.custom)
    .map(p => `<option value="${p.id}">${esc(p.name)}</option>`)
    .join('')}</select></label>
  <button type="button" class="btn pri block" data-act="addrSave">Сохранить</button></form>`;
A.addrSave = () => {
  const f = $('#addrForm').elements,
    nm = f.nm.value.trim(),
    ad = f.ad.value.trim();
  if (!nm || !ad) {
    toast('Заполните название и адрес');
    (nm ? f.ad : f.nm).focus();
    return;
  }
  /* точное место без сервера адресов не узнать — ставим метку рядом с выбранным зданием */
  const b = point(f.near.value),
    n = POINTS.filter(p => p.custom).length + 1,
    id = 'c' + Date.now().toString(36);
  POINTS.push({
    id,
    name: nm,
    addr: ad,
    custom: 1,
    x: b.x + 34 * n,
    y: b.y + 26,
    ll: [b.ll[0] - 0.0007, b.ll[1] + 0.0011 * n],
  });
  toast('Адрес добавлен');
  A.setPoint({ id });
};
A.addrDel = d => {
  if (ORDERS.some(o => o.pointId === d.id && o.day === 0 && isActive(o) && o.status !== 'delivered')) {
    toast('Сюда уже едет заказ');
    return;
  }
  const i = POINTS.findIndex(p => p.id === d.id);
  POINTS.splice(i, 1);
  if (S.me.pointId === d.id) S.me.pointId = POINTS[0].id;
  render();
};
