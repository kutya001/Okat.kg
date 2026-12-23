'use strict';
/* ---------- отзывы клиентов и ответы кухни ---------- */
function kReviews(k) {
  const list = reviewsOf(k.id),
    cnt = n => list.filter(r => r.stars === n).length,
    max = Math.max(1, ...[1, 2, 3, 4, 5].map(cnt));
  return `<section class="card rv-sum"><div><b>${k.rating}</b><small>${ratingCnt(k)} ${pl(ratingCnt(k), ['оценка', 'оценки', 'оценок'])}</small></div><div class="rv-bars">${[5, 4, 3, 2, 1].map(n => `<div><span>${n}</span><i style="--w:${((cnt(n) / max) * 100).toFixed(0)}%"></i><span>${cnt(n)}</span></div>`).join('')}</div></section>
  ${list.length ? `<div class="rv-list">${list.map(r => `<div class="card">${reviewCard(r)}<div class="rv-act">${r.oid && order(r.oid) ? `<button class="btn sm ghost" data-act="odet" data-id="${r.oid}">Заказ</button>` : ''}<button class="btn sm sec" data-act="rvReply" data-id="${r.id}">${r.reply ? 'Изменить ответ' : 'Ответить'}</button></div></div>`).join('')}</div>` : `<div class="blank"><div class="blank-em">⭐</div><b>Отзывов пока нет</b></div>`}`;
}
A.rvReply = d => {
  S.sheet = { type: 'rvReply', id: d.id };
  render();
};
SHEETS.rvReply = () => {
  const r = REVIEWS.find(x => x.id === S.sheet.id);
  return `<h2>Ответ клиенту</h2>${reviewCard({ ...r, reply: '' })}<div class="form"><label class="fld"><textarea id="rvText" rows="3" maxlength="300" placeholder="Спасибо, что заказали у нас" aria-label="Ответ">${esc(r.reply)}</textarea></label><button class="btn pri block" data-act="rvSave">Сохранить</button></div>`;
};
A.rvSave = () => {
  const r = REVIEWS.find(x => x.id === S.sheet.id);
  r.reply = $('#rvText').value.trim();
  if (r.oid && r.reply) notify('me', 'chat', 'Кухня ответила на отзыв', kitchen(r.kid).name, r.oid);
  S.sheet = null;
  toast('Сохранено');
  render();
};
