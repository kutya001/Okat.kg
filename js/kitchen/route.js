'use strict';
/* ---------- листы для печати: доставка на точку и заготовка на кухню ---------- */
A.route = d => {
  S.sheet = { type: 'route', id: d.id };
  render();
};
A.print = () => window.print();
const routeOrders = pid =>
  ORDERS.filter(o => o.kid === S.kid && o.day === 0 && o.pointId === pid && isReal(o)).sort((a, b) => a.num - b.num);
SHEETS.route = () => {
  const p = point(S.sheet.id) || { name: 'Адрес удалён', addr: '' },
    list = routeOrders(S.sheet.id),
    k = kitchen(S.kid),
    wait = ORDERS.filter(
      o => o.kid === S.kid && o.day === 0 && o.pointId === S.sheet.id && o.status === 'request'
    ).length,
    cash = sumBy(list, o => (o.paid || o.status === 'delivered' ? 0 : o.pay === 'cash' ? o.total : dueSum(o))),
    go = list.filter(o => ['confirmed', 'cooking'].includes(o.status)),
    done = list.filter(o => o.status === 'delivering');
  return `<h2>${esc(p.name)}</h2><p class="muted">${esc(p.addr)}, ${k.dFrom}–${k.dTo}</p>
  ${wait ? `<p class="fine">${wait} ${pl(wait, P_REQ)} ещё не ${pl(wait, ['подтверждена', 'подтверждены', 'подтверждено'])} — в листе их нет.</p>` : ''}
  ${
    list.length
      ? `<div class="rows">${list
          .map(o => {
            const due = o.paid ? 0 : o.pay === 'cash' ? o.total : dueSum(o);
            return `<div class="row rt"><span><b>№ ${o.num}, ${esc(o.clientName)}${o.office ? ', ' + esc(o.office) : ''}</b><small>${o.items.map(i => esc(i.name) + (i.qty > 1 ? ' × ' + i.qty : '')).join(', ')}</small>${o.comment ? `<small class="cm">${esc(o.comment)}</small>` : ''}<small>${telLink(o)}</small></span><span class="rt-r"><b>${o.status === 'delivered' ? STATUS.delivered : due ? 'взять ' + som(due) : 'оплачен'}</b></span></div>`;
          })
          .join(
            ''
          )}</div><div class="totals"><div class="sum"><span>Получить на месте</span><b>${som(cash)}</b></div></div>`
      : '<p class="empty">Подтверждённых заказов пока нет</p>'
  }
  ${go.length ? `<button class="btn pri block big" data-act="routeGo" data-s="delivering">Отправить в доставку (${go.length})</button>` : done.length ? `<button class="btn ok block big" data-act="routeGo" data-s="delivered">Всё доставлено (${done.length})</button>` : ''}
  ${list.length ? `<button class="btn sec block" data-act="print">${ic('print', 18)}Напечатать</button>` : ''}`;
};
A.routeGo = d => {
  const from = d.s === 'delivering' ? ['confirmed', 'cooking'] : ['delivering'],
    list = routeOrders(S.sheet.id).filter(o => from.includes(o.status));
  withUndo(
    list,
    () => list.forEach(o => setStatus(o, d.s)),
    `${list.length} ${pl(list.length, P_ORD)}: ${STATUS[d.s].toLowerCase()}`
  );
};
SHEETS.cook = () => {
  const items = menuItems(S.kid)
      .map(i => ({ i, c: qtyBy(S.kid, i.dishId, isReal), r: qtyBy(S.kid, i.dishId, o => o.status === 'request') }))
      .filter(x => x.c + x.r > 0),
    notes = ORDERS.filter(o => o.kid === S.kid && o.day === 0 && isActive(o) && o.comment);
  return `<h2>Готовим, ${dateLong(NOW)}</h2>
  ${items.length ? `<div class="tblw card"><table><thead><tr><th>Блюдо</th><th>Заказы</th><th>Заявки</th><th>Всего</th></tr></thead><tbody>${items.map(x => `<tr><td>${esc(x.i.dish.name)}</td><td>${x.c}</td><td>${x.r || ''}</td><td><b>${x.c + x.r}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Заказов пока нет</p>'}
  ${notes.length ? `<p class="cap">Пожелания</p><div class="rows">${notes.map(o => `<div class="row slim"><span><b>№ ${o.num}</b><small>${esc(o.comment)}</small></span></div>`).join('')}</div>` : ''}
  <button class="btn sec block" data-act="print">${ic('print', 18)}Напечатать</button>`;
};
