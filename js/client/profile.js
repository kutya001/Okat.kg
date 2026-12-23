'use strict';
/* ---------- профиль ---------- */
function cProfile() {
  const p = point(S.me.pointId),
    favs = KITCHENS.filter(k => S.fav[k.id]);
  return `<h1 class="page-h">Профиль</h1>
  <button class="prof" data-act="sheet" data-sheet="me"><span class="ava">${esc(S.me.name[0])}</span><div><b>${esc(S.me.name)}</b><small>${esc(S.me.phone)}</small></div>${ic('edit', 18)}</button>
  <div class="list">
    <button class="li" data-act="sheet" data-sheet="points">${ic('pin')}<span><b>${esc(p.name)}</b><small>${esc(p.addr)}${S.me.office ? ', ' + esc(S.me.office) : ''}</small></span>${ic('right', 18)}</button>
    <button class="li" data-act="go" data-tab="orders" data-o="stats">${ic('chart')}<span><b>Статистика</b></span>${ic('right', 18)}</button>
    <label class="li">${ic('bell')}<span><b>Уведомления</b></span><span class="sw"><input type="checkbox" data-chg="notif" ${S.me.notif ? 'checked' : ''} aria-label="Уведомления о заказе"><i></i></span></label>
  </div>
  ${favs.length ? `<p class="cap">Избранное</p><div class="list">${favs.map(k => `<button class="li" data-act="openK" data-id="${k.id}"><span class="ava">${k.em}</span><span><b>${esc(k.name)}</b><small>${winTxt(k)}</small></span><i class="rate">${k.rating}</i></button>`).join('')}</div>` : ''}
  <div class="list">
    <button class="li" data-act="role" data-role="kitchen">${ic('store')}<span><b>Кабинет заведения</b></span>${ic('right', 18)}</button>
    <button class="li" data-act="reset">${ic('repeat')}<span><b>Начать демо заново</b></span></button>
  </div>`;
}
C.notif = (d, el) => {
  S.me.notif = el.checked;
  render();
};
SHEETS.me = () => `<h2>Ваши данные</h2><form class="form" id="meForm" onsubmit="return false">
  <label class="fld"><small>Имя</small><input name="nm" value="${esc(S.me.name)}" maxlength="40" autocomplete="name"></label>
  <label class="fld"><small>Телефон</small><input name="ph" type="tel" value="${esc(S.me.phone)}" maxlength="20" autocomplete="tel"></label>
  <label class="fld"><small>Этаж и офис</small><input name="of" value="${esc(S.me.office)}" maxlength="40" placeholder="4 этаж, офис 412"></label>
  <button type="button" class="btn pri block" data-act="meSave">Сохранить</button></form>`;
A.meSave = () => {
  const f = $('#meForm').elements,
    nm = f.nm.value.trim(),
    ph = f.ph.value.trim();
  if (!nm) return (toast('Напишите имя'), f.nm.focus());
  if (ph.replace(/\D/g, '').length < 9) return (toast('Проверьте номер телефона'), f.ph.focus());
  Object.assign(S.me, { name: nm, phone: ph, office: f.of.value.trim() });
  S.sheet = null;
  toast('Сохранено');
  render();
};
