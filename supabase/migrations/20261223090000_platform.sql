-- Okat.kg: серверная часть платформы.
-- Таблицы лежат в схеме okat, которая не открыта в Data API: напрямую из браузера к ним не обратиться.
-- Единственный вход — функция public.okat_api(action, args); кто вызывает, она узнаёт из auth.uid().

create schema if not exists okat;
revoke all on schema okat from public;

-- ================= таблицы =================
create table okat.points (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  addr text not null,
  lat double precision not null check (lat between 42.6 and 43.2),
  lng double precision not null check (lng between 74.2 and 75.0),
  created_by uuid references auth.users (id) on delete set null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on okat.points (created_by);

create table okat.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  phone text not null unique,
  office text not null default '',
  point_id uuid references okat.points (id) on delete set null,
  notif boolean not null default true,
  fav jsonb not null default '{}',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create index on okat.profiles (point_id);

create table okat.kitchens (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references okat.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  name text not null,
  type text not null check (type in ('kitchen', 'canteen', 'cafe', 'rest')),
  color text not null default '#5B6BD6' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  addr text not null,
  lat double precision not null check (lat between 42.6 and 43.2),
  lng double precision not null check (lng between 74.2 and 75.0),
  phone text not null,
  fee int not null default 0 check (fee between 0 and 10000),
  free_from int not null default 0 check (free_from between 0 and 1000),
  pay text[] not null default '{cash}',
  pay_num text not null default '',
  pay_name text not null default '',
  def jsonb not null default '{"from":"07:00","to":"10:00","dFrom":"12:00","dTo":"13:00","min":200}',
  paused boolean not null default false,
  created_at timestamptz not null default now()
);
create index on okat.kitchens (owner);

-- счётчик номеров заказов; его строка заодно выстраивает заявки одной кухни в очередь
create table okat.counters (
  kitchen_id uuid primary key references okat.kitchens (id) on delete cascade,
  seq int not null default 0
);

create table okat.dishes (
  id text primary key,
  kitchen_id uuid not null references okat.kitchens (id) on delete cascade,
  name text not null,
  cat text not null check (cat in ('combo', 'first', 'second', 'salad', 'bake', 'drink')),
  price int not null check (price between 0 and 100000),
  cost int not null default 0 check (cost between 0 and 100000),
  info jsonb not null default '{}',
  gone boolean not null default false,
  created_at timestamptz not null default now()
);
create index on okat.dishes (kitchen_id);

create table okat.menus (
  kitchen_id uuid not null references okat.kitchens (id) on delete cascade,
  day date not null,
  published boolean not null default false,
  note text not null default '',
  t_from text not null,
  t_to text not null,
  d_from text not null,
  d_to text not null,
  min_sum int not null default 0 check (min_sum between 0 and 100000),
  items jsonb not null default '[]',
  primary key (kitchen_id, day)
);

create table okat.orders (
  id uuid primary key default gen_random_uuid(),
  num int not null,
  day date not null,
  kitchen_id uuid not null references okat.kitchens (id),
  client_id uuid references okat.profiles (id) on delete set null,
  client_key text not null,
  client_name text not null,
  phone text not null default '',
  point_id uuid references okat.points (id),
  office text not null default '',
  items jsonb not null,
  sum int not null,
  fee int not null default 0,
  total int not null,
  pay text not null check (pay in ('cash', 'mbank', 'odengi', 'bakai')),
  paid boolean not null default false,
  receipts jsonb not null default '[]',
  refunded int not null default 0,
  comment text not null default '',
  status text not null default 'request'
    check (status in ('request', 'confirmed', 'cooking', 'delivering', 'delivered', 'rejected', 'cancelled')),
  reason text not null default '',
  manual boolean not null default false,
  edited text not null default '',
  change jsonb,
  is_new boolean not null default true,
  log jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (kitchen_id, num)
);
create index on okat.orders (kitchen_id, day);
create index on okat.orders (client_id, day);
create index on okat.orders (point_id, day);

create table okat.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references okat.orders (id) on delete cascade,
  kitchen_id uuid not null references okat.kitchens (id) on delete cascade,
  client_id uuid references okat.profiles (id) on delete set null,
  name text not null,
  stars int not null check (stars between 1 and 5),
  text text not null default '',
  reply text not null default '',
  created_at timestamptz not null default now()
);
create index on okat.reviews (kitchen_id, created_at desc);
create index on okat.reviews (client_id);

create table okat.notes (
  id bigint generated always as identity primary key,
  user_id uuid references okat.profiles (id) on delete cascade,
  kitchen_id uuid references okat.kitchens (id) on delete cascade,
  icon text not null,
  title text not null,
  text text not null default '',
  order_id uuid references okat.orders (id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (kitchen_id is null))
);
create index on okat.notes (user_id, id desc);
create index on okat.notes (kitchen_id, id desc);
create index on okat.notes (order_id);

create table okat.settings (key text primary key, value text not null);
create table okat.hits (key text not null, at timestamptz not null default now());
create index on okat.hits (key, at);

-- вторая линия защиты: даже если схему когда-нибудь откроют, без политик строки не отдаются
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'okat' loop
    execute format('alter table okat.%I enable row level security', t);
  end loop;
end $$;

-- ================= помощники =================
create function okat.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Bishkek')::date $$;
create function okat.hm(t timestamptz default now()) returns text language sql stable set search_path = '' as
$$ select to_char(t at time zone 'Asia/Bishkek', 'HH24:MI') $$;

create function okat.fail(msg text) returns void language plpgsql set search_path = '' as
$$ begin raise exception '%', msg using errcode = 'P0001'; end $$;

-- свободный текст: без угловых скобок и управляющих символов, не длиннее max
create function okat.txt(v text, max int) returns text language sql immutable set search_path = '' as
$$ select left(btrim(regexp_replace(regexp_replace(coalesce(v, ''), '[<>]', '', 'g'), '[\x01-\x08\x0b-\x1f]', '', 'g')), max) $$;
create function okat.need(v text, max int, msg text) returns text language plpgsql immutable set search_path = '' as
$$ begin
  if okat.txt(v, max) = '' then perform okat.fail(msg); end if;
  return okat.txt(v, max);
end $$;
create function okat.int(v text, lo int, hi int) returns int language sql immutable set search_path = '' as
$$ select case when v ~ '^-?[0-9]{1,9}(\.[0-9]+)?$' then greatest(lo, least(hi, round(v::numeric)::int)) else lo end $$;
create function okat.tel(v text) returns text language plpgsql immutable set search_path = '' as
$$ begin
  if coalesce(v, '') !~ '^\+?[0-9 ()-]{9,20}$' or length(regexp_replace(v, '\D', '', 'g')) < 9 then
    perform okat.fail('Проверьте номер телефона');
  end if;
  return btrim(v);
end $$;
create function okat.clock(v text) returns text language plpgsql immutable set search_path = '' as
$$ begin
  if coalesce(v, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then perform okat.fail('Проверьте время'); end if;
  return v;
end $$;
create function okat.pays(v jsonb) returns text[] language plpgsql immutable set search_path = '' as
$$ declare r text[];
begin
  select array_agg(distinct x) into r from jsonb_array_elements_text(v) x where x in ('cash', 'mbank', 'odengi', 'bakai');
  if r is null then perform okat.fail('Нужен хотя бы один способ оплаты'); end if;
  return r;
end $$;

create function okat.is_active(s text) returns boolean language sql immutable set search_path = '' as
$$ select s in ('request', 'confirmed', 'cooking', 'delivering', 'delivered') $$;

create function okat.owns(uid uuid, kid uuid) returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from okat.kitchens where id = kid and owner = uid) $$;
create function okat.must_own(uid uuid, kid uuid) returns void language plpgsql stable set search_path = '' as
$$ begin
  if kid is null or not okat.owns(uid, kid) then perform okat.fail('Это не ваше заведение'); end if;
end $$;

-- сигнал «данные изменились»: само содержимое не передаётся, приложение перечитывает его через okat_api
create function okat.ping(topic text) returns void language plpgsql set search_path = '' as
$$ begin perform realtime.send('{}'::jsonb, 'upd', topic, true); end $$;

create function okat.tell_user(uid uuid, ic text, ttl text, body text, oid uuid) returns void language plpgsql set search_path = '' as
$$ begin
  if uid is null or not exists (select 1 from okat.profiles where id = uid and notif) then return; end if;
  insert into okat.notes (user_id, icon, title, text, order_id) values (uid, ic, ttl, coalesce(body, ''), oid);
end $$;
create function okat.tell_kitchen(kid uuid, ic text, ttl text, body text, oid uuid) returns void language sql set search_path = '' as
$$ insert into okat.notes (kitchen_id, icon, title, text, order_id) values (kid, ic, ttl, coalesce(body, ''), oid) $$;
create function okat.som(n int) returns text language sql immutable set search_path = '' as
$$ select replace(to_char(n, 'FM999,999,990'), ',', ' ') || ' сом' $$;

-- ---------- деньги ----------
create function okat.rsum(r jsonb, st text[]) returns int language sql immutable set search_path = '' as
$$ select coalesce(sum((x ->> 'sum')::int), 0)::int from jsonb_array_elements(r) x where x ->> 'st' = any (st) $$;
create function okat.due(o okat.orders) returns int language sql immutable set search_path = '' as
$$ select case when o.pay = 'cash' then 0 else greatest(0, o.total - (okat.rsum(o.receipts, '{wait,ok}') - o.refunded)) end $$;
create function okat.over(o okat.orders) returns int language sql immutable set search_path = '' as
$$ select case when o.pay = 'cash' then 0 else
   greatest(0, okat.rsum(o.receipts, '{wait,ok}') - o.refunded - case when okat.is_active(o.status) then o.total else 0 end) end $$;
create function okat.is_paid(o okat.orders) returns boolean language sql immutable set search_path = '' as
$$ select case when o.pay = 'cash' then o.paid
   else okat.rsum(o.receipts, '{ok}') > 0 and okat.rsum(o.receipts, '{ok}') - o.refunded >= o.total end $$;
create function okat.needs_check(o okat.orders) returns boolean language sql immutable set search_path = '' as
$$ select o.status = 'request' and o.pay <> 'cash' and (
     jsonb_array_length(o.receipts) = 0
     or okat.rsum(o.receipts, '{wait}') > 0
     or o.receipts -> -1 ->> 'st' <> 'ok'
     or okat.due(o) > 0) $$;

-- ---------- остатки ----------
create function okat.taken(kid uuid, d date) returns jsonb language sql stable set search_path = '' as
$$ select coalesce(jsonb_object_agg(id, q), '{}') from (
     select i ->> 'dishId' id, sum((i ->> 'qty')::int) q
     from okat.orders o, jsonb_array_elements(o.items) i
     where o.kitchen_id = kid and o.day = d and okat.is_active(o.status) group by 1) s $$;

-- состав заказа из { dishId: qty }: цены берёт из меню (уже заказанное — по цене заказа), проверяет остатки
create function okat.build_items(kid uuid, d date, map jsonb, old jsonb) returns jsonb language plpgsql stable set search_path = '' as
$$ declare
  m okat.menus; tk jsonb; r record; di okat.dishes; mi jsonb; was jsonb; own int; room int; n int; res jsonb := '[]';
begin
  if jsonb_typeof(map) is distinct from 'object' then perform okat.fail('Корзина пуста'); end if;
  select * into m from okat.menus where kitchen_id = kid and day = d;
  tk := okat.taken(kid, d);
  for r in select key, value from jsonb_each_text(map) loop
    n := okat.int(r.value, 0, 200);
    continue when n = 0;
    select x into mi from jsonb_array_elements(coalesce(m.items, '[]')) x where x ->> 'dishId' = r.key;
    select x into was from jsonb_array_elements(old) x where x ->> 'dishId' = r.key;
    own := coalesce((was ->> 'qty')::int, 0);
    room := own + case when mi is null or coalesce((mi ->> 'stop')::boolean, false) then 0
      else greatest(0, (mi ->> 'limit')::int - coalesce((tk ->> r.key)::int, 0)) end;
    if n > room then perform okat.fail('Часть порций разобрали — проверьте корзину'); end if;
    if was is not null then
      res := res || jsonb_build_array(was || jsonb_build_object('qty', n));
    else
      select * into di from okat.dishes where id = r.key and kitchen_id = kid;
      res := res || jsonb_build_array(jsonb_build_object('dishId', di.id, 'name', di.name, 'em', coalesce(di.info ->> 'em', '🍲'),
        'price', (mi ->> 'price')::int, 'cost', di.cost, 'qty', n));
    end if;
  end loop;
  if res = '[]' then perform okat.fail('В заказе должно быть блюдо'); end if;
  return res;
end $$;
create function okat.items_sum(i jsonb) returns int language sql immutable set search_path = '' as
$$ select coalesce(sum((x ->> 'price')::int * (x ->> 'qty')::int), 0)::int from jsonb_array_elements(i) x $$;

-- сколько разных людей уже заказали у кухни с этой точки
create function okat.point_count(kid uuid, pid uuid) returns int language sql stable set search_path = '' as
$$ select count(distinct client_key)::int from okat.orders
   where kitchen_id = kid and point_id = pid and day = okat.today() and okat.is_active(status) $$;
create function okat.fee_for(k okat.kitchens, pid uuid) returns int language sql stable set search_path = '' as
$$ select case when k.fee = 0 or (k.free_from > 0 and okat.point_count(k.id, pid) + 1 >= k.free_from) then 0 else k.fee end $$;

-- чек лежит в папке самого клиента
create function okat.receipt(uid uuid, path text, amount text) returns jsonb language plpgsql stable set search_path = '' as
$$ begin
  if coalesce(path, '') !~ ('^' || uid || '/[A-Za-z0-9_-]+\.jpg$') then perform okat.fail('Прикрепите чек'); end if;
  return jsonb_build_object('img', path, 't', okat.hm(), 'sum', okat.int(amount, 0, 1000000), 'st', 'wait');
end $$;

create function okat.lock_kitchen(kid uuid) returns void language sql set search_path = '' as
$$ select 1 from okat.counters where kitchen_id = kid for update $$;
create function okat.next_num(kid uuid) returns int language sql set search_path = '' as
$$ update okat.counters set seq = seq + 1 where kitchen_id = kid returning seq $$;

-- ================= чтение =================
create function okat.order_json(o okat.orders, uid uuid, cost boolean) returns jsonb language sql stable set search_path = '' as
$$ select jsonb_build_object(
  'id', o.id, 'num', o.num, 'day', o.day, 'kid', o.kitchen_id, 'pointId', o.point_id,
  'clientId', case when o.client_id = uid then 'me' else o.client_key end,
  'clientName', o.client_name, 'phone', o.phone, 'office', o.office,
  'items', case when cost then o.items else (select jsonb_agg(x - 'cost') from jsonb_array_elements(o.items) x) end,
  'sum', o.sum, 'fee', o.fee, 'total', o.total, 'pay', o.pay, 'paid', o.paid, 'receipts', o.receipts, 'refunded', o.refunded,
  'comment', o.comment, 'status', o.status, 'reason', o.reason, 'manual', o.manual, 'edited', o.edited, 'change', o.change,
  'isNew', o.is_new, 'log', o.log, 't', okat.hm(o.created_at),
  'review', (select r.id from okat.reviews r where r.order_id = o.id)) $$;

create function okat.menu_json(m okat.menus) returns jsonb language sql immutable set search_path = '' as
$$ select jsonb_build_object('date', m.day, 'published', m.published, 'note', m.note, 'from', m.t_from, 'to', m.t_to,
  'dFrom', m.d_from, 'dTo', m.d_to, 'min', m.min_sum, 'items', m.items) $$;

create function okat.kitchen_json(k okat.kitchens, uid uuid) returns jsonb language sql stable set search_path = '' as
$$ select jsonb_build_object(
  'id', k.id, 'own', k.owner = uid, 'status', k.status, 'name', k.name, 'type', k.type, 'color', k.color, 'addr', k.addr,
  'lat', k.lat, 'lng', k.lng, 'phone', k.phone, 'fee', k.fee, 'freeFrom', k.free_from, 'pay', to_jsonb(k.pay),
  'payTo', jsonb_build_object('num', k.pay_num, 'name', k.pay_name), 'def', k.def, 'paused', k.paused,
  'stars', (select round(avg(stars), 1) from okat.reviews where kitchen_id = k.id),
  'votes', (select count(*) from okat.reviews where kitchen_id = k.id),
  'dishes', (select coalesce(jsonb_agg(d.info || jsonb_build_object('id', d.id, 'kid', k.id, 'name', d.name, 'cat', d.cat, 'price', d.price)
      || case when k.owner = uid then jsonb_build_object('cost', d.cost) else '{}' end
      || case when d.gone then '{"gone":1}'::jsonb else '{}' end order by d.created_at, d.id), '[]')
    from okat.dishes d where d.kitchen_id = k.id),
  'menus', (select coalesce(jsonb_agg(okat.menu_json(m)), '[]') from okat.menus m where m.kitchen_id = k.id
    and case when k.owner = uid then m.day between okat.today() - 7 and okat.today() + 14
        else m.published and m.day between okat.today() and okat.today() + 7 end)) $$;

create function okat.r_catalog(uid uuid) returns jsonb language sql stable set search_path = '' as
$$ select jsonb_build_object(
  'today', okat.today(), 'now', okat.hm(),
  'me', (select jsonb_build_object('name', name, 'phone', phone, 'office', office, 'pointId', point_id, 'notif', notif,
      'fav', fav, 'admin', is_admin) from okat.profiles where id = uid),
  'points', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'addr', addr, 'lat', lat, 'lng', lng,
      'custom', created_by = uid) order by name), '[]') from okat.points where not hidden),
  'kitchens', (select coalesce(jsonb_agg(okat.kitchen_json(k, uid) order by k.created_at), '[]')
      from okat.kitchens k where k.status = 'active' or k.owner = uid),
  'reviews', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kid', r.kitchen_id, 'name', r.name, 'stars', r.stars,
      'text', r.text, 'reply', r.reply, 'date', (r.created_at at time zone 'Asia/Bishkek')::date,
      'oid', case when r.client_id = uid or okat.owns(uid, r.kitchen_id) then r.order_id end) order by r.created_at), '[]')
    from (select x.*, row_number() over (partition by kitchen_id order by created_at desc) rn from okat.reviews x) r
    where r.rn <= 30 or r.client_id = uid)) $$;

create function okat.r_live(uid uuid) returns jsonb language sql stable set search_path = '' as
$$ with pt as (select point_id id from okat.profiles where id = uid),
 mine as (select id from okat.kitchens where owner = uid),
 near as (select * from okat.orders where day = okat.today() and point_id = (select id from pt) and okat.is_active(status))
select jsonb_build_object(
  'today', okat.today(), 'now', okat.hm(),
  'orders', (select coalesce(jsonb_agg(okat.order_json(o, uid, o.kitchen_id in (select id from mine)) order by o.created_at), '[]')
    from okat.orders o where (o.client_id = uid and o.day > okat.today() - 90)
      or (o.kitchen_id in (select id from mine) and o.day = okat.today())),
  -- по точке отдаём только количество людей и порций, без имён
  'near', jsonb_build_object(
    'total', (select count(distinct client_key) from near),
    'by', (select coalesce(jsonb_object_agg(kitchen_id, n), '{}') from
      (select kitchen_id, count(distinct client_key) n from near group by 1) a),
    'dishes', (select coalesce(jsonb_object_agg(kitchen_id, m), '{}') from
      (select kitchen_id, jsonb_object_agg(d, q) m from
        (select kitchen_id, i ->> 'dishId' d, sum((i ->> 'qty')::int) q from near, jsonb_array_elements(items) i group by 1, 2) b
       group by 1) c)),
  'taken', (select coalesce(jsonb_object_agg(k.id, okat.taken(k.id, okat.today())), '{}') from okat.kitchens k
    where k.status = 'active' and exists (select 1 from okat.menus m where m.kitchen_id = k.id and m.day = okat.today() and m.published)),
  'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id::text, 'to', coalesce(n.kitchen_id::text, 'me'), 'icon', n.icon,
      'title', n.title, 'text', n.text, 'oid', n.order_id, 'read', n.read, 't', okat.hm(n.created_at)) order by n.id), '[]')
    from (select * from okat.notes where (user_id = uid or kitchen_id in (select id from mine))
      and created_at > now() - interval '2 days' order by id desc limit 80) n),
  'pending', (select case when p.is_admin then (select count(*) from okat.kitchens where status = 'pending') else 0 end
    from okat.profiles p where p.id = uid)) $$;

-- выполненные заказы кухни за последние 30 дней: для выручки и учёта клиентов
create function okat.r_history(uid uuid, a jsonb) returns jsonb language plpgsql stable set search_path = '' as
$$ declare kid uuid := (a ->> 'kid')::uuid;
begin
  perform okat.must_own(uid, kid);
  return (select coalesce(jsonb_agg(jsonb_build_object('day', o.day, 'kid', kid,
      'clientId', case when o.client_id = uid then 'me' else o.client_key end, 'pointId', o.point_id, 'items', o.items, 'total', o.sum,
      'who', jsonb_build_object('name', o.client_name, 'phone', o.phone, 'pointId', o.point_id)) order by o.created_at), '[]')
    from okat.orders o where o.kitchen_id = kid and o.day >= okat.today() - 30 and o.day < okat.today()
      and o.status in ('confirmed', 'cooking', 'delivering', 'delivered'));
end $$;

-- ================= клиент =================
create function okat.w_profile(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ begin
  if a ? 'pointId' and not exists (select 1 from okat.points where id = (a ->> 'pointId')::uuid and not hidden) then
    perform okat.fail('Такой точки уже нет');
  end if;
  update okat.profiles set
    name = case when a ? 'name' then okat.need(a ->> 'name', 40, 'Напишите имя') else name end,
    office = case when a ? 'office' then okat.txt(a ->> 'office', 40) else office end,
    notif = case when a ? 'notif' then (a ->> 'notif')::boolean else notif end,
    point_id = case when a ? 'pointId' then (a ->> 'pointId')::uuid else point_id end,
    fav = case when a ? 'fav' and jsonb_typeof(a -> 'fav') = 'object' and length(a ->> 'fav') < 20000 then a -> 'fav' else fav end
  where id = uid;
end $$;

create function okat.w_point_add(uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as
$$ declare pid uuid;
begin
  if (select count(*) from okat.points where created_by = uid and created_at > now() - interval '1 day') >= 10 then
    perform okat.fail('Слишком много адресов за день');
  end if;
  insert into okat.points (name, addr, lat, lng, created_by)
  values (okat.need(a ->> 'name', 40, 'Напишите название'), okat.need(a ->> 'addr', 80, 'Напишите адрес'),
    (a ->> 'lat')::float8, (a ->> 'lng')::float8, uid) returning id into pid;
  return jsonb_build_object('id', pid);
end $$;

create function okat.w_point_del(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare pid uuid := (a ->> 'id')::uuid;
begin
  if exists (select 1 from okat.profiles where point_id = pid and id <> uid) then
    perform okat.fail('Этим адресом уже пользуются коллеги');
  end if;
  if exists (select 1 from okat.orders where point_id = pid and day = okat.today()
    and status in ('request', 'confirmed', 'cooking', 'delivering')) then
    perform okat.fail('Сюда уже едет заказ');
  end if;
  update okat.points set hidden = true where id = pid and created_by = uid;
  if not found then perform okat.fail('Этот адрес добавили не вы'); end if;
  update okat.profiles set point_id = null where id = uid and point_id = pid;
end $$;

create function okat.w_submit(uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as
$$ declare
  me okat.profiles; k okat.kitchens; m okat.menus; it jsonb; s int; f int; o okat.orders; p text := a ->> 'pay'; r jsonb := '[]';
begin
  select * into me from okat.profiles where id = uid;
  if me.point_id is null then perform okat.fail('Выберите точку доставки'); end if;
  select * into k from okat.kitchens where id = (a ->> 'kid')::uuid and (status = 'active' or owner = uid);
  if not found then perform okat.fail('Заведение недоступно'); end if;
  perform okat.lock_kitchen(k.id);
  select * into m from okat.menus where kitchen_id = k.id and day = okat.today() and published;
  if not found then perform okat.fail('Меню на сегодня ещё нет'); end if;
  if k.paused then perform okat.fail('Кухня приостановила приём'); end if;
  if okat.hm() < m.t_from or okat.hm() >= m.t_to then perform okat.fail('Приём заявок закрыт'); end if;
  if not coalesce(p = any (k.pay), false) then perform okat.fail('Выберите другой способ оплаты'); end if;
  if (select count(*) from okat.orders where client_id = uid and day = okat.today() and status = 'request') >= 10 then
    perform okat.fail('Слишком много заявок. Дождитесь ответа кухни');
  end if;
  it := okat.build_items(k.id, m.day, a -> 'items', '[]');
  s := okat.items_sum(it);
  if s < m.min_sum then perform okat.fail('Минимальный заказ ' || okat.som(m.min_sum)); end if;
  f := okat.fee_for(k, me.point_id);
  if s + f > okat.int(a ->> 'expect', 0, 100000000) then perform okat.fail('Цена изменилась — проверьте корзину'); end if;
  if p <> 'cash' then r := jsonb_build_array(okat.receipt(uid, a ->> 'receipt', a ->> 'rsum')); end if;
  insert into okat.orders (num, day, kitchen_id, client_id, client_key, client_name, phone, point_id, office, items, sum, fee, total, pay,
      receipts, comment, log)
  values (okat.next_num(k.id), m.day, k.id, uid, uid::text, me.name, me.phone, me.point_id, me.office, it, s, f, s + f, p,
      r, okat.txt(a ->> 'comment', 140), jsonb_build_array(jsonb_build_array('request', okat.hm()))) returning * into o;
  perform okat.tell_kitchen(k.id, 'receipt', 'Новая заявка № ' || o.num, me.name || ', ' || okat.som(o.total), o.id);
  return jsonb_build_object('id', o.id, 'num', o.num);
end $$;

-- заказ клиента, заблокированный на время правки
create function okat.my_order(uid uuid, a jsonb) returns okat.orders language plpgsql set search_path = '' as
$$ declare o okat.orders;
begin
  select * into o from okat.orders where id = (a ->> 'id')::uuid and client_id = uid;
  if not found then perform okat.fail('Заказ не найден'); end if;
  perform okat.lock_kitchen(o.kitchen_id);
  select * into o from okat.orders where id = o.id for update;
  return o;
end $$;
create function okat.k_order(uid uuid, a jsonb) returns okat.orders language plpgsql set search_path = '' as
$$ declare o okat.orders;
begin
  select * into o from okat.orders where id = (a ->> 'id')::uuid;
  if not found or not okat.owns(uid, o.kitchen_id) then perform okat.fail('Заказ не найден'); end if;
  if o.day < okat.today() - 1 then perform okat.fail('Старые заказы не меняются'); end if;
  perform okat.lock_kitchen(o.kitchen_id);
  select * into o from okat.orders where id = o.id for update;
  return o;
end $$;
create function okat.min_ok(o okat.orders, s int) returns void language plpgsql stable set search_path = '' as
$$ declare m int;
begin
  select min_sum into m from okat.menus where kitchen_id = o.kitchen_id and day = o.day;
  if s < coalesce(m, 0) then perform okat.fail('Минимальный заказ ' || okat.som(m)); end if;
end $$;

create function okat.w_edit(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.my_order(uid, a);
begin
  if o.status <> 'request' then perform okat.fail('Кухня уже приняла заказ — отправьте уточнение'); end if;
  o.items := okat.build_items(o.kitchen_id, o.day, a -> 'items', o.items);
  o.sum := okat.items_sum(o.items);
  perform okat.min_ok(o, o.sum);
  o.total := o.sum + o.fee;
  update okat.orders set items = o.items, sum = o.sum, total = o.total, paid = okat.is_paid(o), comment = okat.txt(a ->> 'note', 140),
    edited = okat.hm(), is_new = true, log = log || jsonb_build_array(jsonb_build_array('edited', okat.hm())) where id = o.id;
  perform okat.tell_kitchen(o.kitchen_id, 'edit', '№ ' || o.num || ': заявка изменена', o.client_name || ', ' || okat.som(o.total), o.id);
end $$;

create function okat.w_change(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.my_order(uid, a); it jsonb; map jsonb;
begin
  if o.status not in ('confirmed', 'cooking') then perform okat.fail('Этот заказ уже не изменить'); end if;
  if o.change ->> 'st' = 'wait' then perform okat.fail('Кухня ещё не ответила на прошлое уточнение'); end if;
  it := okat.build_items(o.kitchen_id, o.day, a -> 'items', o.items);
  perform okat.min_ok(o, okat.items_sum(it));
  select jsonb_object_agg(x ->> 'dishId', x -> 'qty') into map from jsonb_array_elements(it) x;
  update okat.orders set change = jsonb_build_object('items', map, 'note', okat.txt(a ->> 'note', 140), 't', okat.hm(), 'st', 'wait')
    where id = o.id;
  perform okat.tell_kitchen(o.kitchen_id, 'edit', '№ ' || o.num || ': уточнение от клиента', o.client_name || ', ' || okat.som(o.total), o.id);
end $$;

create function okat.w_cancel(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.my_order(uid, a);
begin
  if o.status <> 'request' then perform okat.fail('Кухня уже приняла заказ. Позвоните, чтобы отменить'); end if;
  update okat.orders set status = 'cancelled', is_new = false, log = log || jsonb_build_array(jsonb_build_array('cancelled', okat.hm()))
    where id = o.id;
  perform okat.tell_kitchen(o.kitchen_id, 'x', '№ ' || o.num || ': клиент отменил заявку', o.client_name || ', ' || okat.som(o.total), o.id);
end $$;

create function okat.w_receipt(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.my_order(uid, a); p text;
begin
  if not okat.is_active(o.status) then perform okat.fail('Заказ уже закрыт'); end if;
  if jsonb_array_length(o.receipts) >= 10 then perform okat.fail('Слишком много чеков'); end if;
  if o.pay = 'cash' then
    select x into p from okat.kitchens k, unnest(k.pay) x where k.id = o.kitchen_id and x <> 'cash' limit 1;
    if p is null then perform okat.fail('Кухня принимает только наличные'); end if;
    o.pay := p;
  end if;
  o.receipts := o.receipts || jsonb_build_array(okat.receipt(uid, a ->> 'path', coalesce(nullif(okat.due(o), 0), o.total)::text));
  update okat.orders set pay = o.pay, receipts = o.receipts, paid = okat.is_paid(o), is_new = true where id = o.id;
  perform okat.tell_kitchen(o.kitchen_id, 'clip', '№ ' || o.num || ': прислали чек', o.client_name || ', ' || okat.som(o.total), o.id);
end $$;

create function okat.w_review(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.my_order(uid, a); n int := okat.int(a ->> 'stars', 1, 5); t text := okat.txt(a ->> 'text', 300);
begin
  if o.status <> 'delivered' then perform okat.fail('Оценить можно доставленный заказ'); end if;
  insert into okat.reviews (order_id, kitchen_id, client_id, name, stars, text)
  values (o.id, o.kitchen_id, uid, split_part(o.client_name, ' ', 1), n, t) on conflict (order_id) do nothing;
  if not found then perform okat.fail('Вы уже оценили этот заказ'); end if;
  perform okat.tell_kitchen(o.kitchen_id, 'star', 'Новый отзыв: ' || n || ' из 5', coalesce(nullif(t, ''), o.client_name), o.id);
end $$;

create function okat.w_notes_read(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ begin
  if a ? 'kid' then
    perform okat.must_own(uid, (a ->> 'kid')::uuid);
    update okat.notes set read = true where kitchen_id = (a ->> 'kid')::uuid and not read;
  else
    update okat.notes set read = true where user_id = uid and not read;
  end if;
end $$;

-- ================= кухня =================
create function okat.w_kitchen_new(uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as
$$ declare kid uuid; n int; adm boolean;
begin
  select is_admin into adm from okat.profiles where id = uid;
  select count(*) into n from okat.kitchens where owner = uid;
  if n >= 3 and not adm then perform okat.fail('Больше трёх заведений на один аккаунт нельзя'); end if;
  if coalesce(a ->> 'type', '') not in ('kitchen', 'canteen', 'cafe', 'rest') then perform okat.fail('Выберите тип'); end if;
  insert into okat.kitchens (owner, status, name, type, color, addr, lat, lng, phone, pay_num, pay_name)
  values (uid, case when adm then 'active' else 'pending' end, okat.need(a ->> 'name', 40, 'Напишите название'), a ->> 'type',
    (array['#DE4329', '#2F9BD9', '#C98A00', '#3BA36B', '#B83B7A', '#5B6BD6', '#2E9E8F', '#C0653A'])[1 + floor(random() * 8)::int],
    okat.need(a ->> 'addr', 80, 'Напишите адрес'), (a ->> 'lat')::float8, (a ->> 'lng')::float8,
    okat.tel(a ->> 'phone'), okat.tel(a ->> 'phone'), '') returning id into kid;
  insert into okat.counters (kitchen_id) values (kid);
  return jsonb_build_object('id', kid);
end $$;

create function okat.w_kitchen_save(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare kid uuid := (a ->> 'kid')::uuid; d jsonb := a -> 'def';
begin
  perform okat.must_own(uid, kid);
  if coalesce(a ->> 'type', '') not in ('kitchen', 'canteen', 'cafe', 'rest') then perform okat.fail('Выберите тип'); end if;
  update okat.kitchens set name = okat.need(a ->> 'name', 40, 'Напишите название'), type = a ->> 'type',
    addr = okat.need(a ->> 'addr', 80, 'Напишите адрес'), phone = okat.tel(a ->> 'phone'),
    lat = (a ->> 'lat')::float8, lng = (a ->> 'lng')::float8,
    fee = okat.int(a ->> 'fee', 0, 10000), free_from = okat.int(a ->> 'freeFrom', 0, 1000), pay = okat.pays(a -> 'pay'),
    pay_num = okat.txt(a -> 'payTo' ->> 'num', 40), pay_name = okat.txt(a -> 'payTo' ->> 'name', 60), paused = coalesce((a ->> 'paused')::boolean, false),
    def = jsonb_build_object('from', okat.clock(d ->> 'from'), 'to', okat.clock(d ->> 'to'), 'dFrom', okat.clock(d ->> 'dFrom'),
      'dTo', okat.clock(d ->> 'dTo'), 'min', okat.int(d ->> 'min', 0, 100000))
  where id = kid;
end $$;

create function okat.w_dish(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare kid uuid := (a ->> 'kid')::uuid; did text := a ->> 'id'; inf jsonb; x text; img text := coalesce(a ->> 'img', '');
begin
  perform okat.must_own(uid, kid);
  if did is null or did !~ ('^' || kid || 'd[0-9]{1,20}$') then perform okat.fail('Неверное блюдо'); end if;
  if (select count(*) from okat.dishes where kitchen_id = kid) >= 500 then perform okat.fail('Слишком много блюд'); end if;
  if img <> '' and img !~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.jpg$' then perform okat.fail('Фото не загрузилось'); end if;
  inf := jsonb_build_object('em', left(regexp_replace(okat.txt(a ->> 'em', 8), '[&"'']', '', 'g'), 8), 'img', img,
    'w', okat.txt(a ->> 'w', 20), 'desc', okat.txt(a ->> 'desc', 200), 'kind', okat.txt(a ->> 'kind', 40),
    'tags', (select coalesce(jsonb_agg(t), '[]') from jsonb_array_elements_text(coalesce(a -> 'tags', '[]')) t
      where t in ('light', 'protein', 'fiber', 'veg', 'steam', 'nosugar', 'spicy')));
  foreach x in array array['kcal', 'p', 'f', 'c'] loop
    inf := inf || jsonb_build_object(x, case when a ->> x is null then null else okat.int(a ->> x, 0, 9999) end);
  end loop;
  insert into okat.dishes (id, kitchen_id, name, cat, price, cost, info, gone)
  values (did, kid, okat.need(a ->> 'name', 60, 'Напишите название'), coalesce(a ->> 'cat', ''), okat.int(a ->> 'price', 0, 100000),
    okat.int(a ->> 'cost', 0, 100000), inf, coalesce(a ->> 'gone', '') not in ('', '0', 'false'))
  on conflict (id) do update set name = excluded.name, cat = excluded.cat, price = excluded.price, cost = excluded.cost,
    info = excluded.info, gone = excluded.gone where okat.dishes.kitchen_id = kid;
end $$;

create function okat.w_menu(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare kid uuid := (a ->> 'kid')::uuid; d date := (a ->> 'date')::date; it jsonb;
begin
  perform okat.must_own(uid, kid);
  if d < okat.today() or d > okat.today() + 14 then perform okat.fail('Прошедшее меню не меняется'); end if;
  if coalesce((a ->> 'del')::boolean, false) then
    if d = okat.today() then perform okat.fail('Сегодняшнее меню можно только снять'); end if;
    delete from okat.menus where kitchen_id = kid and day = d;
    return;
  end if;
  if okat.clock(a ->> 'from') >= okat.clock(a ->> 'to') or okat.clock(a ->> 'dFrom') >= okat.clock(a ->> 'dTo') then
    perform okat.fail('Время «до» должно быть позже');
  end if;
  perform okat.lock_kitchen(kid);
  select coalesce(jsonb_agg(jsonb_build_object('dishId', x.i ->> 'dishId', 'price', okat.int(x.i ->> 'price', 0, 100000),
      'limit', okat.int(x.i ->> 'limit', 0, 10000)) || case when x.i ->> 'stop' = 'true' then '{"stop":true}'::jsonb else '{}' end order by x.n), '[]')
    into it from jsonb_array_elements(coalesce(a -> 'items', '[]')) with ordinality x(i, n)
    join okat.dishes ds on ds.id = x.i ->> 'dishId' and ds.kitchen_id = kid and not ds.gone;
  insert into okat.menus (kitchen_id, day, published, note, t_from, t_to, d_from, d_to, min_sum, items)
  values (kid, d, coalesce((a ->> 'published')::boolean, false), okat.txt(a ->> 'note', 300), a ->> 'from', a ->> 'to', a ->> 'dFrom',
    a ->> 'dTo', okat.int(a ->> 'min', 0, 100000), it)
  on conflict (kitchen_id, day) do update set published = excluded.published, note = excluded.note, t_from = excluded.t_from,
    t_to = excluded.t_to, d_from = excluded.d_from, d_to = excluded.d_to, min_sum = excluded.min_sum, items = excluded.items;
end $$;

-- silent — отмена действия кнопкой «Отменить»: клиента не беспокоим, последнюю запись журнала убираем
create function okat.w_status(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.k_order(uid, a); s text := a ->> 'status'; quiet boolean := coalesce((a ->> 'silent')::boolean, false); n text[];
begin
  if s is null or s not in ('request', 'confirmed', 'cooking', 'delivering', 'delivered', 'rejected') then perform okat.fail('Неверный статус'); end if;
  if o.status = s then return; end if;
  if o.status = 'cancelled' then perform okat.fail('Клиент отменил эту заявку'); end if;
  if s <> 'rejected' and not quiet and okat.needs_check(o) then perform okat.fail('Сначала проверьте чек'); end if;
  update okat.orders set status = s, is_new = false, reason = case when s = 'rejected' then okat.txt(a ->> 'reason', 100) else '' end,
    log = case when quiet and jsonb_array_length(log) > 1 then log - -1
      else log || jsonb_build_array(jsonb_build_array(s, okat.hm())) end where id = o.id;
  if quiet then return; end if;
  n := case s when 'confirmed' then array['check', 'Заказ принят'] when 'cooking' then array['bowl', 'Обед готовится']
    when 'delivering' then array['truck', 'Обед в пути'] when 'delivered' then array['check', 'Обед доставлен. Оцените его']
    when 'rejected' then array['x', 'Кухня отклонила заявку'] end;
  if n is not null then
    perform okat.tell_user(o.client_id, n[1], n[2], case when s = 'rejected' then okat.txt(a ->> 'reason', 100)
      else (select name from okat.kitchens where id = o.kitchen_id) end, o.id);
  end if;
end $$;

create function okat.w_paid(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.k_order(uid, a);
begin
  if o.pay <> 'cash' then perform okat.fail('Перевод подтверждается по чеку'); end if;
  update okat.orders set paid = coalesce((a ->> 'paid')::boolean, false) where id = o.id;
end $$;

create function okat.w_check(uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.k_order(uid, a); good boolean := coalesce((a ->> 'ok')::boolean, false); kn text;
begin
  if okat.rsum(o.receipts, '{wait}') = 0 and not exists (select 1 from jsonb_array_elements(o.receipts) x where x ->> 'st' = 'wait') then
    perform okat.fail('Новых чеков нет');
  end if;
  select jsonb_agg(case when x ->> 'st' = 'wait' then x || jsonb_build_object('st', case when good then 'ok' else 'bad' end) else x end order by n)
    into o.receipts from jsonb_array_elements(o.receipts) with ordinality t(x, n);
  update okat.orders set receipts = o.receipts, paid = okat.is_paid(o), is_new = false where id = o.id;
  select name into kn from okat.kitchens where id = o.kitchen_id;
  if not good then
    perform okat.tell_user(o.client_id, 'clip', 'Чек не подошёл, пришлите новый', kn, o.id);
  elsif o.status = 'request' and okat.due(o) = 0 then
    perform okat.w_status(uid, jsonb_build_object('id', o.id, 'status', 'confirmed'));
  else
    perform okat.tell_user(o.client_id, 'check', 'Оплата подтверждена',
      case when okat.due(o) > 0 then 'Осталось доплатить ' || okat.som(okat.due(o)) else kn end, o.id);
  end if;
  return jsonb_build_object('due', okat.due(o));
end $$;

create function okat.w_answer(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.k_order(uid, a); kn text;
begin
  if o.change ->> 'st' is distinct from 'wait' or not okat.is_active(o.status) then perform okat.fail('Уточнения уже нет'); end if;
  select name into kn from okat.kitchens where id = o.kitchen_id;
  if coalesce((a ->> 'ok')::boolean, false) then
    o.items := okat.build_items(o.kitchen_id, o.day, o.change -> 'items', o.items);
    o.sum := okat.items_sum(o.items);
    o.total := o.sum + o.fee;
    update okat.orders set items = o.items, sum = o.sum, total = o.total, paid = okat.is_paid(o),
      comment = left(concat_ws('. ', nullif(o.comment, ''), nullif(o.change ->> 'note', '')), 300),
      change = change || '{"st":"ok"}', log = log || jsonb_build_array(jsonb_build_array('changed', okat.hm())) where id = o.id;
    perform okat.tell_user(o.client_id, 'check', 'Кухня приняла изменения',
      case when okat.due(o) > 0 then 'Доплатите ' || okat.som(okat.due(o)) else kn end, o.id);
  else
    update okat.orders set change = change || '{"st":"no"}' where id = o.id;
    perform okat.tell_user(o.client_id, 'x', 'Кухня оставила заказ прежним', kn, o.id);
  end if;
end $$;

create function okat.w_refund(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare o okat.orders := okat.k_order(uid, a); s int;
begin
  if coalesce((a ->> 'undo')::boolean, false) then
    s := least(o.refunded, okat.int(a ->> 'sum', 0, 1000000));
    o.refunded := o.refunded - s;
    update okat.orders set refunded = o.refunded, paid = okat.is_paid(o), log = case when log -> -1 ->> 0 = 'refund' then log - -1 else log end
      where id = o.id;
    return;
  end if;
  s := okat.over(o);
  if s = 0 then perform okat.fail('Возвращать нечего'); end if;
  o.refunded := o.refunded + s;
  update okat.orders set refunded = o.refunded, paid = okat.is_paid(o),
    log = log || jsonb_build_array(jsonb_build_array('refund', okat.hm())) where id = o.id;
  perform okat.tell_user(o.client_id, 'repeat', 'Вам вернули ' || okat.som(s), (select name from okat.kitchens where id = o.kitchen_id), o.id);
end $$;

create function okat.w_manual(uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as
$$ declare k okat.kitchens; it jsonb; s int; f int; tel text := okat.txt(a ->> 'phone', 20); pid uuid := (a ->> 'pointId')::uuid;
  dg text; who uuid; o okat.orders;
begin
  perform okat.must_own(uid, (a ->> 'kid')::uuid);
  select * into k from okat.kitchens where id = (a ->> 'kid')::uuid;
  if tel <> '' then tel := okat.tel(tel); end if;
  if not exists (select 1 from okat.points where id = pid) then perform okat.fail('Выберите точку'); end if;
  if not coalesce(a ->> 'pay' = any (k.pay), false) then perform okat.fail('Выберите способ оплаты'); end if;
  perform okat.lock_kitchen(k.id);
  it := okat.build_items(k.id, okat.today(), a -> 'items', '[]');
  s := okat.items_sum(it);
  f := okat.fee_for(k, pid);
  dg := regexp_replace(tel, '\D', '', 'g');
  insert into okat.orders (num, day, kitchen_id, client_key, client_name, phone, point_id, items, sum, fee, total, pay, comment, status, manual,
      is_new, log)
  values (okat.next_num(k.id), okat.today(), k.id, 'x' || coalesce(nullif(dg, ''), gen_random_uuid()::text),
    okat.need(a ->> 'name', 40, 'Напишите имя клиента'), tel, pid, it, s, f, s + f, a ->> 'pay', okat.txt(a ->> 'note', 140), 'confirmed', true,
    false, jsonb_build_array(jsonb_build_array('request', okat.hm()), jsonb_build_array('confirmed', okat.hm()))) returning * into o;
  return jsonb_build_object('id', o.id, 'num', o.num);
end $$;

create function okat.w_reply(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare r okat.reviews; t text := okat.txt(a ->> 'text', 300);
begin
  select * into r from okat.reviews where id = (a ->> 'id')::uuid;
  if not found then perform okat.fail('Отзыв не найден'); end if;
  perform okat.must_own(uid, r.kitchen_id);
  update okat.reviews set reply = t where id = r.id;
  if t <> '' then
    perform okat.tell_user(r.client_id, 'chat', 'Кухня ответила на отзыв', (select name from okat.kitchens where id = r.kitchen_id), r.order_id);
  end if;
end $$;

-- ================= владелец платформы =================
create function okat.w_claim(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ begin
  delete from okat.settings where key = 'owner_code' and value = encode(sha256(convert_to(coalesce(a ->> 'code', ''), 'UTF8')), 'hex');
  if not found then perform okat.fail('Ссылка владельца уже использована или неверна'); end if;
  update okat.profiles set is_admin = true where id = uid;
  update okat.kitchens set status = 'active' where owner = uid and status = 'pending';
end $$;
create function okat.must_admin(uid uuid) returns void language plpgsql stable set search_path = '' as
$$ begin
  if not exists (select 1 from okat.profiles where id = uid and is_admin) then perform okat.fail('Недостаточно прав'); end if;
end $$;
create function okat.r_admin(uid uuid) returns jsonb language plpgsql stable set search_path = '' as
$$ begin
  perform okat.must_admin(uid);
  return jsonb_build_object(
    'kitchens', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'type', k.type, 'addr', k.addr, 'phone', k.phone,
        'status', k.status, 'owner', p.name, 'orders', (select count(*) from okat.orders o where o.kitchen_id = k.id and o.day > okat.today() - 30
          and o.status not in ('request', 'rejected', 'cancelled'))) order by k.status <> 'pending', k.created_at desc), '[]')
      from okat.kitchens k join okat.profiles p on p.id = k.owner),
    'people', (select count(*) from okat.profiles),
    'today', (select count(*) from okat.orders where day = okat.today() and okat.is_active(status)));
end $$;
create function okat.w_kitchen_status(uid uuid, a jsonb) returns void language plpgsql set search_path = '' as
$$ declare k okat.kitchens; s text := a ->> 'status';
begin
  perform okat.must_admin(uid);
  if s is null or s not in ('active', 'blocked') then perform okat.fail('Неверный статус'); end if;
  update okat.kitchens set status = s where id = (a ->> 'id')::uuid returning * into k;
  if not found then perform okat.fail('Заведение не найдено'); end if;
  perform okat.tell_kitchen(k.id, case when s = 'active' then 'check' else 'x' end,
    case when s = 'active' then 'Заведение подтверждено' else 'Заведение скрыто' end,
    case when s = 'active' then 'Теперь его видят клиенты' else 'Свяжитесь с администратором Okat' end, null);
end $$;

-- ================= вход =================
create function okat.api(action text, a jsonb) returns jsonb language plpgsql security definer set search_path = '' as
$$ declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Войдите в аккаунт' using errcode = '28000'; end if;
  if not exists (select 1 from okat.profiles where id = uid) then raise exception 'Войдите в аккаунт' using errcode = '28000'; end if;
  a := coalesce(a, '{}');
  case action
    when 'catalog' then return okat.r_catalog(uid);
    when 'live' then return okat.r_live(uid);
    when 'history' then return okat.r_history(uid, a);
    when 'profile' then perform okat.w_profile(uid, a);
    when 'point_add' then return okat.w_point_add(uid, a);
    when 'point_del' then perform okat.w_point_del(uid, a);
    when 'submit' then return okat.w_submit(uid, a);
    when 'edit' then perform okat.w_edit(uid, a);
    when 'change' then perform okat.w_change(uid, a);
    when 'cancel' then perform okat.w_cancel(uid, a);
    when 'receipt' then perform okat.w_receipt(uid, a);
    when 'review' then perform okat.w_review(uid, a);
    when 'notes_read' then perform okat.w_notes_read(uid, a);
    when 'kitchen_new' then return okat.w_kitchen_new(uid, a);
    when 'kitchen_save' then perform okat.w_kitchen_save(uid, a);
    when 'dish' then perform okat.w_dish(uid, a);
    when 'menu' then perform okat.w_menu(uid, a);
    when 'status' then perform okat.w_status(uid, a);
    when 'paid' then perform okat.w_paid(uid, a);
    when 'check' then return okat.w_check(uid, a);
    when 'answer' then perform okat.w_answer(uid, a);
    when 'refund' then perform okat.w_refund(uid, a);
    when 'manual' then return okat.w_manual(uid, a);
    when 'reply' then perform okat.w_reply(uid, a);
    when 'claim' then perform okat.w_claim(uid, a);
    when 'admin' then return okat.r_admin(uid);
    when 'kitchen_status' then perform okat.w_kitchen_status(uid, a);
    else perform okat.fail('Неизвестное действие');
  end case;
  return '{}';
end $$;

-- для Edge Function account: регистрация и сброс пароля
create function okat.service(action text, a jsonb) returns jsonb language plpgsql security definer set search_path = '' as
$$ declare n int; lim int := 40;
begin
  case action
    when 'throttle' then
      delete from okat.hits where at < now() - interval '1 hour';
      select count(*) into n from okat.hits where key = a ->> 'key';
      if n >= coalesce((a ->> 'max')::int, lim) then return '{"ok":false}'; end if;
      insert into okat.hits (key) values (a ->> 'key');
      return '{"ok":true}';
    when 'register' then
      insert into okat.profiles (id, name, phone) values ((a ->> 'uid')::uuid, okat.need(a ->> 'name', 40, 'Напишите имя'), okat.tel(a ->> 'phone'));
    when 'admin' then
      return jsonb_build_object('ok', exists (select 1 from okat.profiles where id = (a ->> 'uid')::uuid and is_admin));
    when 'find' then
      return jsonb_build_object('uid', (select id from okat.profiles where phone = a ->> 'phone' and not is_admin));
    else perform okat.fail('Неизвестное действие');
  end case;
  return '{}';
end $$;

create function public.okat_api(action text, args jsonb default '{}') returns jsonb language sql security invoker set search_path = '' as
$$ select okat.api(action, args) $$;
create function public.okat_service(action text, args jsonb default '{}') returns jsonb language sql security invoker set search_path = '' as
$$ select okat.service(action, args) $$;

-- права: по умолчанию функции доступны всем, поэтому сначала закрываем всё
revoke execute on all functions in schema okat from public, anon, authenticated, service_role;
revoke execute on function public.okat_api(text, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.okat_service(text, jsonb) from public, anon, authenticated, service_role;
grant usage on schema okat to authenticated, service_role;
grant execute on function okat.api(text, jsonb), public.okat_api(text, jsonb) to authenticated;
grant execute on function okat.service(text, jsonb), public.okat_service(text, jsonb) to service_role;

-- ================= сигналы об изменениях =================
create function okat.t_order() returns trigger language plpgsql security definer set search_path = '' as
$$ begin
  perform okat.ping('k-' || new.kitchen_id);
  if new.client_id is not null then perform okat.ping('u-' || new.client_id); end if;
  return null;
end $$;
create trigger ping_order after insert or update on okat.orders for each row execute function okat.t_order();
create function okat.t_catalog() returns trigger language plpgsql security definer set search_path = '' as
$$ begin perform okat.ping('all'); return null; end $$;
create trigger ping_kitchens after insert or update on okat.kitchens for each statement execute function okat.t_catalog();
create trigger ping_menus after insert or update or delete on okat.menus for each statement execute function okat.t_catalog();
create trigger ping_dishes after insert or update on okat.dishes for each statement execute function okat.t_catalog();
create trigger ping_reviews after insert or update on okat.reviews for each statement execute function okat.t_catalog();
create trigger ping_points after insert or update on okat.points for each statement execute function okat.t_catalog();
revoke execute on function okat.t_order(), okat.t_catalog() from public, anon, authenticated, service_role;

-- проверки для политик ниже; работают только с текущим пользователем
create function okat.can_listen(topic text) returns boolean language sql stable security definer set search_path = '' as
$$ select topic = 'all' or topic = 'u-' || auth.uid()
   or exists (select 1 from okat.kitchens where owner = auth.uid() and topic = 'k-' || id) $$;
create function okat.can_see_receipt(path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from okat.orders o join okat.kitchens k on k.id = o.kitchen_id
   where k.owner = auth.uid() and o.receipts @> jsonb_build_array(jsonb_build_object('img', path))) $$;
create function okat.has_kitchen() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from okat.kitchens where owner = auth.uid()) $$;
revoke execute on function okat.can_listen(text), okat.can_see_receipt(text), okat.has_kitchen() from public, anon, service_role;
grant execute on function okat.can_listen(text), okat.can_see_receipt(text), okat.has_kitchen() to authenticated;
create index on okat.orders using gin (receipts jsonb_path_ops);

create policy okat_listen on realtime.messages for select to authenticated using (okat.can_listen((select realtime.topic())));

-- ================= файлы =================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('receipts', 'receipts', false, 2097152, '{image/jpeg}'),
  ('photos', 'photos', true, 1048576, '{image/jpeg}');
-- чек кладёт клиент в свою папку; видит он сам и кухня, которой этот чек отправлен
create policy okat_receipts_add on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy okat_receipts_see on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = (select auth.uid())::text or okat.can_see_receipt(name)));
create policy okat_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select okat.has_kitchen()));
