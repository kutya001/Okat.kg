// Рабочее приложение целиком: кухня и два клиента на разных «телефонах», общая база.
import { createRequire } from 'module';
import { serve, fake } from './lib/fake.mjs';
const { launch, SHOTS, receiptFile } = createRequire(import.meta.url)('./lib/env.js');
const tile = createRequire(import.meta.url)('./lib/tile.js')();
const web = await serve(),
  srv = await fake(),
  b = await launch();
await srv.db.query(`insert into okat.settings values ('owner_code', encode(sha256('SECRET'), 'hex'))`);
let bad = 0,
  n = 0;
const errs = [];
const ok = (name, v, info = '') => {
  n++;
  if (!v) {
    bad++;
    console.log('✗', name, info);
  }
};
const phone = async (name, vp = { width: 390, height: 844 }) => {
  const c = await b.newContext({
    viewport: vp,
    deviceScaleFactor: 2,
    hasTouch: vp.width < 800,
    isMobile: vp.width < 800,
  });
  await c.route(/tile\.openstreetmap/, r =>
    r.fulfill({ status: 200, contentType: 'image/png', body: tile, headers: { 'access-control-allow-origin': '*' } })
  );
  await c.route(/supabase\.co/, srv.handler);
  const p = await c.newPage();
  p.on('pageerror', e => errs.push(name + ': ' + e.message));
  p.on(
    'console',
    m => m.type() === 'error' && !/WebSocket|Failed to load/.test(m.text()) && errs.push(name + ': ' + m.text())
  );
  const t = {
    p,
    c: s => p.locator(s).first().click({ timeout: 6000 }),
    w: (ms = 350) => p.waitForTimeout(ms),
    has: s => p.locator(s).count(),
    txt: s =>
      p
        .locator(s)
        .first()
        .innerText({ timeout: 4000 })
        .catch(() => ''),
    toast: () => p.locator('#toast').innerText(),
    idle: async () => {
      await p.waitForTimeout(600);
      await p.waitForFunction(() => !LIVE.ops && !flushing && !dirty().length, null, { timeout: 8000 });
    },
    pull: async () => {
      await p.evaluate(async () => {
        await pull('catalog');
        await pull('live');
      });
      await p.waitForTimeout(250);
    },
    shot: async x => {
      await p.bringToFront();
      await p.waitForTimeout(450);
      await p.screenshot({ path: SHOTS + 'app-' + x + '.png' });
      const d = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok('без прокрутки вбок: ' + x, d <= 0, d);
    },
    join: async (nm, tel, hash = '#new') => {
      await p.goto(web.url + 'app/' + hash);
      await p.fill('[name=nm]', nm);
      await p.fill('[name=ph]', tel);
      await p.fill('[name=pw]', 'password1');
      await p.click('#authForm .btn.pri');
      await p.waitForFunction(() => LIVE.ready);
      await p.waitForTimeout(400);
    },
  };
  return t;
};
const pickMap = async t => {
  await t.w(400);
  const x = await t.p.locator('#pick').boundingBox();
  await t.p.mouse.move(x.x + 150, x.y + 100);
  await t.p.mouse.down();
  await t.p.mouse.move(x.x + 110, x.y + 80, { steps: 5 });
  await t.p.mouse.up();
  await t.w(300);
};

// кухня: владелец платформы регистрируется по своей ссылке
const K = await phone('кухня', { width: 1366, height: 860 });
await K.p.goto(web.url + 'app/');
await K.p.waitForSelector('#authForm');
await K.shot('login');
await K.p.goto(web.url + 'app/#owner=SECRET&kitchen');
await K.p.reload();
await K.p.fill('[name=nm]', 'Айгуль');
await K.p.fill('[name=ph]', '0555 100 200');
await K.p.fill('[name=pw]', '123');
await K.p.click('#authForm .btn.pri');
await K.w();
ok('короткий пароль', /от 8/.test(await K.txt('.fine.bad')));
await K.shot('signup');
await K.p.fill('[name=pw]', 'password1');
await K.p.click('#authForm .btn.pri');
await K.p.waitForFunction(() => LIVE.ready);
await K.w(500);
ok('владелец', await K.p.evaluate(() => LIVE.admin));
ok('ссылка убрана из адреса', !(await K.p.evaluate(() => location.hash)));
ok('сразу форма заведения', await K.has('#knewForm'));
await K.p.fill('[name=nm]', 'Кухня Айгуль');
await K.p.fill('[name=ad]', 'ул. Токтогула, 98');
await K.c('[data-act=knewSave]');
ok('без метки нельзя', /метку/.test(await K.toast()));
await pickMap(K);
await K.shot('knew');
await K.c('[data-act=knewSave]');
await K.w(1500);
if (!(await K.has('.first'))) {
  await K.shot('dbg');
  console.log(await K.toast(), errs, srv.log);
}
await K.p.waitForSelector('.first', { timeout: 3000 });
await K.shot('first');
ok('кабинет открыт', /Кухня Айгуль/.test(await K.txt('.tb-main')));
await K.c('.first [data-tab=dishes]');
for (const [nm, price, cost] of [
  ['Плов', '250', '120'],
  ['Манты', '200', '90'],
  ['Лагман', '220', '100'],
]) {
  await K.c('[data-act=dishNew]');
  await K.p.fill('[name=dname]', nm);
  await K.p.fill('[name=price]', price);
  await K.p.fill('[name=cost]', cost);
  if (nm === 'Плов') {
    await K.p.setInputFiles('[data-chg=dishImg]', receiptFile());
    await K.w();
  }
  await K.c('[data-act=dishSave]');
  await K.w();
}
await K.idle();
ok('блюда на сервере', (await srv.db.query('select count(*)::int n from okat.dishes')).rows[0].n === 3);
ok(
  'фото в хранилище',
  Object.keys(srv.files).some(x => x.startsWith('photos/')) &&
    (await K.p.evaluate(() => DISHES[0].img.startsWith(PHOTO)))
);
await K.p.evaluate(() => A.mOpen({ d: 0 }));
for (let i = 0; i < 3; i++) {
  await K.p.evaluate(i => A.mAdd({ id: DISHES[i].id }), i);
}
await K.p.fill('[data-f=from]', '00:00');
await K.p.fill('[data-f=to]', '23:59');
await K.p.locator('[data-f=to]').blur();
await K.c('[data-act=mpub]');
await K.idle();
await K.p.evaluate(() => {
  kitchen(S.kid).fee = 40;
  kitchen(S.kid).freeFrom = 2;
  kitchen(S.kid).pay = ['cash', 'mbank'];
  render();
});
await K.idle();
let row = (await srv.db.query('select * from okat.menus')).rows[0];
ok('меню на сервере', row.published && row.items.length === 3 && row.t_to === '23:59', JSON.stringify(row));
await K.p.reload();
await K.p.waitForFunction(() => LIVE.ready);
await K.w();
ok(
  'после перезагрузки всё на месте',
  await K.p.evaluate(() => S.role === 'kitchen' && MENU[S.kid][0].items.length === 3 && !dirty().length)
);
await K.shot('menu');

// первый клиент
const C = await phone('клиент');
await C.join('Азамат', '+996 700 111 222');
ok('сначала точка', /Куда привозить/.test(await C.txt('.page-h')));
await C.shot('nopoint');
await C.c('[data-sheet=addr]');
await C.p.fill('[name=nm]', 'БЦ Тест');
await C.p.fill('[name=ad]', 'Киевская, 96');
await pickMap(C);
await C.shot('addr');
await C.c('[data-act=addrSave]');
await C.p.waitForSelector('.rcard');
await C.idle();
await C.shot('home');
ok('себестоимости у клиента нет', await C.p.evaluate(() => DISHES.every(d => !('cost' in d))));
await C.c('.rcard .addbtn');
await C.w();
await C.c('.cartbtn');
await C.w();
ok('доставка в корзине', /40\s?сом/.test(await C.txt('.totals')), await C.txt('.totals'));
await C.c('[data-act=pay][data-p=mbank]');
await C.p.setInputFiles('.cartbar [data-chg=coReceipt]', receiptFile());
await C.w(500);
await C.shot('cart');
await C.p.evaluate(() => {
  A.submit();
  A.submit();
});
await C.p.waitForSelector('.ord');
await C.w(500);
ok('двойное нажатие — одна заявка', (await srv.db.query('select count(*)::int n from okat.orders')).rows[0].n === 1);
await C.shot('order');

// кухня видит заявку, проверяет чек
await K.p.evaluate(() => A.go({ tab: 'orders' }));
await K.pull();
ok('заявка у кухни', /Азамат/.test(await K.txt('.tkt')));
ok('уведомление', /Новая заявка/.test(await K.toast()));
await K.c('.tkt [data-act=rcpt]');
await K.w(700);
ok('чек открылся', await K.p.evaluate(() => document.querySelector('.rcpt img').src.includes('/sign/receipts/')));
await K.shot('receipt');
await K.c('[data-act=rcptOk]');
await K.idle();
await C.pull();
ok('клиент видит «принят»', /Заказ принят/.test(await C.txt('.ord h3')));
await K.p.evaluate(() => A.ordNext({ id: ORDERS[0].id }));
await K.idle();
await K.c('#toast [data-act=undo]');
await K.idle();
await C.pull();
ok('отмена действия кухни', await C.p.evaluate(() => ORDERS[0].status === 'confirmed'));

// второй клиент выбирает ту же точку
const D = await phone('коллега', { width: 360, height: 700 });
await D.join('Эркин', '0700333444');
await D.c('[data-act=setPoint]');
await D.p.waitForSelector('.rcard');
await D.idle();
await D.pull();
ok('видит число заказов с точки', /1 заказ/.test(await D.txt('.peers')), await D.txt('.peers'));
await D.shot('peer');
ok('не видит чужие данные', !(await D.p.evaluate(() => JSON.stringify([ORDERS, NOTES, LIVE.near]))).includes('Азамат'));
await D.c('.rcard .addbtn');
await D.w();
await D.c('.cartbtn');
await D.w();
ok('вторая заявка с точки — доставка бесплатно', /бесплатно/.test(await D.txt('.totals')));
await D.p.evaluate(() => A.pay({ p: 'cash' }));
await K.p.evaluate(() => {
  MENU[S.kid][0].items.forEach(i => (i.stop = true));
  render();
});
await K.idle();
await D.c('[data-act=submit]');
await D.w(1500);
ok(
  'порции закончились — заявка не ушла',
  /разобрали/.test(await D.toast()) && !(await D.p.evaluate(() => ORDERS.length)),
  await D.toast()
);
await K.p.evaluate(() => {
  MENU[S.kid][0].items.forEach(i => (i.stop = false));
  render();
});
await K.idle();
await D.pull();
await D.p.evaluate(() => {
  const i = MENU[KITCHENS[0].id][0].items[0];
  A.add({ k: KITCHENS[0].id, id: i.dishId });
  A.checkout({ id: KITCHENS[0].id });
  A.pay({ p: 'cash' });
});
await D.c('[data-act=submit]');
await D.p.waitForSelector('.ord');
await D.w(400);
await D.c('[data-act=oedit]');
await D.w();
await D.c('.sheet [data-act=oeAdd]');
await D.c('[data-act=oeSave]');
await D.w(900);
ok('правка заявки', await D.p.evaluate(() => ORDERS[0].items[0].qty === 2 && !S.sheet), await D.toast());
await D.c('[data-act=cancel]');
await D.w();
await D.c('[data-act=cancelOk]');
await D.idle();
ok('отмена заявки', await D.p.evaluate(() => ORDERS[0].status === 'cancelled'));

// уточнение, доставка, отзыв
await C.c('[data-act=oedit]');
await C.w();
await C.c('.sheet [data-act=oeAdd]');
await C.c('[data-act=oeSave]');
await C.w(900);
await K.pull();
await K.c('[data-act=kchange]');
await K.w();
await K.c('[data-act=chgOk]');
await K.idle();
await C.pull();
ok('доплата после уточнения', await C.p.evaluate(() => dueSum(ORDERS[0]) > 0));
await C.shot('due');
for (const s of ['cooking', 'delivering', 'delivered']) {
  await K.p.evaluate(
    s =>
      moveOrder(
        ORDERS.find(o => o.clientName === 'Азамат'),
        s
      ),
    s
  );
  await K.idle();
}
await C.pull();
await C.c('[data-act=rate][data-n="5"]');
await C.w();
await C.c('[data-act=rateSave]');
await C.w(1200);
ok('рейтинг пересчитан', await C.p.evaluate(() => kitchen(ORDERS[0].kid).rating === '5,0'));
await K.pull();
await K.p.evaluate(() => A.go({ tab: 'reviews' }));
await K.c('[data-act=rvReply]');
await K.p.fill('#rvText', 'Спасибо');
await K.c('[data-act=rvSave]');
await K.idle();
await C.pull();
ok('ответ дошёл', /ответила/.test(await C.toast()), await C.toast());
for (const t of ['dash', 'orders', 'dishes', 'reports', 'clients', 'profile']) {
  await K.p.evaluate(t => A.go({ tab: t }), t);
  await K.shot('k-' + t);
}
await K.p.evaluate(() => {
  A.go({ tab: 'orders' });
  A.manual();
});
await K.w();
await K.p.fill('[data-f=name]', 'Гость');
await K.c('[data-act=mfQty][data-n="1"]');
await K.c('[data-act=manualSave]');
await K.idle();
ok('заказ по телефону', await K.p.evaluate(() => ORDERS.some(o => o.manual)));

// чужая кухня: проверка владельцем
const E = await phone('новичок');
await E.join('Бакыт', '0777 555 666', '#kitchen');
await E.p.fill('[name=nm]', 'Столовая');
await E.p.fill('[name=ad]', 'Чуй, 1');
await pickMap(E);
await E.c('[data-act=knewSave]');
await E.p.waitForSelector('.k-note');
await E.shot('pending');
await C.pull();
ok('непроверенная кухня не видна', await C.p.evaluate(() => KITCHENS.length === 1));
await K.pull();
await K.p.evaluate(() => A.admin());
await K.p.waitForSelector('.adm');
await K.shot('admin');
await K.c('[data-act=admSet][data-s=active]');
await K.w(700);
await C.pull();
ok('после подтверждения видна', await C.p.evaluate(() => KITCHENS.length === 2));
await K.p.fill('#admTel', '0777555666');
await K.c('[data-act=admPass]');
await K.w(400);
ok('новый пароль показан', /novyi/.test(await K.txt('.sheet')));

// профиль, связь, выход
await C.p.evaluate(() => A.tab({ tab: 'profile' }));
await C.shot('profile');
ok('нет демо-настроек', !/демо/i.test(await C.txt('body')));
await C.c('[data-act=menu]');
await C.w();
ok('меню без демо', !/демо/i.test(await C.txt('.sheet')));
await C.shot('drawer');
await C.c('[data-act=closeSheet]');
for (const t of ['dishes', 'map', 'orders']) {
  await C.p.evaluate(t => A.tab({ tab: t }), t);
  await C.shot(t);
}
srv.st.down = true;
await C.p.evaluate(() => A.fav({ id: KITCHENS[0].id }));
await C.w(1200);
ok('нет связи — сказано', /Нет связи/.test(await C.toast()));
srv.st.down = false;
await C.p.goBack();
await C.w();
ok('«Назад» не ведёт на вход', await C.p.evaluate(() => S.started));
await C.p.evaluate(() => A.logout());
await C.p.waitForSelector('#authForm');
await C.p.fill('[name=ph]', '0700111222');
await C.p.fill('[name=pw]', 'nevernyi');
await C.c('#authForm .btn.pri');
await C.w(600);
ok('неверный пароль', /Неверный/.test(await C.txt('.fine.bad')));
await C.p.fill('[name=pw]', 'password1');
await C.c('#authForm .btn.pri');
await C.p.waitForFunction(() => LIVE.ready);
await C.w();
ok('вход с другого телефона: заказы на месте', await C.p.evaluate(() => ORDERS.length === 1));
ok('нет ошибок в консоли', !errs.length, errs.slice(0, 6).join('\n'));
console.log(`app: ${n - bad} ok, ${bad} ошибок`);
await b.close();
web.close();
process.exit(bad ? 1 : 0);
