'use strict';
// Лендинг, регистрация, метка на карте, проверка нового заведения. Ни одного запроса к чужим серверам, кроме карты.
const { URL, SHOTS, launch } = require('./lib/env.js');
const tile = require('./lib/tile.js')();
(async () => {
  const b = await launch();
  let bad = 0;
  const errs = [],
    out = new Set();
  const ok = (n, v) => {
    if (!v) bad++;
    console.log((v ? 'ok: ' : 'FAIL: ') + n);
  };
  const open = async (hash, vp) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    await c.route(/^https?:\/\/(?!localhost)/, r => {
      out.add(r.request().url().split('/')[2]);
      return /openstreetmap/.test(r.request().url())
        ? r.fulfill({
            status: 200,
            contentType: 'image/png',
            body: tile,
            headers: { 'access-control-allow-origin': '*' },
          })
        : r.abort();
    });
    const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL.replace(/app\/(index\.html)?$/, 'index.html'));
    await p.click(`.hero a[href="app/${hash}"].b`);
    await p.waitForURL(/app\//).catch(() => {});
    if (p.url().startsWith('file:')) await p.goto(URL + hash);
    await p.waitForSelector('#authForm');
    return {
      p,
      w: (n = 400) => p.waitForTimeout(n),
      shot: async n => {
        await p.waitForTimeout(450);
        await p.screenshot({ path: SHOTS + 'pf-' + n + '.png' });
        ok('нет прокрутки вбок ' + n, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      },
    };
  };
  const C = await open('#new', { width: 390, height: 844 });
  await C.p.click('#authForm .pri');
  ok('пустая форма не проходит', await C.p.locator('.fine.bad').count());
  await C.p.fill('[name=nm]', 'Мээрим');
  await C.p.fill('[name=ph]', '0555 100 200');
  await C.p.fill('[name=pw]', 'abc');
  await C.shot('signup');
  await C.p.click('#authForm .pri');
  await C.w();
  ok('после регистрации — выбор точки', await C.p.locator('.sheet [data-act=setPoint]').count());
  await C.p.click('[data-sheet=addr]');
  await C.w();
  await C.p.fill('[name=nm]', 'Мой офис');
  await C.p.fill('[name=ad]', 'Киевская, 1');
  const x = await C.p.locator('#pick').boundingBox();
  await C.p.mouse.move(x.x + 150, x.y + 100);
  await C.p.mouse.down();
  await C.p.mouse.move(x.x + 90, x.y + 70, { steps: 5 });
  await C.p.mouse.up();
  await C.w();
  await C.shot('addr');
  await C.p.click('[data-act=addrSave]');
  await C.w();
  await C.shot('home');
  ok(
    'точка там, где метка',
    await C.p.evaluate(() => Math.abs(point(S.me.pointId).ll[1] - 74.6035) > 0.001 && S.me.phone === '+996 555 100 200')
  );
  ok(
    'пароль не сохранён',
    !(
      await C.p.evaluate(() => {
        storeSave();
        return JSON.stringify(localStorage) + JSON.stringify(sessionStorage);
      })
    ).includes('abc"')
  );
  const K = await open('#kitchen', { width: 1280, height: 800 });
  await K.p.fill('[name=nm]', 'Бермет');
  await K.p.fill('[name=ph]', '+996700333444');
  await K.p.fill('[name=pw]', 'abc');
  await K.p.click('#authForm .pri');
  await K.w();
  await K.p.fill('#knewForm [name=nm]', 'Обеды Бермет');
  await K.p.fill('#knewForm [name=ad]', 'Панфилова, 10');
  await K.p.fill('#knewForm [name=ph]', '0700333444');
  await K.shot('knew');
  await K.p.click('[data-act=knewSave]');
  await K.w();
  await K.shot('pending');
  const vis = () =>
    K.p.evaluate(() => {
      S.role = 'client';
      S.ctab = 'home';
      S.cview = null;
      const h = clientApp().includes('Обеды Бермет');
      S.role = 'kitchen';
      return h;
    });
  ok('на проверке — клиентам не видно', !(await vis()));
  await K.p.click('.k-note [data-act=admin]');
  await K.w();
  await K.shot('admin');
  await K.p.click('[data-act=admSet][data-s=active]');
  await K.w();
  ok('после подтверждения видно', await vis());
  await K.p.click('[data-act=closeSheet]');
  await K.w();
  await K.p.click('[data-act=menu]');
  await K.w();
  await K.shot('drawer');
  await K.p.click('[data-act=logout]');
  await K.w();
  await K.shot('welcome');
  ok(
    'запросы только к карте',
    [...out].every(h => /openstreetmap/.test(h))
  );
  if (errs.length) console.log(errs);
  ok('нет ошибок', !errs.length);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
