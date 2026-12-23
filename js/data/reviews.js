'use strict';
/* ---------- отзывы: клиент оценивает доставленный заказ, кухня отвечает ----------
   Рейтинг заведения = стартовая оценка с условным числом голосов + новые отзывы. */
const REVIEWS = [];
KITCHENS.forEach((k, i) => {
  k.r0 = parseFloat(k.rating.replace(',', '.'));
  k.rn = [86, 64, 112, 48, 57, 19][i] || 0;
});
[
  ['k1', 'Айгерим', 5, 'Шорпо наваристое, привезли горячим.', -1, 'Спасибо! Ждём вас снова.'],
  ['k1', 'Тимур', 4, 'Вкусно, но хлеба мало.', -2, ''],
  ['k1', 'Ольга', 5, 'Манты на пару — лучшие в районе.', -5, ''],
  ['k2', 'Марат', 4, 'Сытно и недорого.', -1, ''],
  ['k2', 'Асель', 5, 'Борщ как дома.', -3, 'Приятного аппетита!'],
  ['k3', 'Руслан', 5, 'Плов отличный, порция большая.', -1, ''],
  ['k3', 'Динара', 5, 'Мясо мягкое, рис рассыпчатый.', -4, ''],
  ['k4', 'Алина', 5, 'Удобно, что калории подписаны.', -2, ''],
  ['k4', 'Дмитрий', 4, 'Боул хороший, соуса бы побольше.', -6, 'Учли, теперь кладём отдельно.'],
  ['k5', 'Эльдар', 4, 'Ашлям-фу острый, как надо.', -1, ''],
].forEach(([kid, name, stars, text, day, reply], i) =>
  REVIEWS.push({ id: 'r' + i, kid, name, stars, text, day, reply, seed: 1 })
);
const reviewsOf = kid =>
  REVIEWS.filter(r => r.kid === kid).sort((a, b) => b.day - a.day || (b.seed ? 0 : 1) - (a.seed ? 0 : 1));
const ratingCnt = k => k.rn + REVIEWS.filter(r => r.kid === k.id && !r.seed).length;
function rerate(k) {
  const add = REVIEWS.filter(r => r.kid === k.id && !r.seed),
    n = k.rn + add.length;
  k.rating = n ? ((k.r0 * k.rn + sumBy(add, r => r.stars)) / n).toFixed(1).replace('.', ',') : 'новое';
}
const stars = n =>
  `<span class="stars" role="img" aria-label="${n} из 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
