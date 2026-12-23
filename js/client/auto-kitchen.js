'use strict';
/* ---------- демо: кухня отвечает сама ----------
   Включается в меню. Ведёт заказ клиента от заявки до доставки, чтобы показать весь путь без второй роли. */
const AUTO_MS = 4500,
  AUTO_T = {};
function autoKitchen(o) {
  if (!S.auto || AUTO_T[o.id]) return;
  const id = o.id;
  AUTO_T[id] = setTimeout(() => {
    delete AUTO_T[id];
    const x = order(id);
    if (!S.auto || !x || !isActive(x) || x.status === 'delivered') return;
    waitRcpts(x).forEach(r => (r.st = 'ok'));
    syncPay(x);
    if (x.change && x.change.st === 'wait') acceptChange(x);
    else if (needsCheck(x))
      return; // ждём чек от клиента: новый чек запустит кухню снова
    else {
      setStatus(x, NEXT[x.status][0]);
      if (S.role === 'client') toast(OST[x.status]);
    }
    render();
    autoKitchen(x);
  }, AUTO_MS);
}
