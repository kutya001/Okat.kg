'use strict';
/* ---------- выгрузка в таблицу (CSV открывается в Excel и Google Таблицах) ---------- */
function csvSave(name, rows) {
  /* ячейка, начинающаяся с =, +, - или @, открылась бы в Excel как формула */
  const cell = v => {
      const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '').replace(/^(?=[=+\-@])/, "'");
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    },
    url = URL.createObjectURL(
      new Blob(['\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
    ),
    a = document.createElement('a');
  a.href = url;
  a.download = `okat-${name}-${dateKey()}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Таблица скачана');
}
A.csv = d => {
  const k = S.kid;
  if (d.w === 'orders')
    return csvSave('zakazy', [
      [
        '№',
        'Время',
        'Клиент',
        'Телефон',
        'Точка',
        'Офис',
        'Состав',
        'Доставка',
        'Сумма',
        'Оплата',
        'Оплачен',
        'Статус',
        'Комментарий',
      ],
      ...ORDERS.filter(o => o.kid === k && o.day === 0).map(o => [
        o.num,
        o.t,
        o.clientName,
        o.phone,
        pointOf(o).name,
        o.office,
        o.items.map(i => `${i.name} × ${i.qty}`).join(', '),
        o.fee,
        o.total,
        PAY[o.pay].s,
        o.paid ? 'да' : 'нет',
        STATUS[o.status],
        o.comment,
      ]),
    ]);
  if (d.w === 'clients')
    return csvSave('klienty', [
      ['Клиент', 'Телефон', 'Точка', 'Заказов', 'Сумма', 'Средний чек', 'Последний заказ', 'Чаще всего'],
      ...clientBook(k, +S.kcl.period).map(c => [
        c.name,
        c.phone,
        pointOf(c).name,
        c.n,
        c.sum,
        Math.round(c.avg),
        dayDate(c.last).toLocaleDateString('ru-RU'),
        c.top[0].name,
      ]),
    ]);
  const R = repData(k, S.rep);
  csvSave('vyruchka', [
    ['Дата', 'Заказов', 'Выручка', 'Себестоимость', 'Прибыль'],
    ...R.days.map(x => [x.date.toLocaleDateString('ru-RU'), x.orders, x.rev, x.cost, x.rev - x.cost]),
    [],
    ['Блюдо', 'Порций', 'Выручка', 'Себестоимость', 'Прибыль'],
    ...R.rows.map(x => [x.name, x.qty, x.rev, x.cost, x.rev - x.cost]),
  ]);
};
