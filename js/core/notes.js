'use strict';
/* ================= УВЕДОМЛЕНИЯ И ОТМЕНА ДЕЙСТВИЯ =================
   Каждое событие заказа попадает второй стороне: клиенту ('me') или заведению (его id). */
const NOTES = [];
const noteTo = () => (S.role === 'client' ? 'me' : S.kid);
const myNotes = () => NOTES.filter(n => n.to === noteTo());
const unread = () => myNotes().filter(n => !n.read).length;
function notify(to, icon, title, text, oid) {
  if (to === 'me' && !S.me.notif) return;
  NOTES.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    to,
    icon,
    title,
    text,
    oid,
    t: S.time,
  });
  if (NOTES.length > 200) NOTES.shift();
}
/* кому сообщать: клиенту — только если это его заказ (остальные люди в демо выдуманные) */
const noteClient = (o, icon, title, text) =>
  o.clientId === 'me' && notify('me', icon, title, text || kitchen(o.kid).name, o.id);
const noteKitchen = (o, icon, title, text) =>
  notify(o.kid, icon, title, text || `${o.clientName}, ${som(o.total)}`, o.id);
const bell = () => {
  const n = unread();
  return `<button class="rbtn" data-act="notes" aria-label="Уведомления${n ? ': ' + n : ''}">${ic('bell')}${n ? `<i class="bdg">${n > 9 ? '9+' : n}</i>` : ''}</button>`;
};
A.notes = () => {
  S.sheet = {
    type: 'notes',
    fresh: myNotes()
      .filter(n => !n.read)
      .map(n => n.id),
  };
  myNotes().forEach(n => (n.read = 1));
  render();
};
A.note = d => {
  const n = NOTES.find(x => x.id === d.id);
  if (!n) return;
  S.sheet = n.oid && order(n.oid) ? { type: 'odet', id: n.oid } : null;
  if (n.icon === 'star' && S.role === 'kitchen') {
    S.sheet = null;
    S.ktab = 'reviews';
  }
  render();
};
SHEETS.notes = () => {
  const list = myNotes().reverse();
  return `<h2>Уведомления</h2>${
    list.length
      ? `<div class="list">${list
          .map(
            n =>
              `<button class="li ${S.sheet.fresh.includes(n.id) ? 'new' : ''}" data-act="note" data-id="${n.id}">${ic(n.icon)}<span><b>${esc(n.title)}</b><small>${esc(n.text)}</small></span><small class="li-t">${n.t}</small></button>`
          )
          .join('')}</div>`
      : `<div class="blank"><div class="blank-em">🔔</div><b>Пока тихо</b></div>`
  }`;
};
/* действие с заказами, которое можно отменить кнопкой в сообщении */
let undoFn = null;
function withUndo(list, fn, msg) {
  const snap = list.map(o => [o.id, JSON.stringify(o)]),
    had = new Set(NOTES.map(n => n.id));
  fn();
  render();
  toast(msg, () => {
    snap.forEach(([id, s]) => {
      const o = order(id);
      if (!o) return;
      Object.keys(o).forEach(k => delete o[k]);
      Object.assign(o, JSON.parse(s));
    });
    refill(
      NOTES,
      NOTES.filter(n => had.has(n.id))
    );
    render();
  });
}
A.undo = () => {
  const f = undoFn;
  undoFn = null;
  $('#toast').classList.remove('on');
  if (f) f();
};
