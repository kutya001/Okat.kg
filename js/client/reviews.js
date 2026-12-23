'use strict';
/* ---------- отзывы: оценить доставленный заказ, прочитать чужие ---------- */
/* быстрые метки зависят от оценки: хорошее или то, что исправить */
const RTAGS = n =>
  n && n < 4
    ? ['Остыло', 'Опоздали', 'Маленькая порция', 'Не тот заказ']
    : ['Вкусно', 'Горячее', 'Вовремя', 'Большая порция'];
const reviewCard = r =>
  `<article class="rev"><header><b>${esc(r.name)}</b>${stars(r.stars)}<small>${dayShort(r.day)}</small></header>${r.text ? `<p>${esc(r.text)}</p>` : ''}${r.reply ? `<p class="rev-r"><b>${esc(kitchen(r.kid).name)}</b>${esc(r.reply)}</p>` : ''}</article>`;
A.rate = d => {
  S.sheet = { type: 'rate', id: d.id, stars: +d.n || 0, tags: [], text: '' };
  render();
};
A.rateN = d => {
  if (S.sheet.stars < 4 !== +d.n < 4) S.sheet.tags = [];
  S.sheet.stars = +d.n;
  render();
};
A.rateTag = d => {
  const t = S.sheet.tags,
    i = t.indexOf(d.t);
  if (i < 0) t.push(d.t);
  else t.splice(i, 1);
  render();
};
I.rateText = (d, el) => {
  S.sheet.text = el.value;
};
A.rateSave = () => {
  const o = order(S.sheet.id),
    k = kitchen(o.kid),
    text = [S.sheet.tags.join(', '), S.sheet.text.trim()].filter(Boolean).join('. '),
    r = { id: 'r' + o.id, kid: o.kid, name: S.me.name, stars: S.sheet.stars, text, day: 0, reply: '', oid: o.id };
  REVIEWS.push(r);
  o.review = r.id;
  rerate(k);
  noteKitchen(o, 'star', `Новый отзыв: ${r.stars} из 5`, text || o.clientName);
  S.sheet = null;
  toast('Спасибо за отзыв');
  render();
};
SHEETS.rate = () => {
  const o = order(S.sheet.id),
    n = S.sheet.stars;
  return `<h2>Как вам обед?</h2><p class="muted">${esc(kitchen(o.kid).name)}</p>
  <div class="rate-s" role="group" aria-label="Оценка">${[1, 2, 3, 4, 5].map(i => `<button class="${i <= n ? 'on' : ''}" data-act="rateN" data-n="${i}" aria-label="${i} из 5" aria-pressed="${i === n}">★</button>`).join('')}</div>
  <div class="chips wrap">${RTAGS(n)
    .map(
      t => `<button class="chip ${S.sheet.tags.includes(t) ? 'on' : ''}" data-act="rateTag" data-t="${t}">${t}</button>`
    )
    .join('')}</div>
  <input class="cmt" data-inp="rateText" value="${esc(S.sheet.text)}" maxlength="200" placeholder="Комментарий" aria-label="Комментарий к отзыву">
  <button class="btn pri block big" data-act="rateSave" ${n ? '' : 'disabled'}>Отправить</button>`;
};
SHEETS.reviews = () => {
  const k = kitchen(S.sheet.id),
    list = reviewsOf(k.id);
  return `<h2>Отзывы</h2><p class="muted"><span class="rate">${k.rating}</span> ${ratingCnt(k)} ${pl(ratingCnt(k), ['оценка', 'оценки', 'оценок'])}</p>${list.length ? list.map(reviewCard).join('') : '<p class="empty">Отзывов пока нет</p>'}`;
};
A.reviews = d => {
  S.sheet = { type: 'reviews', id: d.id };
  render();
};
