'use strict';
/* ================= МАКЕТ РЕГИСТРАЦИИ И ВХОДА =================
   Сервера нет: введённое никуда не отправляется, имя и телефон остаются в этом браузере, пароль не сохраняется. */
const AUTH = { on: false, up: true, kitchen: false, err: '' };
/* 0555 12-34-56, 555123456 и +996… — один и тот же номер */
function telDigits(v) {
  const d = v.replace(/\D/g, '');
  return d.length === 9 ? '996' + d : d.length === 10 && d[0] === '0' ? '996' + d.slice(1) : d;
}
const welcomeBase = welcome;
welcome = () => {
  if (!AUTH.on)
    return welcomeBase().replace(
      /<\/div>\s*$/,
      '<button class="btn ghost block" data-act="authOpen">Регистрация</button><p class="fine w-mock">Это макет: заведения и люди вымышлены</p></div>'
    );
  const up = AUTH.up;
  return `<div class="welcome auth" data-key="auth"><a class="w-logo" href="../">Okat</a>
    <h1>${up ? 'Регистрация' : 'Вход'}</h1>
    <form class="form" id="authForm" novalidate>
      ${
        up
          ? `<div class="mseg" role="group" aria-label="Кто вы" data-key="who"><button type="button" class="${AUTH.kitchen ? '' : 'on'}" data-act="authWho" data-k="" aria-pressed="${!AUTH.kitchen}">Заказываю</button><button type="button" class="${AUTH.kitchen ? 'on' : ''}" data-act="authWho" data-k="1" aria-pressed="${AUTH.kitchen}">Готовлю</button></div>
      <label class="fld" data-key="nm"><small>Имя</small><input name="nm" maxlength="40" autocomplete="off"></label>`
          : ''
      }
      <label class="fld" data-key="ph"><small>Телефон</small><input name="ph" type="tel" maxlength="20" placeholder="+996 555 12 34 56" autocomplete="off"></label>
      <label class="fld" data-key="pw"><small>Пароль</small><input name="pw" type="password" maxlength="72" autocomplete="off"></label>
      ${AUTH.err ? `<p class="fine bad" role="alert" data-key="err">${esc(AUTH.err)}</p>` : ''}
      <button class="btn pri block big" data-key="go">${up ? 'Создать аккаунт' : 'Войти'}</button>
    </form>
    <button class="btn ghost block" data-act="authMode">${up ? 'У меня есть аккаунт' : 'Создать аккаунт'}</button>
    <button class="btn ghost block" data-act="authSkip">Посмотреть без регистрации</button>
    <p class="fine">Это макет: данные никуда не отправляются. Настоящий пароль не вводите.</p>
  </div>`;
};
const authSet = x => {
  Object.assign(AUTH, { err: '' }, x);
  render();
};
A.authOpen = () => authSet({ on: true, up: true });
A.authMode = () => authSet({ up: !AUTH.up });
A.authWho = d => authSet({ kitchen: !!d.k });
A.authSkip = () => authSet({ on: false });
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id !== 'authForm') return;
  const f = e.target.elements,
    d = telDigits(f.ph.value),
    name = AUTH.up ? f.nm.value.trim() : S.me.name,
    err = !name
      ? 'Напишите имя'
      : !/^996\d{9}$/.test(d)
        ? 'Проверьте номер телефона'
        : !f.pw.value
          ? 'Введите любой пароль'
          : '';
  if (err) return authSet({ err });
  Object.assign(S.me, { name, phone: `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` });
  const { up, kitchen } = AUTH;
  AUTH.on = false;
  S.started = true;
  S.role = up && kitchen ? 'kitchen' : 'client';
  S.sheet = up ? { type: kitchen ? 'knew' : 'points' } : null;
  render();
});
/* с лендинга приходят сразу на регистрацию: #new — заказать, #kitchen — добавить кухню */
function authFromHash() {
  const h = location.hash;
  if (h !== '#new' && h !== '#kitchen') return;
  history.replaceState(null, '', location.pathname);
  S.started = false;
  S.sheet = null;
  authSet({ on: true, up: true, kitchen: h === '#kitchen' });
}
A.logout = () => {
  S.sheet = null;
  S.started = false;
  AUTH.on = false;
  render();
};
