// Правила сервера: кто что видит и может менять, остатки, время, деньги. База — PGlite (Postgres в памяти) с настоящей миграцией.
import { mk, call, addUser } from './lib/db.mjs';
const db = await mk();
let bad = 0,
  n = 0;
const ok = (name, v, info = '') => {
  n++;
  if (!v) {
    bad++;
    console.log('✗', name, info);
  }
};
const no = async (name, p, re) => {
  try {
    await p;
    ok(name, false, 'разрешено');
  } catch (e) {
    ok(name, re.test(e.message), e.message);
  }
};
const [azamat, aigul, erkin, nurlan] = [
  await addUser(db, 'Азамат', '+996 555 000 001'),
  await addUser(db, 'Айгуль', '+996 555 000 002'),
  await addUser(db, 'Эркин', '+996 555 000 003'),
  await addUser(db, 'Нурлан', '+996 555 000 004'),
];
const api = (u, a, x) => call(db, u, a, x);
const place = { lat: 42.874, lng: 74.6 };

// вход
await no('без входа', api(null, 'live'), /Войдите/);
await no('аноним', call(db, null, 'live', {}, 'okat_api', 'anon'), /permission denied/);
await no('служебная функция закрыта', call(db, azamat, 'register', {}, 'okat_service'), /permission denied/);
await no(
  'таблицы закрыты',
  db.transaction(async t => {
    await t.query('set local role authenticated');
    await t.query('select * from okat.orders');
  }),
  /permission denied/
);
await no(
  'внутренние функции закрыты',
  db.transaction(async t => {
    await t.query('set local role authenticated');
    await t.query(`select okat.w_claim('${azamat}', '{}')`);
  }),
  /permission denied/
);

// точки
const p1 = (await api(azamat, 'point_add', { name: 'Офис <b>', addr: 'Киевская, 96', ...place })).id;
await api(azamat, 'profile', { pointId: p1, office: '4 этаж' });
await api(erkin, 'profile', { pointId: p1 });
await no('точка вне города', api(azamat, 'point_add', { name: 'x', addr: 'y', lat: 10, lng: 10 }), /check/);
await no('чужую точку не удалить', api(erkin, 'point_del', { id: p1 }), /коллеги|не вы/);
ok('разметка вырезана', (await api(azamat, 'catalog')).points[0].name === 'Офис b');

// заведение: на проверке, пока владелец платформы не подтвердит
const kid = (
  await api(aigul, 'kitchen_new', {
    name: 'Кухня Айгуль',
    type: 'kitchen',
    addr: 'Токтогула',
    phone: '+996555000002',
    ...place,
  })
).id;
ok('на проверке — клиент не видит', !(await api(azamat, 'catalog')).kitchens.length);
ok('хозяйка видит', (await api(aigul, 'catalog')).kitchens[0].status === 'pending');
await no('не админ', api(azamat, 'admin'), /прав/);
await no('чужое подтверждение', api(aigul, 'kitchen_status', { id: kid, status: 'active' }), /прав/);
await db.query(`insert into okat.settings values ('owner_code', encode(sha256('SECRET'), 'hex'))`);
await no('неверный код', api(nurlan, 'claim', { code: 'x' }), /неверна/);
await api(nurlan, 'claim', { code: 'SECRET' });
await no('код одноразовый', api(azamat, 'claim', { code: 'SECRET' }), /использована/);
ok('админ видит очередь', (await api(nurlan, 'live')).pending === 1);
await api(nurlan, 'kitchen_status', { id: kid, status: 'active' });

// блюда и меню
const d1 = kid + 'd1',
  d2 = kid + 'd2',
  dish = (id, name, price, cost) => ({
    kid,
    id,
    name,
    cat: 'second',
    price,
    cost,
    em: '🍚',
    tags: ['veg', '"x'],
    kcal: 500,
  });
await api(aigul, 'dish', dish(d1, 'Плов', 250, 120));
await api(aigul, 'dish', dish(d2, 'Манты', 200, 90));
await no('чужое блюдо', api(erkin, 'dish', dish(d1, 'Взлом', 1, 1)), /не ваше/);
await no('чужая картинка', api(aigul, 'dish', { ...dish(d1, 'Плов', 250, 120), img: 'https://evil' }), /Фото/);
const today = (await api(aigul, 'live')).today;
const menu = (x = {}) => ({
  kid,
  date: today,
  published: true,
  note: '',
  from: '00:00',
  to: '23:59',
  dFrom: '12:00',
  dTo: '13:00',
  min: 200,
  items: [
    { dishId: d1, price: 250, limit: 3 },
    { dishId: d2, price: 200, limit: 5 },
    { dishId: 'чужое', price: 1, limit: 1 },
  ],
  ...x,
});
await api(aigul, 'menu', menu());
await no('чужое меню', api(erkin, 'menu', menu()), /не ваше/);
await no('прошлое меню', api(aigul, 'menu', menu({ date: '2020-01-01' })), /Прошедшее/);
const cat = (await api(azamat, 'catalog')).kitchens[0];
ok(
  'себестоимость скрыта от клиента',
  cat.dishes.every(x => !('cost' in x))
);
ok('себестоимость видна хозяйке', (await api(aigul, 'catalog')).kitchens[0].dishes[0].cost === 120);
ok('чужие позиции отброшены', cat.menus[0].items.length === 2 && cat.dishes[0].tags.length === 1);

// заявка
const sub = (u, items, x = {}) => api(u, 'submit', { kid, items, pay: 'cash', expect: 100000, ...x });
await no('минимальная сумма', (await api(aigul, 'menu', menu({ min: 500 })), sub(azamat, { [d1]: 1 })), /Минимальный/);
await api(aigul, 'menu', menu());
await no('подмена цены', sub(azamat, { [d1]: 1 }, { expect: 1 }), /Цена/);
await no('больше остатка', sub(azamat, { [d1]: 4 }), /разобрали/);
await no('отрицательное количество', sub(azamat, { [d1]: -2 }), /блюдо/);
await no('перевод без разрешения', sub(azamat, { [d1]: 1 }, { pay: 'mbank' }), /способ/);
const o1 = await sub(azamat, { [d1]: 2 }, { comment: 'без лука' });
await no('последние порции не делятся дважды', sub(erkin, { [d1]: 2 }), /разобрали/);
const o2 = await sub(erkin, { [d1]: 1 });
ok('номера по порядку', o1.num === 1 && o2.num === 2);
let L = await api(azamat, 'live');
ok('клиент видит только свои заказы', L.orders.length === 1 && L.orders[0].clientId === 'me');
ok('в заказе клиента нет себестоимости', !('cost' in L.orders[0].items[0]));
ok('по точке — только числа', L.near.total === 2 && L.near.by[kid] === 2 && !JSON.stringify(L).includes('Эркин'));
ok('кухня видит обоих', (await api(aigul, 'live')).orders.length === 2);
ok(
  'посторонний не видит ничего',
  (await api(nurlan, 'live')).orders.length === 0 && (await api(nurlan, 'live')).near.total === 0
);

// правка, статусы
await no('чужая заявка', api(erkin, 'edit', { id: o1.id, items: { [d2]: 1 } }), /не найден/);
await no('клиент не меняет статус', api(azamat, 'status', { id: o1.id, status: 'delivered' }), /не найден/);
await api(azamat, 'edit', { id: o1.id, items: { [d1]: 1, [d2]: 1 }, note: '' });
ok('правка пересчитала сумму', (await api(azamat, 'live')).orders[0].total === 450);
await api(aigul, 'status', { id: o1.id, status: 'confirmed' });
await no('после подтверждения не отменить', api(azamat, 'cancel', { id: o1.id }), /приняла/);
await no('после подтверждения не править', api(azamat, 'edit', { id: o1.id, items: { [d1]: 1 } }), /уточнение/);
await api(azamat, 'change', { id: o1.id, items: { [d1]: 1 }, note: 'только плов' });
await no('чужое уточнение', api(erkin, 'answer', { id: o1.id, ok: true }), /не найден/);
await api(aigul, 'answer', { id: o1.id, ok: true });
ok('уточнение принято', (await api(azamat, 'live')).orders[0].total === 250);
await api(aigul, 'status', { id: o1.id, status: 'cooking' });
await api(aigul, 'status', { id: o1.id, status: 'confirmed', silent: true });
ok(
  'отмена действия без лишнего уведомления',
  (await api(azamat, 'live')).notes.filter(x => x.title === 'Обед готовится').length === 1 &&
    (await api(azamat, 'live')).orders[0].log.at(-1)[0] === 'changed'
);
await api(erkin, 'cancel', { id: o2.id });
await no('отменённую не принять', api(aigul, 'status', { id: o2.id, status: 'confirmed' }), /отменил/);

// перевод и чек
const K = {
  kid,
  name: 'Кухня Айгуль',
  type: 'kitchen',
  addr: 'Токтогула',
  phone: '+996555000002',
  ...place,
  fee: 40,
  freeFrom: 3,
  pay: ['cash', 'mbank'],
  payTo: { num: '0555', name: 'А' },
  def: { from: '07:00', to: '10:00', dFrom: '12:00', dTo: '13:00', min: 200 },
};
await api(aigul, 'kitchen_save', K);
await no('чужое заведение', api(erkin, 'kitchen_save', K), /не ваше/);
const rc = u => ({ pay: 'mbank', receipt: `${u}/a1.jpg`, rsum: 240 });
await no('перевод без чека', sub(erkin, { [d2]: 1 }, { pay: 'mbank' }), /чек/);
await no('чужой чек', sub(erkin, { [d2]: 1 }, rc(azamat)), /чек/);
const o3 = await sub(erkin, { [d2]: 1 }, rc(erkin));
ok('доставка посчитана', (await api(erkin, 'live')).orders.find(o => o.id === o3.id).total === 240);
await no('не принять без проверки чека', api(aigul, 'status', { id: o3.id, status: 'confirmed' }), /чек/);
await api(aigul, 'check', { id: o3.id, ok: true });
let e = (await api(erkin, 'live')).orders.find(o => o.id === o3.id);
ok('чек принят — заказ принят и оплачен', e.status === 'confirmed' && e.paid);
await api(aigul, 'status', { id: o3.id, status: 'rejected', reason: 'Не успеваем' });
await api(aigul, 'refund', { id: o3.id });
e = (await api(erkin, 'live')).orders.find(o => o.id === o3.id);
ok('возврат', e.refunded === 240 && !e.paid && e.reason === 'Не успеваем');
await no('двойной возврат', api(aigul, 'refund', { id: o3.id }), /нечего/);
const see = (u, p) =>
  db.transaction(async t => {
    await t.query(`select set_config('request.uid', $1, true)`, [u]);
    await t.query('set local role authenticated');
    return (await t.query('select okat.can_see_receipt($1) r', [p])).rows[0].r;
  });
ok('чек видит кухня', await see(aigul, `${erkin}/a1.jpg`));
ok('чек не видит посторонний', !(await see(azamat, `${erkin}/a1.jpg`)));
const hear = (u, x) =>
  db.transaction(async t => {
    await t.query(`select set_config('request.uid', $1, true)`, [u]);
    await t.query('set local role authenticated');
    return (await t.query('select okat.can_listen($1) r', [x])).rows[0].r;
  });
ok(
  'каналы',
  (await hear(aigul, 'k-' + kid)) &&
    !(await hear(azamat, 'k-' + kid)) &&
    !(await hear(azamat, 'u-' + erkin)) &&
    (await hear(azamat, 'u-' + azamat))
);

// закрытие приёма, стоп, пауза
await api(aigul, 'menu', menu({ items: [{ dishId: d2, price: 200, limit: 5, stop: true }] }));
await no('закончилось', sub(erkin, { [d2]: 1 }), /разобрали/);
await api(aigul, 'menu', menu({ from: '00:00', to: '00:01' }));
await no('время вышло', sub(erkin, { [d2]: 1 }), /закрыт/);
await api(aigul, 'menu', menu());
await api(aigul, 'kitchen_save', { ...K, paused: true });
await no('пауза', sub(erkin, { [d2]: 1 }), /приостановила/);
await api(aigul, 'kitchen_save', K);

// заказ по телефону, отзывы, история
await api(aigul, 'manual', { kid, name: 'Гость', phone: '0700 111 222', pointId: p1, items: { [d2]: 1 }, pay: 'cash' });
await no(
  'ручной заказ в чужой кухне',
  api(erkin, 'manual', { kid, name: 'Г', pointId: p1, items: { [d2]: 1 }, pay: 'cash' }),
  /не ваше/
);
await no('отзыв до доставки', api(azamat, 'review', { id: o1.id, stars: 5 }), /доставлен/);
await api(aigul, 'status', { id: o1.id, status: 'delivered' });
await api(azamat, 'review', { id: o1.id, stars: 4, text: 'Вкусно' });
await no('второй отзыв', api(azamat, 'review', { id: o1.id, stars: 1 }), /уже/);
const rv = (await api(aigul, 'catalog')).reviews[0];
await no('чужой ответ', api(erkin, 'reply', { id: rv.id, text: 'x' }), /не ваше/);
await api(aigul, 'reply', { id: rv.id, text: 'Спасибо' });
ok(
  'рейтинг',
  Number((await api(erkin, 'catalog')).kitchens[0].stars) === 4 && !(await api(erkin, 'catalog')).reviews[0].oid
);
await db.query(`update okat.orders set day = day - 3 where id = $1`, [o1.id]);
ok('история', (await api(aigul, 'history', { kid })).length === 1);
await no('чужая история', api(erkin, 'history', { kid }), /не ваше/);
await api(nurlan, 'kitchen_status', { id: kid, status: 'blocked' });
ok('скрытое заведение', !(await api(azamat, 'catalog')).kitchens.length);
await no('скрытому не заказать', sub(erkin, { [d2]: 1 }), /недоступно/);
console.log(`server: ${n - bad} ok, ${bad} ошибок`);
process.exit(bad ? 1 : 0);
