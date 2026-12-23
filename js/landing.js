'use strict';
/* Здание на первом экране: в окнах — обеды коллег, одно окно ваше. Выбрали блюдо — набралось пять заказов,
   и доставка стала бесплатной: так работает правило кухни «бесплатно от N заказов из здания». */
const wall = document.getElementById('wall'),
  tally = document.getElementById('tally'),
  LIT = { 3: '🍜', 7: '🍚', 10: '🥟', 14: '🍲' },
  ME = 8;
for (let i = 0; i < 20; i++) {
  const w = document.createElement('i');
  if (i === ME) w.className = 'me';
  wall.append(w);
}
const light = (i, d) => {
  const w = wall.children[i];
  w.classList.add('on');
  w.innerHTML = `<span>${d}</span>`;
};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
Object.entries(LIT).forEach(([i, d], n) => (calm ? light(i, d) : setTimeout(light, 350 + n * 260, i, d)));
document.getElementById('tray').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b);
  light(ME, b.dataset.d);
  tally.innerHTML = '<b>5 заказов</b> из здания, доставка бесплатно';
});
/* кто уже входил, попадает сразу в приложение, а не на регистрацию */
try {
  if (localStorage.getItem('okat.auth')) {
    document.querySelectorAll('[data-app],[data-app-k]').forEach(a => (a.href = 'app/'));
    document.querySelector('.top-in').textContent = 'Открыть';
  }
} catch (err) {}
