'use strict';
/* ================= ВХОД, РЕГИСТРАЦИЯ, ВЫБОР ТОЧКИ ================= */
const AUTH = { mode: 'in', busy: false, err: '', kitchen: /[#&]kitchen/.test(location.hash) };
if (/[#&](new|kitchen|owner=)/.test(location.hash)) AUTH.mode = 'up';
const ownerCode = () => {
  const m = location.hash.match(/owner=([\w-]+)/);
  try {
    if (m) sessionStorage.setItem('okat.owner', m[1]);
    return sessionStorage.getItem('okat.owner');
  } catch (err) {
    return m && m[1];
  }
};
/* 0555 12-34-56, 555123456 и +996… — один и тот же номер */
function telDigits(v) {
  const d = v.replace(/\D/g, '');
  return d.length === 9 ? '996' + d : d.length === 10 && d[0] === '0' ? '996' + d.slice(1) : d;
}
welcome = () => {
  if (LIVE.screen === 'load')
    return `<div class="welcome wait" data-key="load"><div class="w-logo">Okat</div><i class="spin" role="status" aria-label="Загрузка"></i></div>`;
  if (LIVE.screen === 'fail')
    return `<div class="welcome wait" data-key="fail"><div class="w-logo">Okat</div><p><b>Нет связи с сервером</b></p><button class="btn pri" data-act="retry">Повторить</button></div>`;
  const up = AUTH.mode === 'up';
  return `<div class="welcome auth" data-key="auth"><a class="w-logo" href="../">Okat</a>
    <h1>${up ? 'Регистрация' : 'Вход'}</h1>
    <form class="form" id="authForm" data-act="authStop" novalidate>
      ${
        up
          ? `<div class="mseg" role="group" aria-label="Кто вы"><button type="button" class="${AUTH.kitchen ? '' : 'on'}" data-act="authWho" data-k="" aria-pressed="${!AUTH.kitchen}">Заказываю</button><button type="button" class="${AUTH.kitchen ? 'on' : ''}" data-act="authWho" data-k="1" aria-pressed="${AUTH.kitchen}">Готовлю</button></div>
      <label class="fld" data-key="nm"><small>Имя</small><input name="nm" maxlength="40" autocomplete="name"></label>`
          : ''
      }
      <label class="fld" data-key="ph"><small>Телефон</small><input name="ph" type="tel" maxlength="20" placeholder="+996 555 12 34 56" autocomplete="username"></label>
      <label class="fld" data-key="pw"><small>Пароль${up ? ', от 8 символов' : ''}</small><input name="pw" type="password" maxlength="72" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
      ${AUTH.err ? `<p class="fine bad" role="alert">${esc(AUTH.err)}</p>` : ''}
      <button class="btn pri block big" ${AUTH.busy ? 'disabled' : ''}>${AUTH.busy ? 'Секунду…' : up ? 'Создать аккаунт' : 'Войти'}</button>
    </form>
    <button class="btn ghost block" data-act="authMode">${up ? 'У меня есть аккаунт' : 'Создать аккаунт'}</button>
    ${up ? '<p class="fine">Имя, телефон и офис увидит только кухня, которой вы отправите заказ. Коллеги видят лишь число заказов с точки.</p>' : '<p class="fine">Забыли пароль — его сбросит администратор Okat.</p>'}
  </div>`;
};
A.authStop = () => {};
A.authMode = () => {
  AUTH.mode = AUTH.mode === 'up' ? 'in' : 'up';
  AUTH.err = '';
  render();
};
A.authWho = d => {
  AUTH.kitchen = !!d.k;
  render();
};
A.retry = () => boot();
document.addEventListener('submit', async e => {
  if (e.target.id !== 'authForm') return e.preventDefault();
  e.preventDefault();
  if (AUTH.busy) return;
  const f = e.target.elements,
    up = AUTH.mode === 'up',
    phone = telDigits(f.ph.value),
    password = f.pw.value,
    name = up ? f.nm.value.trim() : '';
  AUTH.err =
    up && !name
      ? 'Напишите имя'
      : !/^996\d{9}$/.test(phone)
        ? 'Проверьте номер телефона'
        : up && password.length < 8
          ? 'Пароль — от 8 символов'
          : !password
            ? 'Введите пароль'
            : '';
  if (AUTH.err) return render();
  AUTH.busy = true;
  render();
  try {
    if (up) {
      const r = await fetch(CFG.url + '/functions/v1/account', {
        method: 'POST',
        headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, name }),
      });
      const d = await r.json();
      if (!r.ok) throw { text: d.error };
    }
    const { error } = await sb.auth.signInWithPassword({ email: phone + '@phone.okat.invalid', password });
    if (error)
      throw {
        text:
          error.status === 400
            ? 'Неверный номер или пароль'
            : error.status === 429
              ? 'Слишком много попыток. Подождите пару минут'
              : NET,
      };
    AUTH.busy = false;
    if (up) AUTH.fresh = true;
    await boot();
  } catch (err) {
    AUTH.busy = false;
    AUTH.err = err.text || NET;
    render();
  }
});
function signedOut() {
  LIVE.ready = false;
  LIVE.uid = null;
  S.started = false;
  S.sheet = null;
  LIVE.screen = 'auth';
  sb.auth.signOut({ scope: 'local' }).catch(() => {});
  render();
}
A.logout = async () => {
  await flush();
  localSave();
  try {
    sessionStorage.removeItem('okat.app.view');
  } catch (err) {}
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  history.replaceState(null, '', location.pathname);
  location.reload();
};
SHEETS.pass = () =>
  `<h2>Новый пароль</h2><div class="form"><label class="fld"><small>От 8 символов</small><input id="newPw" type="password" maxlength="72" autocomplete="new-password"></label><button class="btn pri block" data-act="passSave">Сохранить</button></div>`;
A.passSave = async () => {
  const v = $('#newPw').value;
  if (v.length < 8) return toast('Пароль — от 8 символов');
  const { error } = await sb.auth.updateUser({ password: v });
  if (error)
    return toast(error.code === 'same_password' ? 'Это ваш текущий пароль' : 'Не получилось. Попробуйте ещё раз');
  S.sheet = null;
  render();
  toast('Пароль изменён');
};

/* ---------- точка доставки ---------- */
/* пока точка не выбрана, вместо ленты — её выбор */
const pointRows = (q = '') => {
  const list = POINTS.filter(p => (p.name + ' ' + p.addr).toLowerCase().includes(q.trim().toLowerCase()));
  return list.length
    ? `<div class="list">${list.map(p => `<div class="li-w" data-key="pt-${p.id}"><button class="li ${p.id === S.me.pointId ? 'sel' : ''}" data-act="setPoint" data-id="${p.id}">${ic('pin')}<span><b>${esc(p.name)}</b><small>${esc(p.addr)}</small></span>${p.id === S.me.pointId ? ic('check') : ''}</button>${p.custom ? `<button class="rbtn" data-act="addrDel" data-id="${p.id}" aria-label="Удалить адрес ${esc(p.name)}">${ic('x', 18)}</button>` : ''}</div>`).join('')}</div>`
    : `<p class="empty">${POINTS.length ? 'Такого адреса пока нет' : 'Адресов пока нет — ваш будет первым'}</p>`;
};
const pointPick = () =>
  `${POINTS.length > 6 ? `<input class="cmt" type="search" data-inp="ptq" value="${esc(S.ptq || '')}" placeholder="Название или адрес" aria-label="Поиск адреса">` : ''}${pointRows(S.ptq)}<button class="btn ${POINTS.length ? 'sec' : 'pri'} block" data-act="sheet" data-sheet="addr">${ic('plus', 18)}Добавить адрес</button>`;
I.ptq = (d, el) => {
  S.ptq = el.value;
  render();
};
SHEETS.points = () => `<h2>Точка доставки</h2>${pointPick()}`;
const clientView = clientApp;
clientApp = () =>
  point(S.me.pointId)
    ? clientView()
    : `<div class="c-app">${topBar({ main: tbMain('Точка доставки') })}<div class="c-shell narrow" data-key="nopoint"><h1 class="page-h">Куда привозить обед</h1><p class="muted" style="margin-bottom:12px">Выберите то же здание, что и коллеги: так кухне выгоднее везти, а доставка чаще бесплатная.</p>${pointPick()}</div></div>`;
A.setPoint = d => {
  S.me.pointId = d.id;
  S.sheet = null;
  S.map.client = null;
  S.map.sel = null;
  S.ptq = '';
  LIVE.near = { total: 0, by: {}, dishes: {} };
  render();
  op('profile', { pointId: d.id }, 'me');
};
SHEETS.addr = () => `<h2>Новый адрес</h2>
  <form class="form" id="addrForm" onsubmit="return false">
  <label class="fld"><small>Название</small><input name="nm" maxlength="40" placeholder="БЦ, завод, школа" autocomplete="off"></label>
  <label class="fld"><small>Адрес</small><input name="ad" maxlength="80" placeholder="ул. Киевская, 96" autocomplete="off"></label>
  ${pickBox()}
  <p class="fine">Адрес появится в общем списке, чтобы его могли выбрать коллеги. Домашний адрес лучше не добавлять.</p>
  <button type="button" class="btn pri block" data-act="addrSave">Сохранить</button></form>`;
A.addrSave = async () => {
  const f = $('#addrForm').elements,
    name = f.nm.value.trim(),
    addr = f.ad.value.trim();
  if (!name || !addr) {
    toast('Заполните название и адрес');
    return (name ? f.ad : f.nm).focus();
  }
  if (!PICK.moved) return toast('Поставьте метку на карте');
  const [lat, lng] = PICK.ll,
    r = await op('point_add', { name, addr, lat, lng });
  if (!r.ok) return;
  POINTS.push({ id: r.data.id, name, addr, custom: true, ll: [lat, lng], ...xy([lat, lng]) });
  A.setPoint({ id: r.data.id });
  toast('Адрес добавлен');
};
A.addrDel = async d => {
  const r = await op('point_del', { id: d.id });
  if (!r.ok) return;
  refill(
    POINTS,
    POINTS.filter(p => p.id !== d.id)
  );
  if (S.me.pointId === d.id) {
    S.me.pointId = null;
    S.sheet = null;
  }
  render();
};

/* ---------- метка на карте: карта двигается под неподвижной меткой ---------- */
const PICK = { map: null, el: null, ll: null, moved: false, key: '' };
const pickBox = () =>
  `<div class="pick-w"><div class="pick" id="pick"></div><i class="pick-pin" aria-hidden="true">${ic('pin', 34)}</i><button type="button" class="rbtn pick-me" data-act="pickMe" aria-label="Где я">${ic('target')}</button></div><p class="fine" style="margin-top:-4px">Подвиньте карту так, чтобы метка стояла на здании.</p>`;
function pickMount() {
  const box = $('#pick');
  if (!box || !S.sheet) {
    PICK.key = '';
    return;
  }
  if (!PICK.map) {
    PICK.el = document.createElement('div');
    PICK.el.className = 'pick-m';
    box.appendChild(PICK.el);
    PICK.map = L.map(PICK.el, { zoomControl: false, attributionControl: false, minZoom: 11, maxZoom: 18 });
    L.control.attribution({ prefix: false, position: 'bottomleft' }).addTo(PICK.map);
    const pv = S.map.prov || TILES[0];
    L.tileLayer(pv.url, { subdomains: pv.sub || 'abc', attribution: pv.att, maxZoom: 19, maxNativeZoom: pv.max }).addTo(
      PICK.map
    );
    PICK.map.on('move', () => {
      const c = PICK.map.getCenter();
      PICK.ll = [c.lat, c.lng];
    });
    PICK.map.on('dragend zoomend', () => PICK.key && !PICK.quiet && (PICK.moved = true));
  } else if (PICK.el.parentNode !== box) box.appendChild(PICK.el);
  if (PICK.key !== S.sheet.type) {
    PICK.key = S.sheet.type;
    PICK.moved = !!S.sheet.ll;
    PICK.quiet = true;
    PICK.map.invalidateSize({ pan: false });
    PICK.map.setView(S.sheet.ll || [42.8746, 74.6035], S.sheet.ll ? 17 : 14, { animate: false });
    PICK.quiet = false;
  }
  PICK.map.invalidateSize({ pan: false });
}
A.pickMe = () => {
  if (!navigator.geolocation) return toast('Телефон не сообщает место');
  navigator.geolocation.getCurrentPosition(
    p => {
      PICK.moved = true;
      PICK.map.setView([p.coords.latitude, p.coords.longitude], 17);
    },
    () => toast('Не получилось определить место'),
    { enableHighAccuracy: true, timeout: 8000 }
  );
};
const mapMountBase = mapMount;
mapMount = () => {
  mapMountBase();
  pickMount();
};
