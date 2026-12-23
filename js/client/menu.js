'use strict';
/* ---------- меню заведения ---------- */
/* кнопка с ценой; после первого нажатия превращается в счётчик порций */
function addCtl(i, q, can) {
  const d = i.dish,
    out = i.left <= 0,
    a = `data-k="${d.kid}" data-id="${d.id}"`;
  return q > 0
    ? `<div class="stepper"><button data-act="sub" ${a} aria-label="Убрать одну порцию">${ic('minus', 18)}</button><span>${q}</span><button data-act="add" ${a} ${!can || q >= i.left ? 'disabled' : ''} aria-label="Добавить ещё порцию">${ic('plus', 18)}</button></div>`
    : !can
      ? `<span class="addbtn off">${som(i.price)}</span>`
      : `<button class="addbtn" data-act="add" ${a} ${out ? 'disabled' : ''} aria-label="${esc(d.name)}, ${som(i.price)}. Добавить">${out ? 'Закончилось' : `<span>${som(i.price)}</span>${ic('plus', 18)}`}</button>`;
}
function dishCard(i, q, can, hot) {
  const d = i.dish,
    out = i.left <= 0,
    sub = dishMeta(d) || d.desc;
  return `<article class="dcard"><button class="dc-b" data-act="cdish" data-k="${d.kid}" data-id="${d.id}" aria-label="${esc(d.name)}: подробнее">${ph(d, '', (hot >= 2 ? `<span class="bd t">${ic('users', 13)}${hot}</span>` : '') + (!out && i.left <= 5 ? `<span class="bd b">осталось ${i.left}</span>` : ''))}<b>${esc(d.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${addCtl(i, q, can)}</article>`;
}
/* шторка блюда: фото, описание, калории и БЖУ, метки, кнопка заказа */
SHEETS.cdish = () => {
  const i = menuItems(S.sheet.k).find(x => x.dishId === S.sheet.id),
    k = kitchen(S.sheet.k);
  if (!i) return `<h2>Блюда уже нет в меню</h2><button class="btn block sec" data-act="closeSheet">Закрыть</button>`;
  const d = i.dish,
    can = winState(k) === 'open' && MENU[k.id].today.published,
    q = (S.carts[k.id] || {})[d.id] || 0,
    nut = d.kcal != null || d.p != null,
    cell = (v, u, l) => (v == null ? '' : `<div><b>${v}${u}</b><small>${l}</small></div>`);
  return `<div class="ds-ph">${ph(d)}</div>
  <h2 class="ds-n">${esc(d.name)}</h2>
  <button class="ds-k" data-act="openK" data-id="${k.id}"><span class="ava">${k.em}</span><span><b>${esc(k.name)}</b><small>${[d.w, distTxt(distM(point(S.me.pointId), k))].filter(Boolean).join(', ')}</small></span><i class="rate">${k.rating}</i>${ic('right', 18)}</button>
  ${d.desc ? `<p class="ds-desc">${esc(d.desc)}</p>` : ''}
  ${nut ? `<div class="nutr" aria-label="На порцию">${cell(d.kcal, '', 'ккал')}${cell(d.p, ' г', 'белки')}${cell(d.f, ' г', 'жиры')}${cell(d.c, ' г', 'углеводы')}</div>` : ''}
  ${d.tags && d.tags.length ? `<div class="ds-tags">${d.tags.map(t => `<span class="tagc ok">${TAGS[t]}</span>`).join('')}</div>` : ''}
  <div class="ds-buy">${addCtl(i, q, can)}${q > 0 ? `<button class="btn pri" data-act="checkout" data-id="${k.id}">В корзину</button>` : ''}</div>`;
};
/* ближайший будущий день, на который заведение уже опубликовало меню (0 — такого нет) */
const nextMenu = kid =>
  Object.keys(MENU[kid])
    .map(Number)
    .filter(d => d > 0 && MENU[kid][d].published && MENU[kid][d].items.length)
    .sort((a, b) => a - b)[0] || 0;
function cKitchen(id) {
  const k = kitchen(id),
    next = nextMenu(id),
    day = S.kday && MENU[id][S.kday] && MENU[id][S.kday].published ? S.kday : 0,
    m = MENU[id][day],
    p = point(S.me.pointId),
    n = pointStats(p.id).by[id] || 0;
  const items = m.published ? menuItems(id, day) : [],
    cart = day ? {} : S.carts[id] || {},
    fp = day ? {} : dishFromPoint(id, p.id),
    can = !day && winState(k) === 'open' && m.published;
  const cats = CATS.filter(c => items.some(i => i.dish.cat === c.id)),
    cnt = cartCnt(id),
    total = cartSum(id),
    fee = feeFor(k, p.id),
    need = k.fee && k.freeFrom ? k.freeFrom - n : 0;
  const days = next
    ? `<div class="mseg kdays"><button class="${day ? '' : 'on'}" data-act="kday" data-d="0">Сегодня</button><button class="${day ? 'on' : ''}" data-act="kday" data-d="${next}">${shortDay(next)[0].toUpperCase() + shortDay(next).slice(1)}</button></div>`
    : '';
  return `<p class="kp-meta"><button class="rate" data-act="reviews" data-id="${id}" aria-label="Отзывы, рейтинг ${k.rating}">${k.rating}<u>${ratingCnt(k)} ${pl(ratingCnt(k), ['оценка', 'оценки', 'оценок'])}</u></button> · ${TYPES[k.type].short} · ${esc(k.addr)}</p>
  <div class="kp-tags">${m.published ? (day ? `<span class="tagc">${ic('clock', 14)}заявки ${shortDay(day)} с ${m.from}</span>` : dueTag(k)) : ''}<span class="tagc">${ic('truck', 14)}${m.dFrom}–${m.dTo}${fee ? ', ' + fee + ' сом' : ''}</span>${fee ? '' : `<span class="tagc ok">бесплатно</span>`}${peopleTag(n)}</div>
  ${days}
  ${can && need > 0 ? `<p class="kp-free">Ещё ${need} ${pl(need, P_ORD)} с вашей точки — доставка бесплатно</p>` : ''}
  ${m.published && m.note ? `<p class="kp-note">${esc(m.note)}</p>` : ''}
  ${!m.published ? `<div class="blank" style="margin-top:16px"><div class="blank-em">🍽️</div><b>Меню на сегодня ещё нет</b></div>` : ''}
  ${cats.length > 2 ? `<div class="tabs"><div class="chips" data-keep="cats">${cats.map(c => `<button class="chip" data-act="jump" data-to="cat-${c.id}">${c.n}</button>`).join('')}</div></div>` : ''}
  ${cats
    .map(
      c =>
        `<section><h2 class="cat-h" id="cat-${c.id}">${c.n}</h2><div class="dgrid">${items
          .filter(i => i.dish.cat === c.id)
          .map(i => dishCard(i, cart[i.dishId] || 0, can, fp[i.dishId] || 0))
          .join('')}</div></section>`
    )
    .join('')}
  ${can && cnt ? `<div class="cartbar">${total < minFor(k) ? `<div class="cartbtn off">Ещё ${som(minFor(k) - total)} до заказа</div>` : `<button class="cartbtn" data-act="checkout" data-id="${id}"><span class="q">${cnt}</span><span class="cb-l">Корзина</span><span>${som(total)}</span></button>`}</div>` : ''}`;
}
