'use strict';
/* ---------- заказ целиком: ход выполнения, состав, оплата — для клиента и для кухни ---------- */
const LOGT = {
  request: 'Заявка отправлена',
  edited: 'Клиент изменил заявку',
  confirmed: 'Кухня приняла заказ',
  changed: 'Заказ изменён по уточнению',
  cooking: 'Готовится',
  delivering: 'Выехал к вам',
  delivered: 'Доставлен',
  rejected: 'Кухня отклонила',
  cancelled: 'Клиент отменил',
  refund: 'Деньги возвращены',
};
A.odet = d => {
  S.sheet = { type: 'odet', id: d.id };
  render();
};
SHEETS.odet = () => {
  const o = order(S.sheet.id),
    k = kitchen(o.kid),
    p = point(o.pointId) || { name: 'Адрес удалён', addr: '' },
    client = S.role === 'client',
    rv = o.review && REVIEWS.find(r => r.id === o.review),
    over = overSum(o),
    tel = client ? k.phone : o.phone;
  return `<h2>№ ${o.num}, ${dayShort(o.day)}</h2>
  <div class="rows"><div class="row"><span class="ava">${client ? k.em : esc(o.clientName[0])}</span><span><b>${esc(client ? k.name : o.clientName)}</b><small>${esc(p.name)}${o.office ? ', ' + esc(o.office) : ''}</small></span>${tel ? `<a class="rbtn fill" href="tel:${tel.replace(/\s/g, '')}" aria-label="Позвонить">${ic('phone', 18)}</a>` : ''}</div></div>
  <ol class="tl">${o.log.map(([s, t], i) => `<li class="${i === o.log.length - 1 ? 'now' : ''} ${['rejected', 'cancelled'].includes(s) ? 'bad' : ''}"><b>${LOGT[s] || STATUS[s]}</b><span>${t}</span></li>`).join('')}</ol>
  ${o.reason ? `<p class="tkt-cm">${esc(o.reason)}</p>` : ''}
  <div class="rows">${o.items.map(i => `<div class="row slim"><span><b>${esc(i.name)}</b></span><small>${i.qty} × ${fmt(i.price)}</small><b>${som(i.price * i.qty)}</b></div>`).join('')}</div>
  ${o.comment ? `<p class="o-cm">${esc(o.comment)}</p>` : ''}
  <div class="totals"><div><span>Доставка</span><b>${o.fee ? som(o.fee) : 'бесплатно'}</b></div><div><span>${PAY[o.pay].s}</span><b>${o.paid ? 'оплачен' : checkOf(o) === 'wait' ? 'чек на проверке' : isActive(o) ? 'не оплачен' : '—'}</b></div>${o.refunded ? `<div><span>Возвращено</span><b>${som(o.refunded)}</b></div>` : ''}${over ? `<div><span>К возврату</span><b>${som(over)}</b></div>` : ''}<div class="sum"><span>Итого</span><b>${som(o.total)}</b></div></div>
  ${rv ? reviewCard(rv) : ''}
  ${o.receipts.length ? `<button class="btn block sec" data-act="rcpt" data-id="${o.id}">${ic('clip', 18)}${o.receipts.length > 1 ? 'Чеки' : 'Чек'}</button>` : ''}
  ${client ? (o.status === 'delivered' && !rv ? `<button class="btn block pri" data-act="rate" data-id="${o.id}">Оценить заказ</button>` : '') + (o.status === 'delivered' || !isActive(o) ? `<button class="btn block sec" data-act="again" data-id="${o.id}">${ic('repeat', 18)}Повторить</button>` : '') : `<div class="od-act">${refundBtn(o)}${chgBtn(o)}${nextBtn(o, 'pri')}</div>`}`;
};
