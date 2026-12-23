'use strict';
// Сохранение, две вкладки, уведомления, отмена, отзывы, возврат, адреса, меню на завтра, листы, заказ по телефону.
const { URL, SHOTS, launch, receiptFile } = require('./lib/env.js');
const assert = (c, m) => {
  if (!c) {
    console.log('FAIL: ' + m);
    process.exitCode = 1;
  } else console.log('ok: ' + m);
};
(async () => {
  const b = await launch();
  const errs = [];
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  await ctx.route(/openstreetmap/, r => r.abort());
  const tab = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL);
    await p.waitForTimeout(300);
    return p;
  };
  const use = p => ({
    c: s => p.locator(s).first().click(),
    ev: (f, a) => p.evaluate(f, a),
    txt: s => p.locator(s).first().innerText(),
    shot: async n => {
      await p.bringToFront();
      await p.waitForTimeout(350);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(o <= 0, n + ': no sideways overflow');
      await p.screenshot({ path: SHOTS + 'n-' + n + '.png' });
    },
  });
  const cp = await tab(),
    kp = await tab(),
    C = use(cp),
    K = use(kp);
  await C.c('[data-act=start][data-role=client]');
  await K.c('[data-act=start][data-role=kitchen]');
  await C.shot('home');

  // ---------- профиль и свой адрес
  await C.c('.tabbar [data-tab=profile]');
  await C.c('.prof');
  await cp.fill('#meForm [name=nm]', 'Кутман');
  await cp.fill('#meForm [name=of]', '4 этаж, офис 412');
  await C.c('[data-act=meSave]');
  await C.c('.li[data-sheet=points]');
  await C.c('[data-sheet=addr]');
  await cp.fill('#addrForm [name=nm]', 'Склад');
  await cp.fill('#addrForm [name=ad]', 'ул. Ибраимова, 115');
  await C.shot('addr');
  await C.c('[data-act=addrSave]');
  assert((await C.ev(() => point(S.me.pointId).name)) === 'Склад', 'own address added and chosen');
  await C.ev(() => A.setPoint({ id: 'p1' }));
  await C.shot('profile');

  // ---------- меню на завтра и отзывы
  await C.ev(() => A.openK({ id: 'k2' }));
  await C.c('.kdays [data-d="1"]');
  assert(
    (await cp.locator('.dcard .addbtn.off').count()) > 5 && (await cp.locator('.dcard button.addbtn').count()) === 0,
    "tomorrow's menu is readable, not orderable"
  );
  await C.shot('tomorrow');
  await C.c('.topbar [data-act=fav]');
  await C.c('.kp-meta [data-act=reviews]');
  assert((await cp.locator('.sheet .rev').count()) >= 2, 'reviews are listed');
  await C.ev(() => A.closeSheet());

  // ---------- чек не переходит в чужую корзину
  await C.ev(() => {
    A.add({ k: 'k2', id: 'k2d1' });
    A.checkout({ id: 'k2' });
    S.co.receipt = 'data:image/png;base64,AA';
    S.co.rsum = 290;
    A.openK({ id: 'k1' });
  });
  await C.c('[data-act=add][data-id=k1d1]');
  await C.c('.cartbtn');
  assert((await cp.locator('.pb-r').count()) === 0, 'receipt of one kitchen does not leak into another cart');
  await cp.locator('[data-chg=coReceipt]').first().setInputFiles(receiptFile());
  await cp.waitForSelector('.pb-r');
  await C.c('.oe-more [data-act=add][data-id=k1d12]');
  assert((await C.txt('.pb-r')).includes('Не хватает 40'), 'receipt keeps its sum when the cart grows');
  await C.shot('checkout');

  // ---------- перезагрузка: корзина, экран и данные на месте
  await cp.waitForTimeout(250);
  await cp.reload();
  await cp.waitForTimeout(300);
  assert(
    (await C.ev(() => S.cview && S.cview.kind + S.cview.id + cartCnt('k1') + S.me.name)) === 'checkoutk12Кутман',
    'reload keeps the screen, cart and profile'
  );

  // ---------- кухня закрыла приём во время оформления
  await K.c('[data-act=kpause]');
  await cp.waitForFunction(() => winState(kitchen('k1')) === 'pause');
  assert(
    (await C.txt('.cartbar')).includes('пауза') && (await cp.locator('[data-act=submit]').count()) === 0,
    'other tab: pause reaches the open cart'
  );
  await K.c('[data-act=kpause]');
  await cp.waitForSelector('[data-act=submit]');
  await C.c('[data-act=submit]');
  const id = await C.ev(() => ORDERS.find(o => o.clientId === 'me' && o.day === 0).id);
  await kp.waitForFunction(x => !!order(x), id);
  assert(
    (await K.txt('#toast')).includes('Новая заявка') && (await K.txt('.topbar .bdg')) === '1',
    'kitchen tab is notified at once'
  );
  await K.shot('dash');

  // ---------- отмена действия, уведомление клиенту, доплата и возврат
  await K.c('[data-act=notes]');
  await K.shot('notes');
  await K.c('[data-act=note]');
  assert((await K.txt('.sheet')).includes('4 этаж, офис 412'), 'order details show the office');
  await K.shot('order-details');
  await K.ev(x => {
    S.ktab = 'orders';
    A.rejectAsk({ id: x });
  }, id);
  assert((await K.txt('.sheet')).includes('нужно будет вернуть'), 'reject warns about the paid money');
  await K.c('.sheet [data-act=reject]');
  await cp.waitForFunction(x => order(x).status === 'rejected', id);
  await K.c('#toast [data-act=undo]');
  assert((await K.ev(x => order(x).status + (order(x).reason || ''), id)) === 'request', 'undo restores the request');
  await K.ev(x => {
    A.rejectAsk({ id: x });
    A.reject();
    A.ktab({ tab: 'dash' });
  }, id);
  assert((await K.txt('.statline')).includes('Возвраты: 1'), 'dashboard lists the refund');
  await K.c('[data-act=todo][data-w=refund]');
  await K.shot('refund');
  await K.c(`.tkt[data-id=${id}] [data-act=refund]`);
  await cp.waitForFunction(x => order(x).refunded > 0, id);
  assert(
    (await C.ev(x => order(x).refunded, id)) === 350 && (await C.txt('.ord.past')).includes('Возвращено 350'),
    'client sees the refund'
  );

  // ---------- кухня отвечает сама: весь путь до доставки, затем отзыв
  await C.ev(() => {
    AUTO_T;
    S.auto = true;
    const o = mkOrder({
      kid: 'k3',
      pointId: 'p1',
      clientId: 'me',
      clientName: S.me.name,
      phone: S.me.phone,
      items: [['k3d1', 1]],
      status: 'delivering',
      t: '08:41',
      pay: 'cash',
    });
    A.tab({ tab: 'orders' });
    autoKitchen(o);
  });
  await cp.waitForFunction(
    () => ORDERS.some(o => o.kid === 'k3' && o.clientId === 'me' && o.day === 0 && o.status === 'delivered'),
    null,
    { timeout: 9000 }
  );
  assert(true, 'auto kitchen delivers the order');
  await C.c('.o-rate.ask [data-n="2"]');
  await C.c('.sheet [data-act=rateTag]');
  await C.shot('rate');
  const before = await C.ev(() => ratingCnt(kitchen('k3')));
  await C.c('[data-act=rateSave]');
  assert((await C.ev(() => ratingCnt(kitchen('k3')))) === before + 1, 'review counted');
  await cp.waitForTimeout(250);
  await K.ev(() => {
    S.kid = 'k3';
    A.ktab({ tab: 'reviews' });
  });
  await K.shot('reviews');
  await K.c('[data-act=rvReply]');
  await kp.fill('#rvText', 'Извините, исправимся');
  await K.c('[data-act=rvSave]');
  await cp.waitForFunction(() => REVIEWS.some(r => r.reply === 'Извините, исправимся'));
  assert(true, 'reply reaches the client');

  // ---------- стоп-лист, лист доставки, заказ по телефону, таблица
  await K.ev(() => {
    S.kid = 'k1';
    A.ktab({ tab: 'dash' });
  });
  await K.c('[data-act=mstop][data-id=k1d4]');
  await cp.waitForFunction(() => menuItems('k1').find(i => i.dishId === 'k1d4').left === 0);
  assert(true, 'sold-out mark reaches the client');
  await K.ev(() => A.manual());
  await kp.fill('[data-f=name]', 'Гульмира');
  await kp.fill('[data-f=phone]', '+996 700 111 222');
  await K.c('[data-act=mfQty][data-n="1"]');
  await K.shot('manual');
  await K.c('[data-act=manualSave]');
  assert(
    (await K.ev(() => ORDERS[ORDERS.length - 1].clientName + clientBook('k1', 30).some(c => c.name === 'Гульмира'))) ===
      'Гульмираtrue',
    'phone order saved, client is in the book'
  );
  await K.ev(() => A.ktab({ tab: 'dash' }));
  await K.c('[data-act=route]');
  await K.shot('route');
  await K.c('[data-act=routeGo]');
  await K.c('[data-act=routeGo]');
  assert(
    (await K.ev(() => routeOrders(S.sheet.id).every(o => o.status === 'delivered'))) === true,
    'route: sent and delivered'
  );
  await K.ev(() => A.closeSheet());
  const [dl] = await Promise.all([kp.waitForEvent('download'), K.ev(() => A.csv({ w: 'orders' }))]);
  assert(/okat-zakazy.*\.csv/.test(dl.suggestedFilename()), 'orders export');

  // ---------- меню на несколько дней, удаление блюда, новое заведение
  await K.ev(() => {
    A.ktab({ tab: 'menu' });
    A.mWeek({ d: 0 });
  });
  await K.c('[data-act=mWeekDay][data-d="1"]');
  await K.c('[data-act=mWeekDay][data-d="3"]');
  await K.shot('week');
  await K.c('[data-act=mWeekOk]');
  assert(
    (await K.ev(() => !!MENU.k1[1] && !!MENU.k1[3] && !MENU.k1[1].items.some(i => i.stop))) === true,
    'menu copied to several days without sold-out marks'
  );
  const rev = await K.ev(() => repData('k1', '30').rev);
  await K.ev(() => {
    A.dishEdit({ id: 'k1d8' });
    A.dishDel();
  });
  assert(
    (await K.ev(() => MENU.k1.today.items.some(i => i.dishId === 'k1d8') || repData('k1', '30').rev)) === rev,
    'deleted dish leaves the menus, reports stay'
  );
  await K.c('.topbar [data-act=menu]');
  await K.c('[data-act=knewOpen]');
  await kp.fill('#knewForm [name=nm]', 'Обеды Бермет');
  await kp.fill('#knewForm [name=ad]', 'ул. Панфилова, 10');
  await kp.fill('#knewForm [name=ph]', '+996 700 333 444');
  await K.c('[data-act=knewSave]');
  await kp.waitForTimeout(300);
  await K.shot('new-kitchen');
  await kp.reload();
  await kp.waitForTimeout(300);
  assert((await K.txt('.topbar')).includes('Обеды Бермет'), 'new kitchen survives a reload');
  for (const t of ['dash', 'orders', 'menu', 'dishes', 'reports', 'clients', 'reviews', 'profile'])
    await K.ev(x => A.ktab({ tab: x }), t);
  assert(true, 'every section opens for an empty kitchen');

  // ---------- сброс
  await K.ev(() => A.reset());
  await K.c('[data-act=resetOk]');
  await kp.waitForSelector('.welcome');
  assert((await K.ev(() => S.me.name + KITCHENS.length)) === 'Азамат6', 'reset returns the demo data');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'NO JS ERRORS');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => {
  console.error('TEST FAILED', e.message);
  process.exit(1);
});
