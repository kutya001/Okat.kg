'use strict';
/* ---------- корзина ---------- */
function cCheckout(id) {
  const k = kitchen(id),
    p = point(S.me.pointId),
    cart = S.carts[id] || {},
    items = menuItems(id).filter(i => cart[i.dishId] > 0);
  const total = cartSum(id),
    fee = feeFor(k, p.id),
    pay = payOf(k),
    transfer = pay !== 'cash';
  const row = i => {
    const d = i.dish,
      q = cart[i.dishId],
      a = `data-k="${d.kid}" data-id="${d.id}"`;
    return `<div class="row crow">${ph(d)}<span><b>${esc(d.name)}</b><small>${som(i.price)}</small></span><div class="stepper sm"><button data-act="sub" ${a} aria-label="Убрать одну порцию">${ic('minus', 16)}</button><span>${q}</span><button data-act="add" ${a} ${q >= i.left ? 'disabled' : ''} aria-label="Добавить ещё порцию">${ic('plus', 16)}</button></div></div>`;
  };
  /* к обеду: чего ещё нет в корзине из салатов, выпечки и напитков */
  const more = menuItems(id).filter(
      i => ['salad', 'bake', 'drink'].includes(i.dish.cat) && i.left > 0 && !cart[i.dishId]
    ),
    open = winState(k) === 'open',
    gap = S.co.receipt ? total + fee - S.co.rsum : 0;
  return `<div class="rows" style="margin-top:4px">${items.map(row).join('')}<button class="row slim clr" data-act="cartClear" data-id="${id}">Очистить корзину</button></div>
  ${
    more.length
      ? `<p class="cap">Добавить к обеду</p><div class="rc-scroll oe-more" data-keep="co-more">${more
          .map(
            i =>
              `<div class="mini" data-key="mo-${i.dishId}">${ph(i.dish)}<b>${esc(i.dish.name)}</b><button class="addbtn" data-act="add" data-k="${id}" data-id="${i.dishId}" aria-label="${esc(i.dish.name)}, ${som(i.price)}. Добавить"><span>${som(i.price)}</span>${ic('plus', 18)}</button></div>`
          )
          .join('')}</div>`
      : ''
  }
  <div class="rows">
    <button class="row" data-act="sheet" data-sheet="points">${ic('pin')}<span><b>${esc(p.name)}</b><small>${esc(p.addr)}</small></span>${ic('right', 18)}</button>
    <button class="row" data-act="sheet" data-sheet="me">${ic('user')}<span><b>${esc(S.me.name)}, ${esc(S.me.phone)}</b><small>${S.me.office ? esc(S.me.office) : 'Указать этаж и офис'}</small></span>${ic('right', 18)}</button>
    <div class="row">${ic('clock')}<span><b>Сегодня, ${k.dFrom}–${k.dTo}</b></span></div>
  </div>
  <p class="cap">Оплата</p>
  <div class="pays">${k.pay.map(x => `<button class="chip ${x === pay ? 'on' : ''}" data-act="pay" data-p="${x}">${PAY[x].s}</button>`).join('')}</div>
  ${
    transfer
      ? `<div class="pay-box"><div class="pb-to"><span><small>Переведите ${som(total + fee)}</small><b>${esc(k.payTo.num)}</b><small>${esc(k.payTo.name)}</small></span><button class="rbtn fill" data-act="copyNum" data-v="${esc(k.payTo.num)}" aria-label="Скопировать номер">${ic('copy', 19)}</button></div>${
          S.co.receipt
            ? `<div class="pb-r"><button class="pb-th" data-act="coReceiptView" aria-label="Посмотреть чек"><img src="${S.co.receipt}" alt=""></button><span><b class="${gap > 0 ? 'low' : ''}">Чек на ${som(S.co.rsum)}</b>${gap > 0 ? `<small>Не хватает ${som(gap)}, доплатите из карточки заказа</small>` : ''}</span><label class="btn sm sec">Заменить<input type="file" accept="image/*" data-chg="coReceipt" hidden></label></div>`
            : ''
        }</div>`
      : ''
  }
  <input class="cmt" data-inp="comment" placeholder="Комментарий для кухни" aria-label="Комментарий для кухни" value="${esc(S.co.comment)}">
  <div class="totals"><div><span>Блюда</span><b>${som(total)}</b></div><div><span>Доставка</span><b class="${fee ? '' : 'okc'}">${fee ? som(fee) : 'бесплатно'}</b></div></div>
  <p class="fine">${transfer ? 'Кухня проверит чек и примет заказ.' : 'Кухня подтвердит заявку — и она станет заказом.'}</p>
  <div class="cartbar">${
    !open
      ? `<div class="cartbtn off">Приём заявок: ${winTxt(k)}</div>`
      : total < minFor(k)
        ? `<div class="cartbtn off">Ещё ${som(minFor(k) - total)} до заказа</div>`
        : transfer && !S.co.receipt
          ? `<label class="cartbtn att">${ic('clip', 20)}Прикрепить чек<input type="file" accept="image/*" data-chg="coReceipt" hidden></label>`
          : `<button class="cartbtn" data-act="submit"><span class="cb-l">Отправить заявку</span><span>${som(total + fee)}</span></button>`
  }</div>`;
}
