'use strict';
/* ---------- метка на карте: карта двигается под неподвижной меткой ---------- */
const PICK = { map: null, el: null, ll: null, moved: false, key: '' };
const pickBox = () =>
  `<div class="pick-w"><div class="pick" id="pick"></div><i class="pick-pin" aria-hidden="true">${ic('pin', 34)}</i><button type="button" class="rbtn pick-me" data-act="pickMe" aria-label="Где я">${ic('target')}</button></div><p class="fine" style="margin-top:-4px">Подвиньте карту так, чтобы метка стояла на здании.</p>`;
function pickMount() {
  const box = $('#pick');
  if (!box || !S.sheet) {
    PICK.key = '';
    return;
  }
  if (!PICK.map) {
    PICK.el = document.createElement('div');
    PICK.el.className = 'pick-m';
    box.appendChild(PICK.el);
    PICK.map = L.map(PICK.el, { zoomControl: false, attributionControl: false, minZoom: 11, maxZoom: 18 });
    L.control.attribution({ prefix: false, position: 'bottomleft' }).addTo(PICK.map);
    const pv = S.map.prov || TILES[0];
    L.tileLayer(pv.url, { subdomains: pv.sub || 'abc', attribution: pv.att, maxZoom: 19, maxNativeZoom: pv.max }).addTo(
      PICK.map
    );
    PICK.map.on('move', () => {
      const c = PICK.map.getCenter();
      PICK.ll = [c.lat, c.lng];
    });
    PICK.map.on('dragend zoomend', () => PICK.key && !PICK.quiet && (PICK.moved = true));
  } else if (PICK.el.parentNode !== box) box.appendChild(PICK.el);
  if (PICK.key !== S.sheet.type) {
    PICK.key = S.sheet.type;
    PICK.moved = !!S.sheet.ll;
    PICK.quiet = true;
    PICK.map.invalidateSize({ pan: false });
    PICK.map.setView(S.sheet.ll || [42.8746, 74.6035], S.sheet.ll ? 17 : 14, { animate: false });
    PICK.quiet = false;
  }
  PICK.map.invalidateSize({ pan: false });
}
A.pickMe = () => {
  if (!navigator.geolocation) return toast('Телефон не сообщает место');
  navigator.geolocation.getCurrentPosition(
    p => {
      PICK.moved = true;
      PICK.map.setView([p.coords.latitude, p.coords.longitude], 17);
    },
    () => toast('Не получилось определить место'),
    { enableHighAccuracy: true, timeout: 8000 }
  );
};
/* координаты метки и место на запасной схеме */
const pickPlace = () => {
  const ll = (PICK.ll || [42.8746, 74.6035]).slice();
  return {
    ll,
    x: Math.min(960, Math.max(40, Math.round(480 + (ll[1] - 74.6015) * 23500))),
    y: Math.min(960, Math.max(40, Math.round(470 - (ll[0] - 42.8741) * 27600))),
  };
};
const mapMountBase = mapMount;
mapMount = () => {
  mapMountBase();
  pickMount();
};
