'use strict';
/* ================= ЗАПУСК РАБОЧЕГО ПРИЛОЖЕНИЯ ================= */
/* запись истории могла остаться с экрана входа — после входа на него не возвращаемся */
const navApplyBase = navApply;
navApply = st => {
  navApplyBase({ ...st, mdoc: S.kid ? st.mdoc : null });
  S.started = LIVE.ready;
  if (S.role === 'kitchen' && !S.kid) S.role = 'client';
};
async function boot() {
  LIVE.screen = 'load';
  render();
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    LIVE.screen = 'auth';
    return render();
  }
  LIVE.uid = data.session.user.id;
  try {
    const code = ownerCode();
    if (code) {
      try {
        sessionStorage.removeItem('okat.owner');
        await api('claim', { code });
        toast('Вы — владелец платформы');
      } catch (e) {
        if (e.net) throw e;
        toast(e.text);
      }
    }
    const [cat, live] = await Promise.all([api('catalog'), api('live')]);
    applyCatalog(cat);
    applyLive(live);
  } catch (e) {
    if (e.auth) return signedOut();
    if (!e.net && !e.text) console.error(e);
    LIVE.screen = 'fail';
    return render();
  }
  if (location.hash) history.replaceState(history.state, '', location.pathname);
  localLoad();
  if (S.kid && !mine().some(k => k.id === S.kid)) S.kid = mine()[0] ? mine()[0].id : null;
  /* хозяин заведения без сохранённого экрана попадает сразу в кабинет */
  if (!sessionStorage.getItem('okat.app.view') && S.kid && !AUTH.fresh) S.role = 'kitchen';
  if (S.role === 'kitchen' && !S.kid) S.role = 'client';
  if (S.cview && !kitchen(S.cview.id)) S.cview = null;
  if (S.cview && S.cview.kind === 'checkout') cartCnt(S.cview.id) ? useCo(S.cview.id) : (S.cview = null);
  if (S.mdoc != null && !(S.kid && MENU[S.kid][S.mdoc])) S.mdoc = null;
  S.started = LIVE.ready = true;
  if (AUTH.fresh && AUTH.kitchen && !S.kid) S.sheet = { type: 'knew' };
  AUTH.fresh = false;
  render();
  listen().catch(err => console.warn(err));
}
MAP_BASE = buildMapBase();
probeTiles().then(t => {
  S.map.prov = t;
  S.map.real = !!t;
  if ($('#map')) render();
});
let rsT;
window.addEventListener('resize', () => {
  clearTimeout(rsT);
  rsT = setTimeout(mapMount, 160);
});
boot();
