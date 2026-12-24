-- =====================================================================
-- LATINO CHAT ROOM · Esquema inicial de Supabase (PostgreSQL 15+)
-- Ejecuta este archivo en: Supabase Dashboard > SQL Editor > New query
-- Después ejecuta supabase/seed.sql para cargar catálogos.
-- Requisitos: Auth > Providers > "Anonymous sign-ins" activado (o tu método de login).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type room_mode as enum ('multi_audio', 'multi_camera', 'vertical_live');
exception when duplicate_object then null; end $$;

do $$ begin
  create type room_role as enum ('host', 'moderator', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type report_reason as enum ('adult_content', 'harassment', 'spam', 'impersonation', 'scam', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type vip_tier as enum ('none', 'vip1', 'vip2', 'vip3', 'svip1', 'svip2', 'svip3');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Perfiles y billetera
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text not null check (char_length(display_name) between 2 and 24),
  handle             text not null unique,
  avatar_url         text not null default '',
  bio                text not null default '' check (char_length(bio) <= 140),
  country            text not null default 'MX' check (char_length(country) = 2),
  language           text not null default 'es',
  gender             text not null default 'other' check (gender in ('male', 'female', 'other')),
  level              int  not null default 1 check (level between 1 and 100),
  xp                 bigint not null default 0,
  vip_tier           vip_tier not null default 'none',
  vip_expires_at     timestamptz,
  frame_id           text not null default 'gold',
  entrance_effect_id text not null default 'none',
  followers_count    int not null default 0,
  following_count    int not null default 0,
  couple_user_id     uuid references public.profiles (id) on delete set null,
  family_id          uuid,
  agency_id          uuid,
  push_token         text,
  is_banned          boolean not null default false,
  created_at         timestamptz not null default now()
);
create index if not exists profiles_display_name_idx on public.profiles using gin (to_tsvector('simple', display_name));
create index if not exists profiles_handle_idx on public.profiles (handle);

create table if not exists public.wallets (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  coins           bigint not null default 500 check (coins >= 0),
  diamonds        bigint not null default 0 check (diamonds >= 0),
  total_recharged bigint not null default 0,
  updated_at      timestamptz not null default now()
);

create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (type in ('recharge', 'gift_sent', 'gift_received', 'vip', 'mission', 'exchange', 'store')),
  amount      bigint not null,
  currency    text not null check (currency in ('coins', 'diamonds')),
  description text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists transactions_user_idx on public.transactions (user_id, created_at desc);

-- Crea la billetera automáticamente al crear el perfil.
create or replace function public.handle_new_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.wallets (user_id) values (new.id) on conflict do nothing;
  insert into public.daily_chest (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Salas
-- ---------------------------------------------------------------------
create table if not exists public.rooms (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(title) between 1 and 40),
  cover_url          text not null default '',
  mode               room_mode not null default 'multi_audio',
  host_id            uuid not null,
  country            text not null default 'MX',
  tags               text[] not null default '{}',
  viewer_count       int not null default 0,
  is_locked          boolean not null default false,
  is_pk_active       boolean not null default false,
  announcement       text not null default '' check (char_length(announcement) <= 200),
  seat_count         int not null default 10,
  is_closed          boolean not null default false,
  allow_screen_share boolean not null default true,
  created_at         timestamptz not null default now(),
  constraint rooms_host_id_fkey foreign key (host_id) references public.profiles (id) on delete cascade,
  constraint rooms_seat_count_chk check (
    (mode = 'multi_audio'   and seat_count in (5, 10, 15, 20)) or
    (mode = 'multi_camera'  and seat_count in (4, 8, 12, 15)) or
    (mode = 'vertical_live' and seat_count = 1)
  )
);
create index if not exists rooms_active_idx on public.rooms (is_closed, viewer_count desc);
create index if not exists rooms_host_idx on public.rooms (host_id);
create index if not exists rooms_mode_idx on public.rooms (mode) where not is_closed;

create table if not exists public.room_members (
  room_id   uuid not null references public.rooms (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      room_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_members_user_idx on public.room_members (user_id);

create table if not exists public.room_seats (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  seat_index int  not null check (seat_index between 0 and 19),
  user_id    uuid references public.profiles (id) on delete set null,
  is_locked  boolean not null default false,
  is_muted   boolean not null default false,
  mic_on     boolean not null default false,
  camera_on  boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (room_id, seat_index)
);
create unique index if not exists room_seats_one_seat_per_user on public.room_seats (room_id, user_id) where user_id is not null;

create table if not exists public.room_bans (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  banned_by  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete set null,
  kind       text not null default 'text' check (kind in ('text', 'gift', 'system', 'join', 'pk', 'moderation')),
  text       text not null check (char_length(text) between 1 and 300),
  language   text not null default 'es',
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_idx on public.chat_messages (room_id, created_at desc);

create table if not exists public.pk_battles (
  id          uuid primary key default gen_random_uuid(),
  room_a      uuid not null references public.rooms (id) on delete cascade,
  room_b      uuid not null references public.rooms (id) on delete cascade,
  score_a     bigint not null default 0,
  score_b     bigint not null default 0,
  started_at  timestamptz not null default now(),
  ends_at     timestamptz not null,
  winner      text check (winner in ('a', 'b', 'draw')),
  punishment  text
);
create index if not exists pk_battles_rooms_idx on public.pk_battles (room_a, room_b, started_at desc);

-- Helpers de rol (security definer para usarlos dentro de las políticas RLS sin recursión).
create or replace function public.is_room_host(p_room_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rooms r where r.id = p_room_id and r.host_id = auth.uid());
$$;

create or replace function public.is_room_staff(p_room_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_room_host(p_room_id) or exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid() and m.role in ('host', 'moderator')
  );
$$;

create or replace function public.is_banned_from_room(p_room_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_bans b where b.room_id = p_room_id and b.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Regalos, VIP y tienda
-- ---------------------------------------------------------------------
create table if not exists public.gifts (
  id        text primary key,
  name      text not null,
  emoji     text not null,
  price     int  not null check (price > 0),
  category  text not null check (category in ('popular', 'comida', 'navidad', 'lujo', 'pais', 'vip', 'pk')),
  animation text not null check (animation in ('float', 'burst', 'fullscreen', 'sleigh', 'rain', 'spin', 'bounce', 'heartbeat')),
  vip_only  vip_tier,
  is_active boolean not null default true
);

create table if not exists public.gift_transactions (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid references public.rooms (id) on delete set null,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  gift_id     text not null references public.gifts (id),
  count       int  not null check (count between 1 and 9999),
  total_coins bigint not null,
  created_at  timestamptz not null default now()
);
create index if not exists gift_tx_room_idx on public.gift_transactions (room_id, created_at desc);
create index if not exists gift_tx_sender_idx on public.gift_transactions (sender_id);
create index if not exists gift_tx_receiver_idx on public.gift_transactions (receiver_id);

create table if not exists public.vip_plans (
  tier          vip_tier primary key,
  name          text not null,
  price_coins   int not null,
  duration_days int not null
);

create table if not exists public.store_items (
  id            text primary key,
  name          text not null,
  kind          text not null check (kind in ('frame', 'entrance', 'bubble')),
  ref_id        text not null,
  price_coins   int  not null,
  duration_days int  not null,
  emoji         text not null default ''
);

create table if not exists public.user_items (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  item_id    text not null references public.store_items (id),
  expires_at timestamptz not null,
  primary key (user_id, item_id)
);

-- ---------------------------------------------------------------------
-- Misiones y arcón diario
-- ---------------------------------------------------------------------
create table if not exists public.daily_chest (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  streak          int  not null default 0 check (streak between 0 and 7),
  last_claim_date date
);

create table if not exists public.mission_progress (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  mission_id text not null,
  period     date not null default current_date,
  progress   int  not null default 0,
  claimed    boolean not null default false,
  primary key (user_id, mission_id, period)
);

-- Trigger de perfil (después de crear daily_chest).
drop trigger if exists on_profile_created on public.profiles;
create trigger on_profile_created after insert on public.profiles
  for each row execute function public.handle_new_profile();

-- ---------------------------------------------------------------------
-- Moderación: reportes y bloqueos
-- ---------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason      report_reason not null,
  detail      text not null default '' check (char_length(detail) <= 500),
  room_id     uuid references public.rooms (id) on delete set null,
  message_id  text,
  status      text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at  timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_id),
  constraint reports_other_needs_detail check (reason <> 'other' or char_length(detail) >= 10)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_reported_idx on public.reports (reported_id);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- ---------------------------------------------------------------------
-- Social: seguidores, momentos, mensajes, CP
-- ---------------------------------------------------------------------
create table if not exists public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);

create or replace function public.update_follow_counts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
  elsif tg_op = 'DELETE' then
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.profiles set followers_count = greatest(0, followers_count - 1) where id = old.following_id;
  end if;
  return null;
end $$;
drop trigger if exists follows_count_trg on public.follows;
create trigger follows_count_trg after insert or delete on public.follows
  for each row execute function public.update_follow_counts();

create table if not exists public.moments (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles (id) on delete cascade,
  text        text not null default '' check (char_length(text) <= 500),
  image_url   text,
  likes_count int not null default 0,
  created_at  timestamptz not null default now(),
  constraint moments_not_empty check (char_length(text) > 0 or image_url is not null)
);
create index if not exists moments_created_idx on public.moments (created_at desc);
create index if not exists moments_author_idx on public.moments (author_id);

create table if not exists public.moment_likes (
  moment_id  uuid not null references public.moments (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (moment_id, user_id)
);

create or replace function public.update_moment_likes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.moments set likes_count = likes_count + 1 where id = new.moment_id;
  else
    update public.moments set likes_count = greatest(0, likes_count - 1) where id = old.moment_id;
  end if;
  return null;
end $$;
drop trigger if exists moment_likes_trg on public.moment_likes;
create trigger moment_likes_trg after insert or delete on public.moment_likes
  for each row execute function public.update_moment_likes();

create table if not exists public.moment_comments (
  id         uuid primary key default gen_random_uuid(),
  moment_id  uuid not null references public.moments (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists moment_comments_moment_idx on public.moment_comments (moment_id, created_at);

create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  last_message    text not null default '',
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.direct_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  text            text not null check (char_length(text) between 1 and 1000),
  created_at      timestamptz not null default now()
);
create index if not exists direct_messages_conv_idx on public.direct_messages (conversation_id, created_at);

create or replace function public.is_conversation_member(p_conversation_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members where conversation_id = p_conversation_id and user_id = auth.uid());
$$;

create or replace function public.touch_conversation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message = left(new.text, 120), last_message_at = new.created_at where id = new.conversation_id;
  return null;
end $$;
drop trigger if exists direct_messages_touch_trg on public.direct_messages;
create trigger direct_messages_touch_trg after insert on public.direct_messages
  for each row execute function public.touch_conversation();

create table if not exists public.couple_requests (
  id         uuid primary key default gen_random_uuid(),
  from_id    uuid not null references public.profiles (id) on delete cascade,
  to_id      uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  constraint couple_not_self check (from_id <> to_id)
);
create unique index if not exists couple_requests_pending_idx on public.couple_requests (from_id, to_id) where status = 'pending';

create table if not exists public.couples (
  user_a    uuid not null references public.profiles (id) on delete cascade,
  user_b    uuid not null references public.profiles (id) on delete cascade,
  intimacy  bigint not null default 0,
  level     int not null default 1,
  since     timestamptz not null default now(),
  primary key (user_a, user_b),
  constraint couples_order check (user_a < user_b)
);

-- ---------------------------------------------------------------------
-- Familias y agencias
-- ---------------------------------------------------------------------
create table if not exists public.families (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null unique check (char_length(name) between 3 and 20),
  badge               text not null default '🦁',
  description         text not null default '' check (char_length(description) <= 120),
  leader_id           uuid not null references public.profiles (id) on delete cascade,
  member_count        int not null default 0,
  max_members         int not null default 50,
  level               int not null default 1,
  weekly_contribution bigint not null default 0,
  created_at          timestamptz not null default now()
);

create table if not exists public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'member' check (role in ('leader', 'elder', 'member')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create unique index if not exists family_members_one_family on public.family_members (user_id);

create or replace function public.update_family_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.families set member_count = member_count + 1 where id = new.family_id;
    update public.profiles set family_id = new.family_id where id = new.user_id;
  else
    update public.families set member_count = greatest(0, member_count - 1) where id = old.family_id;
    update public.profiles set family_id = null where id = old.user_id;
  end if;
  return null;
end $$;
drop trigger if exists family_members_count_trg on public.family_members;
create trigger family_members_count_trg after insert or delete on public.family_members
  for each row execute function public.update_family_count();

alter table public.profiles drop constraint if exists profiles_family_fk;
alter table public.profiles add constraint profiles_family_fk foreign key (family_id) references public.families (id) on delete set null;

create table if not exists public.agencies (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  logo            text not null default '⭐',
  country         text not null default 'MX',
  host_count      int not null default 0,
  commission_rate numeric(4, 3) not null default 0.1 check (commission_rate between 0 and 0.5),
  description     text not null default '',
  owner_id        uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

alter table public.profiles drop constraint if exists profiles_agency_fk;
alter table public.profiles add constraint profiles_agency_fk foreign key (agency_id) references public.agencies (id) on delete set null;

create table if not exists public.agency_applications (
  id         uuid primary key default gen_random_uuid(),
  agency_id  uuid not null references public.agencies (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  message    text not null default '' check (char_length(message) <= 300),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create unique index if not exists agency_applications_pending_idx on public.agency_applications (user_id) where status = 'pending';

-- ---------------------------------------------------------------------
-- Notificaciones
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('follow', 'gift', 'like', 'comment', 'system', 'invite', 'couple')),
  title      text not null,
  body       text not null default '',
  actor_id   uuid references public.profiles (id) on delete set null,
  link       text,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- =====================================================================
-- RPC (funciones atómicas de economía y consultas)
-- =====================================================================

-- Enviar regalo: descuenta monedas, acredita diamantes (70%) y registra todo.
create or replace function public.send_gift(p_room_id uuid, p_receiver_id uuid, p_gift_id text, p_count int)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sender uuid := auth.uid();
  v_gift public.gifts;
  v_total bigint;
  v_tier vip_tier;
  v_tx uuid;
begin
  if v_sender is null then raise exception 'not_authenticated'; end if;
  if p_count < 1 or p_count > 9999 then raise exception 'invalid_count'; end if;
  if v_sender = p_receiver_id then raise exception 'cannot_gift_self'; end if;

  select * into v_gift from public.gifts where id = p_gift_id and is_active;
  if not found then raise exception 'gift_not_found'; end if;

  if v_gift.vip_only is not null then
    select vip_tier into v_tier from public.profiles where id = v_sender;
    if v_tier < v_gift.vip_only then raise exception 'vip_required'; end if;
  end if;

  v_total := v_gift.price::bigint * p_count;

  update public.wallets set coins = coins - v_total, updated_at = now()
   where user_id = v_sender and coins >= v_total;
  if not found then raise exception 'insufficient_coins'; end if;

  update public.wallets set diamonds = diamonds + floor(v_total * 0.7), updated_at = now()
   where user_id = p_receiver_id;

  insert into public.gift_transactions (room_id, sender_id, receiver_id, gift_id, count, total_coins)
  values (p_room_id, v_sender, p_receiver_id, p_gift_id, p_count, v_total)
  returning id into v_tx;

  insert into public.transactions (user_id, type, amount, currency, description) values
    (v_sender, 'gift_sent', -v_total, 'coins', v_gift.emoji || ' ' || v_gift.name || ' x' || p_count),
    (p_receiver_id, 'gift_received', floor(v_total * 0.7), 'diamonds', v_gift.emoji || ' ' || v_gift.name || ' x' || p_count);

  insert into public.notifications (user_id, kind, title, body, actor_id)
  values (p_receiver_id, 'gift', 'Regalo recibido', v_gift.emoji || ' ' || v_gift.name || ' x' || p_count, v_sender);

  -- Experiencia: 1 XP por moneda; sube de nivel cada 1000 XP (máx. 100).
  update public.profiles set xp = xp + v_total, level = least(100, 1 + ((xp + v_total) / 1000)::int) where id = v_sender;

  -- Intimidad de pareja.
  update public.couples set intimacy = intimacy + v_total
   where (user_a = least(v_sender, p_receiver_id) and user_b = greatest(v_sender, p_receiver_id));

  return v_tx;
end $$;

create or replace function public.purchase_vip(p_tier vip_tier)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_plan public.vip_plans;
  v_expires timestamptz;
begin
  select * into v_plan from public.vip_plans where tier = p_tier;
  if not found then raise exception 'plan_not_found'; end if;

  update public.wallets set coins = coins - v_plan.price_coins, updated_at = now()
   where user_id = v_user and coins >= v_plan.price_coins;
  if not found then raise exception 'insufficient_coins'; end if;

  update public.profiles
     set vip_tier = p_tier,
         vip_expires_at = greatest(coalesce(vip_expires_at, now()), now()) + make_interval(days => v_plan.duration_days)
   where id = v_user
   returning vip_expires_at into v_expires;

  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'vip', -v_plan.price_coins, 'coins', v_plan.name);
  return v_expires;
end $$;

create or replace function public.purchase_store_item(p_item_id text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_item public.store_items;
  v_expires timestamptz;
begin
  select * into v_item from public.store_items where id = p_item_id;
  if not found then raise exception 'item_not_found'; end if;

  update public.wallets set coins = coins - v_item.price_coins, updated_at = now()
   where user_id = v_user and coins >= v_item.price_coins;
  if not found then raise exception 'insufficient_coins'; end if;

  insert into public.user_items (user_id, item_id, expires_at)
  values (v_user, p_item_id, now() + make_interval(days => v_item.duration_days))
  on conflict (user_id, item_id) do update set expires_at = greatest(public.user_items.expires_at, now()) + make_interval(days => v_item.duration_days)
  returning expires_at into v_expires;

  if v_item.kind = 'frame' then
    update public.profiles set frame_id = v_item.ref_id where id = v_user;
  elsif v_item.kind = 'entrance' then
    update public.profiles set entrance_effect_id = v_item.ref_id where id = v_user;
  end if;

  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'store', -v_item.price_coins, 'coins', v_item.name);
  return v_expires;
end $$;

create or replace function public.claim_daily_chest()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_chest public.daily_chest;
  v_rewards int[] := array[10, 15, 20, 30, 40, 60, 120];
  v_streak int;
  v_reward int;
begin
  select * into v_chest from public.daily_chest where user_id = v_user for update;
  if not found then
    insert into public.daily_chest (user_id) values (v_user) returning * into v_chest;
  end if;
  if v_chest.last_claim_date = current_date then raise exception 'already_claimed'; end if;

  v_streak := case when v_chest.last_claim_date = current_date - 1 then (v_chest.streak % 7) + 1 else 1 end;
  v_reward := v_rewards[v_streak];

  update public.daily_chest set streak = v_streak, last_claim_date = current_date where user_id = v_user;
  update public.wallets set coins = coins + v_reward, updated_at = now() where user_id = v_user;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'mission', v_reward, 'coins', 'Arcón diario día ' || v_streak);
  return v_reward;
end $$;

create or replace function public.room_top_donors(p_room_id uuid, p_limit int default 20)
returns table (user_id uuid, display_name text, avatar_url text, level int, vip_tier vip_tier, frame_id text, country text, total_coins bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.avatar_url, p.level, p.vip_tier, p.frame_id, p.country, sum(g.total_coins)::bigint
    from public.gift_transactions g
    join public.profiles p on p.id = g.sender_id
   where g.room_id = p_room_id
   group by p.id
   order by 8 desc
   limit least(p_limit, 100);
$$;

create or replace function public.get_or_create_conversation(p_peer_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_conv uuid;
begin
  if v_me is null or v_me = p_peer_id then raise exception 'invalid_peer'; end if;
  if public.is_blocked_between(v_me, p_peer_id) then raise exception 'blocked'; end if;

  select a.conversation_id into v_conv
    from public.conversation_members a
    join public.conversation_members b on b.conversation_id = a.conversation_id and b.user_id = p_peer_id
   where a.user_id = v_me
   limit 1;

  if v_conv is null then
    insert into public.conversations default values returning id into v_conv;
    insert into public.conversation_members (conversation_id, user_id) values (v_conv, v_me), (v_conv, p_peer_id);
  end if;
  return v_conv;
end $$;

create or replace function public.my_conversations()
returns table (id uuid, peer json, last_message text, last_message_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  select c.id,
         json_build_object('id', p.id, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
                           'level', p.level, 'vip_tier', p.vip_tier, 'frame_id', p.frame_id, 'country', p.country),
         c.last_message,
         c.last_message_at,
         (select count(*) from public.direct_messages d
           where d.conversation_id = c.id and d.sender_id <> auth.uid() and d.created_at > me.last_read_at)
    from public.conversation_members me
    join public.conversations c on c.id = me.conversation_id
    join public.conversation_members other on other.conversation_id = c.id and other.user_id <> auth.uid()
    join public.profiles p on p.id = other.user_id
   where me.user_id = auth.uid()
     and not public.is_blocked_between(auth.uid(), p.id)
   order by c.last_message_at desc;
$$;

create or replace function public.accept_couple_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_req public.couple_requests;
begin
  select * into v_req from public.couple_requests where id = p_request_id and to_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'request_not_found'; end if;
  if exists (select 1 from public.profiles where id in (v_req.from_id, v_req.to_id) and couple_user_id is not null) then
    raise exception 'already_in_couple';
  end if;
  update public.couple_requests set status = 'accepted' where id = p_request_id;
  insert into public.couples (user_a, user_b) values (least(v_req.from_id, v_req.to_id), greatest(v_req.from_id, v_req.to_id));
  update public.profiles set couple_user_id = v_req.to_id where id = v_req.from_id;
  update public.profiles set couple_user_id = v_req.from_id where id = v_req.to_id;
end $$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles             enable row level security;
alter table public.wallets              enable row level security;
alter table public.transactions         enable row level security;
alter table public.rooms                enable row level security;
alter table public.room_members         enable row level security;
alter table public.room_seats           enable row level security;
alter table public.room_bans            enable row level security;
alter table public.chat_messages        enable row level security;
alter table public.pk_battles           enable row level security;
alter table public.gifts                enable row level security;
alter table public.gift_transactions    enable row level security;
alter table public.vip_plans            enable row level security;
alter table public.store_items          enable row level security;
alter table public.user_items           enable row level security;
alter table public.daily_chest          enable row level security;
alter table public.mission_progress     enable row level security;
alter table public.reports              enable row level security;
alter table public.blocks               enable row level security;
alter table public.follows              enable row level security;
alter table public.moments              enable row level security;
alter table public.moment_likes         enable row level security;
alter table public.moment_comments      enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.direct_messages      enable row level security;
alter table public.couple_requests      enable row level security;
alter table public.couples              enable row level security;
alter table public.families             enable row level security;
alter table public.family_members       enable row level security;
alter table public.agencies             enable row level security;
alter table public.agency_applications  enable row level security;
alter table public.notifications        enable row level security;

-- Perfiles: lectura pública para usuarios autenticados; cada uno edita el suyo.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Columnas protegidas: nivel, VIP, contadores y baneo solo cambian vía RPC/servidor.
revoke update on public.profiles from authenticated;
grant update (display_name, handle, avatar_url, bio, country, language, gender, frame_id, entrance_effect_id, push_token)
  on public.profiles to authenticated;

-- Billetera y movimientos: solo lectura del propio usuario (escrituras vía RPC security definer).
drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets for select to authenticated using (user_id = auth.uid());
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions for select to authenticated using (user_id = auth.uid());

-- Salas.
drop policy if exists "rooms_select" on public.rooms;
create policy "rooms_select" on public.rooms for select to authenticated using (true);
drop policy if exists "rooms_insert_host" on public.rooms;
create policy "rooms_insert_host" on public.rooms for insert to authenticated with check (host_id = auth.uid());
drop policy if exists "rooms_update_staff" on public.rooms;
create policy "rooms_update_staff" on public.rooms for update to authenticated using (public.is_room_staff(id)) with check (public.is_room_staff(id));
drop policy if exists "rooms_delete_host" on public.rooms;
create policy "rooms_delete_host" on public.rooms for delete to authenticated using (host_id = auth.uid());

drop policy if exists "room_members_select" on public.room_members;
create policy "room_members_select" on public.room_members for select to authenticated using (true);
drop policy if exists "room_members_insert" on public.room_members;
create policy "room_members_insert" on public.room_members for insert to authenticated
  with check ((user_id = auth.uid() and role = 'member' and not public.is_banned_from_room(room_id)) or public.is_room_host(room_id));
drop policy if exists "room_members_update_host" on public.room_members;
create policy "room_members_update_host" on public.room_members for update to authenticated using (public.is_room_host(room_id));
drop policy if exists "room_members_delete" on public.room_members;
create policy "room_members_delete" on public.room_members for delete to authenticated using (user_id = auth.uid() or public.is_room_staff(room_id));

-- Asientos: cualquiera puede ocupar/dejar su propio asiento; el staff gestiona todos.
drop policy if exists "room_seats_select" on public.room_seats;
create policy "room_seats_select" on public.room_seats for select to authenticated using (true);
drop policy if exists "room_seats_insert" on public.room_seats;
create policy "room_seats_insert" on public.room_seats for insert to authenticated
  with check (public.is_room_staff(room_id) or ((user_id = auth.uid() or user_id is null) and not is_locked and not public.is_banned_from_room(room_id)));
drop policy if exists "room_seats_update" on public.room_seats;
create policy "room_seats_update" on public.room_seats for update to authenticated
  using (public.is_room_staff(room_id) or user_id = auth.uid() or (user_id is null and not is_locked))
  with check (public.is_room_staff(room_id) or user_id = auth.uid() or user_id is null);

drop policy if exists "room_bans_select" on public.room_bans;
create policy "room_bans_select" on public.room_bans for select to authenticated using (true);
drop policy if exists "room_bans_staff" on public.room_bans;
create policy "room_bans_staff" on public.room_bans for all to authenticated using (public.is_room_staff(room_id)) with check (public.is_room_staff(room_id));

-- Chat de sala.
drop policy if exists "chat_select" on public.chat_messages;
create policy "chat_select" on public.chat_messages for select to authenticated using (true);
drop policy if exists "chat_insert_own" on public.chat_messages;
create policy "chat_insert_own" on public.chat_messages for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned_from_room(room_id));
drop policy if exists "chat_delete_staff" on public.chat_messages;
create policy "chat_delete_staff" on public.chat_messages for delete to authenticated using (public.is_room_staff(room_id) or user_id = auth.uid());

drop policy if exists "pk_select" on public.pk_battles;
create policy "pk_select" on public.pk_battles for select to authenticated using (true);
drop policy if exists "pk_host_write" on public.pk_battles;
create policy "pk_host_write" on public.pk_battles for all to authenticated using (public.is_room_host(room_a)) with check (public.is_room_host(room_a));

-- Catálogos de solo lectura.
drop policy if exists "gifts_select" on public.gifts;
create policy "gifts_select" on public.gifts for select to authenticated using (true);
drop policy if exists "vip_plans_select" on public.vip_plans;
create policy "vip_plans_select" on public.vip_plans for select to authenticated using (true);
drop policy if exists "store_items_select" on public.store_items;
create policy "store_items_select" on public.store_items for select to authenticated using (true);

drop policy if exists "gift_tx_select_party" on public.gift_transactions;
create policy "gift_tx_select_party" on public.gift_transactions for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
drop policy if exists "user_items_select_own" on public.user_items;
create policy "user_items_select_own" on public.user_items for select to authenticated using (user_id = auth.uid());
drop policy if exists "daily_chest_select_own" on public.daily_chest;
create policy "daily_chest_select_own" on public.daily_chest for select to authenticated using (user_id = auth.uid());
drop policy if exists "mission_progress_own" on public.mission_progress;
create policy "mission_progress_own" on public.mission_progress for select to authenticated using (user_id = auth.uid());

-- Reportes: el denunciante crea y ve los suyos; la revisión se hace con service_role.
drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own" on public.reports for select to authenticated using (reporter_id = auth.uid());

drop policy if exists "blocks_own" on public.blocks;
create policy "blocks_own" on public.blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

drop policy if exists "follows_select" on public.follows;
create policy "follows_select" on public.follows for select to authenticated using (true);
drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and not public.is_blocked_between(follower_id, following_id));
drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own" on public.follows for delete to authenticated using (follower_id = auth.uid());

-- Momentos: se ocultan los de usuarios bloqueados.
drop policy if exists "moments_select" on public.moments;
create policy "moments_select" on public.moments for select to authenticated using (not public.is_blocked_between(auth.uid(), author_id));
drop policy if exists "moments_insert_own" on public.moments;
create policy "moments_insert_own" on public.moments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "moments_delete_own" on public.moments;
create policy "moments_delete_own" on public.moments for delete to authenticated using (author_id = auth.uid());

drop policy if exists "moment_likes_select" on public.moment_likes;
create policy "moment_likes_select" on public.moment_likes for select to authenticated using (true);
drop policy if exists "moment_likes_own" on public.moment_likes;
create policy "moment_likes_own" on public.moment_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "moment_likes_delete_own" on public.moment_likes;
create policy "moment_likes_delete_own" on public.moment_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "moment_comments_select" on public.moment_comments;
create policy "moment_comments_select" on public.moment_comments for select to authenticated using (not public.is_blocked_between(auth.uid(), author_id));
drop policy if exists "moment_comments_insert_own" on public.moment_comments;
create policy "moment_comments_insert_own" on public.moment_comments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "moment_comments_delete_own" on public.moment_comments;
create policy "moment_comments_delete_own" on public.moment_comments for delete to authenticated using (author_id = auth.uid());

-- Mensajes directos: solo miembros de la conversación y sin bloqueo.
drop policy if exists "conversations_member" on public.conversations;
create policy "conversations_member" on public.conversations for select to authenticated using (public.is_conversation_member(id));
drop policy if exists "conversation_members_select" on public.conversation_members;
create policy "conversation_members_select" on public.conversation_members for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "conversation_members_update_own" on public.conversation_members;
create policy "conversation_members_update_own" on public.conversation_members for update to authenticated using (user_id = auth.uid());
drop policy if exists "dm_select" on public.direct_messages;
create policy "dm_select" on public.direct_messages for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "dm_insert" on public.direct_messages;
create policy "dm_insert" on public.direct_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id)
    and not exists (
      select 1 from public.conversation_members o
       where o.conversation_id = direct_messages.conversation_id and o.user_id <> auth.uid()
         and public.is_blocked_between(auth.uid(), o.user_id)
    )
  );

-- CP.
drop policy if exists "couple_requests_select" on public.couple_requests;
create policy "couple_requests_select" on public.couple_requests for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());
drop policy if exists "couple_requests_insert" on public.couple_requests;
create policy "couple_requests_insert" on public.couple_requests for insert to authenticated
  with check (from_id = auth.uid() and not public.is_blocked_between(from_id, to_id));
drop policy if exists "couple_requests_update_target" on public.couple_requests;
create policy "couple_requests_update_target" on public.couple_requests for update to authenticated using (to_id = auth.uid());
drop policy if exists "couples_select" on public.couples;
create policy "couples_select" on public.couples for select to authenticated using (true);
drop policy if exists "couples_delete_member" on public.couples;
create policy "couples_delete_member" on public.couples for delete to authenticated using (user_a = auth.uid() or user_b = auth.uid());

-- Familias.
drop policy if exists "families_select" on public.families;
create policy "families_select" on public.families for select to authenticated using (true);
drop policy if exists "families_insert_leader" on public.families;
create policy "families_insert_leader" on public.families for insert to authenticated with check (leader_id = auth.uid());
drop policy if exists "families_update_leader" on public.families;
create policy "families_update_leader" on public.families for update to authenticated using (leader_id = auth.uid());
drop policy if exists "family_members_select" on public.family_members;
create policy "family_members_select" on public.family_members for select to authenticated using (true);
drop policy if exists "family_members_join" on public.family_members;
create policy "family_members_join" on public.family_members for insert to authenticated
  with check (
    user_id = auth.uid()
    and (role = 'member' or exists (select 1 from public.families f where f.id = family_id and f.leader_id = auth.uid()))
    and exists (select 1 from public.families f where f.id = family_id and f.member_count < f.max_members)
  );
drop policy if exists "family_members_leave" on public.family_members;
create policy "family_members_leave" on public.family_members for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.families f where f.id = family_id and f.leader_id = auth.uid()));

-- Agencias.
drop policy if exists "agencies_select" on public.agencies;
create policy "agencies_select" on public.agencies for select to authenticated using (true);
drop policy if exists "agency_applications_insert_own" on public.agency_applications;
create policy "agency_applications_insert_own" on public.agency_applications for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "agency_applications_select" on public.agency_applications;
create policy "agency_applications_select" on public.agency_applications for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.agencies a where a.id = agency_id and a.owner_id = auth.uid()));
drop policy if exists "agency_applications_update_owner" on public.agency_applications;
create policy "agency_applications_update_owner" on public.agency_applications for update to authenticated
  using (exists (select 1 from public.agencies a where a.id = agency_id and a.owner_id = auth.uid()));

-- Notificaciones.
drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_own" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications for update to authenticated using (user_id = auth.uid());

-- Permisos de ejecución de RPC.
grant execute on function public.send_gift(uuid, uuid, text, int) to authenticated;
grant execute on function public.purchase_vip(vip_tier) to authenticated;
grant execute on function public.purchase_store_item(text) to authenticated;
grant execute on function public.claim_daily_chest() to authenticated;
grant execute on function public.room_top_donors(uuid, int) to authenticated;
grant execute on function public.get_or_create_conversation(uuid) to authenticated;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.accept_couple_request(uuid) to authenticated;

-- =====================================================================
-- Storage: bucket público para imágenes de Momentos y avatares
-- =====================================================================
insert into storage.buckets (id, name, public) values ('moments', 'moments', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;

drop policy if exists "media_read" on storage.objects;
create policy "media_read" on storage.objects for select using (bucket_id in ('moments', 'avatars'));
drop policy if exists "media_upload_own_folder" on storage.objects;
create policy "media_upload_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('moments', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media_delete_own" on storage.objects;
create policy "media_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('moments', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Realtime: cambios en tablas que la app escucha con postgres_changes
-- (las salas usan canales broadcast/presence, que no requieren publicación)
-- =====================================================================
do $$ begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.room_seats;
exception when duplicate_object then null; end $$;

-- =====================================================================
-- JUEGOS DE MESA EN LA SALA (Parchís, Dominó, UNO, Ajedrez)
-- Solo el anfitrión o un moderador puede activar un juego (RLS de rooms: rooms_update_staff).
-- El dinero de los juegos solo se mueve con estas RPC, que validan todo en el servidor.
-- =====================================================================
alter table public.rooms add column if not exists active_game text check (active_game in ('parchis', 'domino', 'uno', 'ajedrez'));
alter table public.rooms add column if not exists game_entries int[] not null default '{0,100,500,1000}';
alter table public.rooms add column if not exists game_state jsonb;

create table if not exists public.game_rules (
  game          text primary key,
  multiplier    numeric(4, 2) not null check (multiplier between 1 and 10),
  draw_refunds  boolean not null default false
);
insert into public.game_rules (game, multiplier, draw_refunds) values
  ('parchis', 3.5, false), ('domino', 1.9, false), ('uno', 3.5, false), ('ajedrez', 1.9, true)
on conflict (game) do update set multiplier = excluded.multiplier, draw_refunds = excluded.draw_refunds;

create table if not exists public.game_matches (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  room_id     uuid not null references public.rooms (id) on delete cascade,
  game        text not null references public.game_rules (game),
  entry       int  not null check (entry > 0),
  status      text not null default 'open' check (status in ('open', 'finished', 'forfeited', 'refunded', 'paid')),
  result      text check (result in ('win', 'lose', 'draw')),
  payout_due  int  not null default 0,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists game_matches_user_idx on public.game_matches (user_id, room_id, status, created_at desc);

-- Operaciones ya procesadas (idempotencia: el juego reintenta con el mismo id).
create table if not exists public.game_wallet_ops (
  op_id      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('debit', 'credit')),
  amount     int  not null,
  created_at timestamptz not null default now()
);

alter table public.game_rules      enable row level security;
alter table public.game_matches    enable row level security;
alter table public.game_wallet_ops enable row level security;
drop policy if exists "game_rules_select" on public.game_rules;
create policy "game_rules_select" on public.game_rules for select to authenticated using (true);
drop policy if exists "game_matches_own" on public.game_matches;
create policy "game_matches_own" on public.game_matches for select to authenticated using (user_id = auth.uid());

-- Cobra la entrada: el juego debe estar activo en la sala y la entrada debe estar en la lista del anfitrión.
create or replace function public.game_debit(p_op_id text, p_room_id uuid, p_game text, p_amount int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_room public.rooms;
  v_balance bigint;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.game_wallet_ops where op_id = p_op_id and user_id = v_user and kind = 'debit') then
    select coins into v_balance from public.wallets where user_id = v_user;
    return v_balance; -- reintento ya procesado
  end if;

  select * into v_room from public.rooms where id = p_room_id;
  if not found or v_room.is_closed then raise exception 'room_not_found'; end if;
  if v_room.active_game is distinct from p_game then raise exception 'game_not_active'; end if;
  if p_amount <= 0 or not (p_amount = any (v_room.game_entries)) then raise exception 'entry_not_allowed'; end if;
  if public.is_banned_from_room(p_room_id) then raise exception 'banned'; end if;

  update public.wallets set coins = coins - p_amount, updated_at = now()
   where user_id = v_user and coins >= p_amount
   returning coins into v_balance;
  if not found then raise exception 'insufficient_coins'; end if;

  -- Empezar otra partida pagada hace perder la anterior sin terminar.
  update public.game_matches set status = 'forfeited', finished_at = now()
   where user_id = v_user and status = 'open';

  insert into public.game_matches (user_id, room_id, game, entry) values (v_user, p_room_id, p_game, p_amount);
  insert into public.game_wallet_ops (op_id, user_id, kind, amount) values (p_op_id, v_user, 'debit', p_amount);
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'store', -p_amount, 'coins', 'Entrada de ' || p_game);
  return v_balance;
end $$;

-- Cierra la partida abierta y calcula el premio en el SERVIDOR (ignora lo que diga el juego).
create or replace function public.game_finish(p_room_id uuid, p_game text, p_result text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_match public.game_matches;
  v_rule public.game_rules;
  v_due int := 0;
begin
  select * into v_match from public.game_matches
   where user_id = v_user and room_id = p_room_id and game = p_game and status = 'open'
   order by created_at desc limit 1 for update;
  if not found then return 0; end if;

  select * into v_rule from public.game_rules where game = p_game;
  -- Una partida real dura al menos 30 s: si termina antes, no hay premio.
  if p_result = 'win' and now() - v_match.created_at >= interval '30 seconds' then
    v_due := floor(v_match.entry * v_rule.multiplier);
  elsif p_result = 'draw' and v_rule.draw_refunds then
    v_due := v_match.entry;
  end if;

  update public.game_matches
     set status = 'finished', result = p_result, payout_due = v_due, finished_at = now()
   where id = v_match.id;
  return v_due;
end $$;

-- Paga el premio una sola vez, sin superar lo calculado y con límite diario de 50 000 monedas.
create or replace function public.game_credit(p_op_id text, p_room_id uuid, p_amount int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_match public.game_matches;
  v_today bigint;
  v_balance bigint;
begin
  if exists (select 1 from public.game_wallet_ops where op_id = p_op_id and user_id = v_user and kind = 'credit') then
    select coins into v_balance from public.wallets where user_id = v_user;
    return v_balance;
  end if;

  select * into v_match from public.game_matches
   where user_id = v_user and room_id = p_room_id and status = 'finished' and payout_due > 0
   order by finished_at desc limit 1 for update;
  if not found then raise exception 'nothing_to_pay'; end if;
  if p_amount <= 0 or p_amount > v_match.payout_due then raise exception 'invalid_amount'; end if;

  select coalesce(sum(amount), 0) into v_today from public.game_wallet_ops
   where user_id = v_user and kind = 'credit' and created_at >= date_trunc('day', now());
  if v_today + p_amount > 50000 then raise exception 'daily_limit'; end if;

  update public.game_matches set status = 'paid', payout_due = 0 where id = v_match.id;
  update public.wallets set coins = coins + p_amount, updated_at = now() where user_id = v_user returning coins into v_balance;
  insert into public.game_wallet_ops (op_id, user_id, kind, amount) values (p_op_id, v_user, 'credit', p_amount);
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'mission', p_amount, 'coins', 'Premio de ' || v_match.game);
  return v_balance;
end $$;

-- Devuelve la entrada si el anfitrión cerró o cambió el juego con una partida en curso.
create or replace function public.game_refund_open(p_room_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_match public.game_matches;
  v_active text;
begin
  select active_game into v_active from public.rooms where id = p_room_id;
  select * into v_match from public.game_matches
   where user_id = v_user and room_id = p_room_id and status = 'open'
   order by created_at desc limit 1 for update;
  if not found then return 0; end if;
  -- Solo se devuelve si el juego de esa partida ya no está activo (lo cerró el anfitrión).
  if v_active is not distinct from v_match.game then raise exception 'game_still_active'; end if;

  update public.game_matches set status = 'refunded', finished_at = now() where id = v_match.id;
  update public.wallets set coins = coins + v_match.entry, updated_at = now() where user_id = v_user;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'mission', v_match.entry, 'coins', 'Devolución de entrada de ' || v_match.game);
  return v_match.entry;
end $$;

grant execute on function public.game_debit(text, uuid, text, int) to authenticated;
grant execute on function public.game_finish(uuid, text, text) to authenticated;
grant execute on function public.game_credit(text, uuid, int) to authenticated;
grant execute on function public.game_refund_open(uuid) to authenticated;

-- Ampliación de categorías y animaciones de regalos (bases ya creadas con la versión anterior).
alter table public.gifts drop constraint if exists gifts_category_check;
alter table public.gifts add constraint gifts_category_check check (category in ('popular', 'comida', 'navidad', 'lujo', 'pais', 'vip', 'pk'));
alter table public.gifts drop constraint if exists gifts_animation_check;
alter table public.gifts add constraint gifts_animation_check check (animation in ('float', 'burst', 'fullscreen', 'sleigh', 'rain', 'spin', 'bounce', 'heartbeat'));

-- =====================================================================
-- RANKING GLOBAL (riqueza = monedas regaladas · carisma = monedas recibidas)
-- =====================================================================
create index if not exists gift_tx_created_idx on public.gift_transactions (created_at desc);

create or replace function public.ranking(p_kind text, p_period text, p_limit int default 50)
returns table (user_id uuid, display_name text, avatar_url text, level int, vip_tier vip_tier, frame_id text, country text, score bigint)
language sql stable security definer set search_path = public as $$
  with since as (
    select case p_period
             when 'dia' then date_trunc('day', now())
             when 'semana' then date_trunc('week', now())
             else date_trunc('month', now())
           end as t
  ), totals as (
    select case when p_kind = 'carisma' then g.receiver_id else g.sender_id end as uid, sum(g.total_coins)::bigint as score
      from public.gift_transactions g, since
     where g.created_at >= since.t
     group by 1
  )
  select p.id, p.display_name, p.avatar_url, p.level, p.vip_tier, p.frame_id, p.country, t.score
    from totals t
    join public.profiles p on p.id = t.uid
   where not p.is_banned
     and not public.is_blocked_between(auth.uid(), p.id)
   order by t.score desc
   limit least(greatest(p_limit, 1), 100);
$$;
grant execute on function public.ranking(text, text, int) to authenticated;

-- =====================================================================
-- TEMAS DE ASIENTO (el anfitrión los compra por 15 días y los aplica a su sala)
-- =====================================================================
alter table public.store_items drop constraint if exists store_items_kind_check;
alter table public.store_items add constraint store_items_kind_check check (kind in ('frame', 'entrance', 'bubble', 'seat_theme'));

alter table public.rooms add column if not exists seat_theme text not null default 'normal';
alter table public.rooms alter column seat_theme set default 'normal';
alter table public.rooms add column if not exists seat_theme_expires_at timestamptz;

-- Solo se puede aplicar un tema que el ANFITRIÓN tenga comprado y vigente; la caducidad la fija el servidor.
create or replace function public.validate_room_seat_theme() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_expires timestamptz;
begin
  if new.seat_theme is not distinct from old.seat_theme and new.seat_theme_expires_at is not distinct from old.seat_theme_expires_at then
    return new;
  end if;
  if auth.uid() is distinct from new.host_id then
    raise exception 'only_host_can_change_seat_theme';
  end if;
  -- Único tema gratuito: 'normal' (por defecto).
  if new.seat_theme = 'normal' then
    new.seat_theme_expires_at := null;
    return new;
  end if;
  select ui.expires_at into v_expires
    from public.user_items ui
    join public.store_items si on si.id = ui.item_id
   where ui.user_id = new.host_id and si.kind = 'seat_theme' and si.ref_id = new.seat_theme and ui.expires_at > now();
  if v_expires is null then raise exception 'seat_theme_not_owned'; end if;
  new.seat_theme_expires_at := v_expires;
  return new;
end $$;

drop trigger if exists rooms_seat_theme_trg on public.rooms;
create trigger rooms_seat_theme_trg before update of seat_theme, seat_theme_expires_at on public.rooms
  for each row execute function public.validate_room_seat_theme();

-- =====================================================================
-- FAMILIAS: foto, creación de pago y cambios de nombre de pago
-- =====================================================================
alter table public.families add column if not exists photo_url text;
alter table public.families add column if not exists name_changes int not null default 0;

-- Crear y renombrar solo con RPC (cobran monedas). El líder puede editar directamente foto, insignia y descripción.
drop policy if exists "families_insert_leader" on public.families;
revoke insert, update on public.families from authenticated;
grant update (description, badge, photo_url) on public.families to authenticated;

create or replace function public.create_family(p_name text, p_badge text, p_description text, p_photo_url text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_cost int := 5000; -- FAMILY_CREATE_COST
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.family_members where user_id = v_user) then raise exception 'already_in_family'; end if;
  if char_length(trim(p_name)) not between 3 and 20 then raise exception 'invalid_name'; end if;

  update public.wallets set coins = coins - v_cost, updated_at = now()
   where user_id = v_user and coins >= v_cost;
  if not found then raise exception 'insufficient_coins'; end if;

  insert into public.families (name, badge, description, leader_id, photo_url)
  values (trim(p_name), coalesce(nullif(p_badge, ''), '🦁'), coalesce(p_description, ''), v_user, nullif(p_photo_url, ''))
  returning id into v_id;
  insert into public.family_members (family_id, user_id, role) values (v_id, v_user, 'leader');
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'store', -v_cost, 'coins', 'Crear familia ' || trim(p_name));
  return v_id;
end $$;

create or replace function public.rename_family(p_family_id uuid, p_name text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_family public.families;
  v_cost int := 0;
begin
  select * into v_family from public.families where id = p_family_id for update;
  if not found then raise exception 'family_not_found'; end if;
  if v_family.leader_id is distinct from v_user then raise exception 'only_leader'; end if;
  if char_length(trim(p_name)) not between 3 and 20 then raise exception 'invalid_name'; end if;
  if trim(p_name) = v_family.name then return 0; end if;

  -- Primer cambio gratis (FAMILY_FREE_RENAMES = 1); después 2000 monedas (FAMILY_RENAME_COST).
  if v_family.name_changes >= 1 then
    v_cost := 2000;
    update public.wallets set coins = coins - v_cost, updated_at = now()
     where user_id = v_user and coins >= v_cost;
    if not found then raise exception 'insufficient_coins'; end if;
    insert into public.transactions (user_id, type, amount, currency, description)
    values (v_user, 'store', -v_cost, 'coins', 'Cambio de nombre de familia a ' || trim(p_name));
  end if;

  update public.families set name = trim(p_name), name_changes = name_changes + 1 where id = p_family_id;
  return v_cost;
end $$;

grant execute on function public.create_family(text, text, text, text) to authenticated;
grant execute on function public.rename_family(uuid, text) to authenticated;

insert into storage.buckets (id, name, public) values ('families', 'families', true) on conflict (id) do nothing;
drop policy if exists "media_read" on storage.objects;
create policy "media_read" on storage.objects for select using (bucket_id in ('moments', 'avatars', 'families'));
drop policy if exists "media_upload_own_folder" on storage.objects;
create policy "media_upload_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('moments', 'avatars', 'families') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media_delete_own" on storage.objects;
create policy "media_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('moments', 'avatars', 'families') and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Migración 0111 · Sala fija de la casa "Reportes y ayuda" + equipo oficial
-- =====================================================================
-- Equipo oficial: dueño, administración y moderación. Solo el dueño asigna roles e insignias.
alter table public.profiles add column if not exists team_role text check (team_role in ('owner', 'admin', 'moderator'));
alter table public.profiles add column if not exists support_badge boolean not null default false;
alter table public.profiles add column if not exists suspended_until timestamptz;
-- team_role, support_badge y suspended_until NO están en el "grant update" de perfiles: el cliente no puede tocarlos.

create or replace function public.my_team_role() returns text
language sql stable security definer set search_path = public as $$
  select team_role from public.profiles where id = auth.uid();
$$;
create or replace function public.is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_team_role() is not null, false);
$$;
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_team_role() in ('owner', 'admin'), false);
$$;

-- Salas de la casa: sin anfitrión con cuenta.
alter table public.rooms alter column host_id drop not null;
alter table public.rooms add column if not exists host_name text;
alter table public.rooms add column if not exists kind text not null default 'normal' check (kind in ('normal', 'reports'));
alter table public.rooms add column if not exists is_house boolean not null default false;
alter table public.rooms drop constraint if exists rooms_host_required;
alter table public.rooms add constraint rooms_host_required check (is_house or host_id is not null);

-- En las salas de la casa cualquier persona del equipo modera (asientos, chat, expulsar).
create or replace function public.is_room_staff(p_room_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_room_host(p_room_id)
    or exists (
      select 1 from public.room_members m
      where m.room_id = p_room_id and m.user_id = auth.uid() and m.role in ('host', 'moderator')
    )
    or (public.is_team() and exists (select 1 from public.rooms r where r.id = p_room_id and r.is_house));
$$;

-- Reglas de las salas de la casa:
--  · nunca se cierran ni se borran desde la app;
--  · asientos, forma, fondo, título y anuncio solo los cambian el dueño y la administración oficial.
create or replace function public.protect_house_room() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.is_house then raise exception 'house_room_cannot_be_deleted'; end if;
    return old;
  end if;
  if old.is_house then
    if new.is_house is distinct from true or new.kind is distinct from old.kind or new.host_id is distinct from old.host_id then
      raise exception 'house_room_identity_locked';
    end if;
    if new.is_closed then raise exception 'house_room_always_open'; end if;
    if (new.seat_count, new.mode, new.cover_url, new.announcement, new.title, new.seat_theme)
       is distinct from (old.seat_count, old.mode, old.cover_url, old.announcement, old.title, old.seat_theme)
       and not public.is_platform_admin()
       and auth.uid() is not null then
      raise exception 'only_owner_or_admin';
    end if;
  elsif new.is_house and not old.is_house then
    raise exception 'house_room_identity_locked';
  end if;
  return new;
end $$;
drop trigger if exists rooms_house_protect_trg on public.rooms;
create trigger rooms_house_protect_trg before update or delete on public.rooms
  for each row execute function public.protect_house_room();

-- El trigger de temas de asiento exige anfitrión: en salas de la casa lo decide la administración.
create or replace function public.validate_room_seat_theme() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_expires timestamptz;
begin
  if new.seat_theme is not distinct from old.seat_theme and new.seat_theme_expires_at is not distinct from old.seat_theme_expires_at then
    return new;
  end if;
  -- Salas de la casa: estilo clásico; solo el dueño o la administración lo tocan.
  if old.is_house then
    if not public.is_platform_admin() and auth.uid() is not null then raise exception 'only_owner_or_admin'; end if;
    if new.seat_theme <> 'normal' then raise exception 'house_room_classic_style'; end if;
    new.seat_theme_expires_at := null;
    return new;
  end if;
  if auth.uid() is distinct from new.host_id then
    raise exception 'only_host_can_change_seat_theme';
  end if;
  -- Único tema gratuito: 'normal' (por defecto).
  if new.seat_theme = 'normal' then
    new.seat_theme_expires_at := null;
    return new;
  end if;
  select ui.expires_at into v_expires
    from public.user_items ui
    join public.store_items si on si.id = ui.item_id
   where ui.user_id = new.host_id and si.kind = 'seat_theme' and si.ref_id = new.seat_theme and ui.expires_at > now();
  if v_expires is null then raise exception 'seat_theme_not_owned'; end if;
  new.seat_theme_expires_at := v_expires;
  return new;
end $$;

-- La sala: 10 asientos, estilo clásico, portada Palacio, siempre abierta.
insert into public.rooms (id, title, cover_url, mode, host_id, host_name, country, tags, announcement, seat_count,
                          is_closed, allow_screen_share, kind, is_house, seat_theme)
values (
  '00000000-0000-0000-0000-000000000111', 'Reportes y ayuda', 'house://palacio', 'multi_audio', null, 'Equipo Latino Live',
  'MX', array['REPORTES'],
  'Reporta aquí lo que no funciona. Toca "Dejar un reporte": solo el equipo lo ve. Para denunciar a una persona usa su ficha.',
  10, false, false, 'reports', true, 'normal'
)
on conflict (id) do nothing;
insert into public.room_seats (room_id, seat_index)
select '00000000-0000-0000-0000-000000000111', i from generate_series(0, 9) as i
on conflict do nothing;

-- Reportes de la sala (solo los ve el equipo).
create table if not exists public.help_reports (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null,
  category    text not null check (category in ('app_crash', 'audio_video', 'payments', 'person', 'account', 'other')),
  description text not null check (char_length(description) between 10 and 800),
  reference   text not null default '' check (char_length(reference) <= 120),
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  constraint help_reports_author_id_fkey foreign key (author_id) references public.profiles (id) on delete cascade,
  constraint help_reports_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id) on delete set null
);
create index if not exists help_reports_pending_idx on public.help_reports (created_at desc) where reviewed_at is null;
create index if not exists help_reports_author_idx on public.help_reports (author_id, created_at desc);

alter table public.help_reports enable row level security;
drop policy if exists "help_reports_team_select" on public.help_reports;
create policy "help_reports_team_select" on public.help_reports for select to authenticated using (public.is_team());
-- Sin políticas de insert/update: solo por RPC (límite de 3 cada 2 minutos y revisión por el equipo).
revoke insert, update, delete on public.help_reports from authenticated, anon;

create or replace function public.submit_help_report(p_category text, p_description text, p_reference text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_recent int;
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtext('help_report:' || v_user::text));
  select count(*) into v_recent from public.help_reports
   where author_id = v_user and created_at > now() - interval '2 minutes';
  if v_recent >= 3 then raise exception 'rate_limited'; end if;
  insert into public.help_reports (author_id, category, description, reference)
  values (v_user, p_category, trim(p_description), trim(coalesce(p_reference, '')))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.mark_help_report_reviewed(p_report_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team() then raise exception 'only_team'; end if;
  update public.help_reports set reviewed_at = coalesce(reviewed_at, now()), reviewed_by = coalesce(reviewed_by, auth.uid())
   where id = p_report_id;
  if not found then raise exception 'report_not_found'; end if;
end $$;

-- Aviso en la app para dueño, administración y moderación al llegar un reporte.
-- La notificación push la manda la Edge Function `notify-team` (Database Webhook en INSERT de help_reports).
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('follow', 'gift', 'like', 'comment', 'system', 'invite', 'couple', 'report'));

create or replace function public.notify_team_help_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_label text := case new.category
    when 'app_crash' then 'La app falla' when 'audio_video' then 'Audio o video' when 'payments' then 'Diamantes o pago'
    when 'person' then 'Una persona' when 'account' then 'Mi cuenta' else 'Otra cosa' end;
begin
  insert into public.notifications (user_id, kind, title, body, actor_id, link)
  select p.id, 'report', 'Nuevo reporte: ' || v_label, left(new.description, 120), new.author_id, '/team?tab=reportes'
    from public.profiles p where p.team_role is not null;
  return new;
end $$;
drop trigger if exists help_reports_notify_trg on public.help_reports;
create trigger help_reports_notify_trg after insert on public.help_reports
  for each row execute function public.notify_team_help_report();

-- Denuncias a personas: el equipo las ve todas y puede suspender 1, 7 o 30 días, o para siempre.
drop policy if exists "reports_team_select" on public.reports;
create policy "reports_team_select" on public.reports for select to authenticated using (public.is_team());

create or replace function public.suspend_user(p_user_id uuid, p_days int, p_report_id uuid default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_until timestamptz;
begin
  if not public.is_team() then raise exception 'only_team'; end if;
  if p_days is not null and p_days not in (1, 7, 30) then raise exception 'invalid_duration'; end if;
  if exists (select 1 from public.profiles where id = p_user_id and team_role is not null) then
    raise exception 'cannot_suspend_team';
  end if;
  v_until := case when p_days is null then 'infinity'::timestamptz else now() + make_interval(days => p_days) end;
  update public.profiles set suspended_until = v_until, is_banned = (p_days is null) where id = p_user_id;
  if not found then raise exception 'user_not_found'; end if;
  update public.reports set status = 'actioned' where reported_id = p_user_id and status in ('open', 'reviewing');
  if p_report_id is not null then update public.reports set status = 'actioned' where id = p_report_id; end if;
  return v_until;
end $$;

create or replace function public.dismiss_user_report(p_report_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team() then raise exception 'only_team'; end if;
  update public.reports set status = 'dismissed' where id = p_report_id and status in ('open', 'reviewing');
end $$;

-- Asignación de roles e insignia "Atención al cliente": solo el dueño.
create or replace function public.set_team_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_team_role() is distinct from 'owner' then raise exception 'only_owner'; end if;
  if p_role is not null and p_role not in ('admin', 'moderator') then raise exception 'invalid_role'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_change_own_role'; end if;
  update public.profiles set team_role = p_role where id = p_user_id;
end $$;

create or replace function public.set_support_badge(p_user_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_team_role() is distinct from 'owner' then raise exception 'only_owner'; end if;
  update public.profiles set support_badge = p_enabled where id = p_user_id;
end $$;

-- Una persona suspendida no puede escribir en el chat de las salas.
drop policy if exists "chat_insert_not_suspended" on public.chat_messages;
create policy "chat_insert_not_suspended" on public.chat_messages as restrictive for insert to authenticated
  with check (not exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.suspended_until > now(), false)));

grant execute on function public.submit_help_report(text, text, text) to authenticated;
grant execute on function public.mark_help_report_reviewed(uuid) to authenticated;
grant execute on function public.suspend_user(uuid, int, uuid) to authenticated;
grant execute on function public.dismiss_user_report(uuid) to authenticated;
grant execute on function public.set_team_role(uuid, text) to authenticated;
grant execute on function public.set_support_badge(uuid, boolean) to authenticated;
grant execute on function public.is_team() to authenticated;

-- El primer dueño se asigna a mano una sola vez desde el SQL Editor:
--   update public.profiles set team_role = 'owner', support_badge = true where id = '<tu-uuid>';

-- =====================================================================
-- Tema de asientos "Dragón Imperial" (el más caro: 20.000 monedas por 15 días)
-- La sala de la casa "Reportes y ayuda" lo tiene de forma PERMANENTE (sin caducidad).
-- =====================================================================
insert into public.store_items (id, name, kind, ref_id, price_coins, duration_days, emoji)
values ('s-seat-dragon-imperial', 'Asientos Dragón Imperial', 'seat_theme', 'dragon-imperial', 20000, 15, '👑')
on conflict (id) do update set name = excluded.name, price_coins = excluded.price_coins, duration_days = excluded.duration_days;

create or replace function public.validate_room_seat_theme() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_expires timestamptz;
begin
  if new.seat_theme is not distinct from old.seat_theme and new.seat_theme_expires_at is not distinct from old.seat_theme_expires_at then
    return new;
  end if;
  -- Salas de la casa: Dragón Imperial permanente (o Normal); solo el dueño o la administración lo cambian.
  if old.is_house then
    if not public.is_platform_admin() and auth.uid() is not null then raise exception 'only_owner_or_admin'; end if;
    if new.seat_theme not in ('normal', 'dragon-imperial') then raise exception 'house_room_theme_not_allowed'; end if;
    new.seat_theme_expires_at := null;
    return new;
  end if;
  if auth.uid() is distinct from new.host_id then
    raise exception 'only_host_can_change_seat_theme';
  end if;
  if new.seat_theme = 'normal' then
    new.seat_theme_expires_at := null;
    return new;
  end if;
  select ui.expires_at into v_expires
    from public.user_items ui
    join public.store_items si on si.id = ui.item_id
   where ui.user_id = new.host_id and si.kind = 'seat_theme' and si.ref_id = new.seat_theme and ui.expires_at > now();
  if v_expires is null then raise exception 'seat_theme_not_owned'; end if;
  new.seat_theme_expires_at := v_expires;
  return new;
end $$;

-- Aplica el tema permanente a la sala de reportes (auth.uid() es null en la migración).
update public.rooms set seat_theme = 'dragon-imperial', seat_theme_expires_at = null
 where id = '00000000-0000-0000-0000-000000000111';

-- =====================================================================
-- Multi-cámara: 1×4, 2×4, 3×4 y 3×5 (4, 8, 12 y 15 espacios)
-- =====================================================================
alter table public.rooms drop constraint if exists rooms_seat_count_chk;
alter table public.rooms add constraint rooms_seat_count_chk check (
  (mode = 'multi_audio'   and seat_count in (5, 10, 15, 20)) or
  (mode = 'multi_camera'  and seat_count in (4, 8, 12, 15)) or
  (mode = 'vertical_live' and seat_count = 1)
);

-- =====================================================================
-- Responder mensajes del chat de la sala
-- Se guarda una copia corta del mensaje citado (sigue visible aunque el original se borre).
-- =====================================================================
alter table public.chat_messages add column if not exists reply_to_id text;
alter table public.chat_messages add column if not exists reply_user_name text check (char_length(reply_user_name) <= 40);
alter table public.chat_messages add column if not exists reply_text text check (char_length(reply_text) <= 120);

-- =====================================================================
-- Seguridad de funciones: nadie sin sesión puede llamar funciones,
-- y las funciones de trigger/internas no se exponen por la API.
-- =====================================================================
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
revoke execute on function public.handle_new_profile(), public.update_follow_counts(), public.update_moment_likes(),
  public.touch_conversation(), public.update_family_count(), public.protect_house_room(),
  public.validate_room_seat_theme(), public.notify_team_help_report() from authenticated;
revoke execute on function public.my_team_role(), public.is_platform_admin() from authenticated;
grant execute on function public.is_room_host(uuid), public.is_room_staff(uuid), public.is_banned_from_room(uuid),
  public.is_blocked_between(uuid, uuid), public.is_conversation_member(uuid), public.is_team() to authenticated;
revoke all on public.game_wallet_ops from anon, authenticated;

-- =====================================================================
-- Logo en la sala de reportes · fondo de sala · fotos en el chat
-- =====================================================================
update public.rooms set cover_url = 'house://logo' where id = '00000000-0000-0000-0000-000000000111';
alter table public.rooms add column if not exists background_url text check (char_length(background_url) <= 500);
alter table public.rooms add column if not exists allow_photos boolean not null default false;
create or replace function public.protect_house_room() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.is_house then raise exception 'house_room_cannot_be_deleted'; end if;
    return old;
  end if;
  if old.is_house then
    if new.is_house is distinct from true or new.kind is distinct from old.kind or new.host_id is distinct from old.host_id then
      raise exception 'house_room_identity_locked';
    end if;
    if new.is_closed then raise exception 'house_room_always_open'; end if;
    if (new.seat_count, new.mode, new.cover_url, new.announcement, new.title, new.seat_theme, new.background_url, new.allow_photos)
       is distinct from (old.seat_count, old.mode, old.cover_url, old.announcement, old.title, old.seat_theme, old.background_url, old.allow_photos)
       and not public.is_platform_admin()
       and auth.uid() is not null then
      raise exception 'only_owner_or_admin';
    end if;
  elsif new.is_house and not old.is_house then
    raise exception 'house_room_identity_locked';
  end if;
  return new;
end $$;
create or replace function public.protect_room_style() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_house or auth.uid() is null then return new; end if;
  if (new.background_url, new.allow_photos) is distinct from (old.background_url, old.allow_photos)
     and auth.uid() is distinct from old.host_id then
    raise exception 'only_host_can_change_style';
  end if;
  return new;
end $$;
drop trigger if exists rooms_style_trg on public.rooms;
create trigger rooms_style_trg before update of background_url, allow_photos on public.rooms
  for each row execute function public.protect_room_style();
revoke execute on function public.protect_room_style() from public, anon, authenticated;
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check
  check (kind in ('text', 'gift', 'system', 'join', 'pk', 'moderation', 'image'));
alter table public.chat_messages add column if not exists image_url text check (char_length(image_url) <= 500);
drop policy if exists "chat_insert_photo_allowed" on public.chat_messages;
create policy "chat_insert_photo_allowed" on public.chat_messages as restrictive for insert to authenticated
  with check (kind <> 'image' or public.is_room_staff(room_id) or exists (select 1 from public.rooms r where r.id = room_id and r.allow_photos));
insert into storage.buckets (id, name, public) values ('rooms', 'rooms', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('chat', 'chat', true) on conflict (id) do nothing;
drop policy if exists "media_read" on storage.objects;
create policy "media_read" on storage.objects for select using (bucket_id in ('moments', 'avatars', 'families', 'rooms', 'chat'));
drop policy if exists "media_upload_own_folder" on storage.objects;
create policy "media_upload_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('moments', 'avatars', 'families', 'rooms', 'chat') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media_delete_own" on storage.objects;
create policy "media_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('moments', 'avatars', 'families', 'rooms', 'chat') and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Mesas de juego multijugador (Parchís, Dominó y UNO de 2 a 4; Ajedrez 2)
-- Solo se unen usuarios sentados en un asiento; el anfitrión/administradores abren e inician.
-- El ganador cobra el bote menos 10%; en empate se devuelven las entradas.
-- El pago ocurre cuando la mayoría de los jugadores reporta el mismo ganador.
-- =====================================================================
create table if not exists public.game_sessions (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms (id) on delete cascade,
  game        text not null check (game in ('parchis', 'domino', 'uno', 'ajedrez')),
  max_players int  not null check (max_players between 2 and 4),
  entry       int  not null default 0 check (entry >= 0 and entry <= 100000),
  status      text not null default 'lobby' check (status in ('lobby', 'playing', 'finished', 'cancelled')),
  players     uuid[] not null default '{}',
  seed        int,
  winner      uuid references public.profiles (id) on delete set null,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  started_at  timestamptz,
  finished_at timestamptz,
  constraint game_sessions_chess_two check (game <> 'ajedrez' or max_players = 2)
);
create index if not exists game_sessions_room_idx on public.game_sessions (room_id, created_at desc);
create table if not exists public.game_session_reports (
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  winner     uuid,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.game_sessions enable row level security;
alter table public.game_session_reports enable row level security;
drop policy if exists "game_sessions_select" on public.game_sessions;
create policy "game_sessions_select" on public.game_sessions for select to authenticated using (true);
revoke insert, update, delete on public.game_sessions, public.game_session_reports from anon, authenticated;

create or replace function public._game_refund_all(p_s public.game_sessions)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_s.entry > 0 and coalesce(array_length(p_s.players, 1), 0) > 0 then
    update public.wallets set coins = coins + p_s.entry, updated_at = now() where user_id = any (p_s.players);
    insert into public.transactions (user_id, type, amount, currency, description)
    select u, 'mission', p_s.entry, 'coins', 'Devolución de entrada de ' || p_s.game from unnest(p_s.players) as u;
  end if;
end $$;

create or replace function public.game_session_open(p_room_id uuid, p_game text, p_max_players int, p_entry int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_old public.game_sessions;
begin
  if not public.is_room_staff(p_room_id) then raise exception 'only_staff'; end if;
  if p_game = 'ajedrez' then p_max_players := 2; end if;
  for v_old in select * from public.game_sessions where room_id = p_room_id and status in ('lobby', 'playing') for update loop
    perform public._game_refund_all(v_old);
    update public.game_sessions set status = 'cancelled', finished_at = now() where id = v_old.id;
  end loop;
  insert into public.game_sessions (room_id, game, max_players, entry, created_by)
  values (p_room_id, p_game, p_max_players, greatest(p_entry, 0), auth.uid()) returning id into v_id;
  update public.rooms set active_game = p_game where id = p_room_id;
  return v_id;
end $$;

create or replace function public.game_session_join(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_s public.game_sessions;
begin
  select * into v_s from public.game_sessions where id = p_session_id for update;
  if not found or v_s.status <> 'lobby' then raise exception 'not_in_lobby'; end if;
  if v_user = any (v_s.players) then raise exception 'already_joined'; end if;
  if coalesce(array_length(v_s.players, 1), 0) >= v_s.max_players then raise exception 'table_full'; end if;
  if not exists (select 1 from public.room_seats where room_id = v_s.room_id and user_id = v_user) then raise exception 'not_seated'; end if;
  if v_s.entry > 0 then
    update public.wallets set coins = coins - v_s.entry, updated_at = now() where user_id = v_user and coins >= v_s.entry;
    if not found then raise exception 'insufficient_coins'; end if;
    insert into public.transactions (user_id, type, amount, currency, description) values (v_user, 'store', -v_s.entry, 'coins', 'Entrada de ' || v_s.game);
  end if;
  update public.game_sessions set players = players || v_user where id = p_session_id;
end $$;

create or replace function public.game_session_leave(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_s public.game_sessions;
begin
  select * into v_s from public.game_sessions where id = p_session_id for update;
  if not found or v_s.status <> 'lobby' or not (v_user = any (v_s.players)) then raise exception 'not_in_lobby'; end if;
  update public.game_sessions set players = array_remove(players, v_user) where id = p_session_id;
  if v_s.entry > 0 then
    update public.wallets set coins = coins + v_s.entry, updated_at = now() where user_id = v_user;
    insert into public.transactions (user_id, type, amount, currency, description) values (v_user, 'mission', v_s.entry, 'coins', 'Devolución de entrada de ' || v_s.game);
  end if;
end $$;

create or replace function public.game_session_start(p_session_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_s public.game_sessions; v_seed int := (random() * 2147483646)::int + 1;
begin
  select * into v_s from public.game_sessions where id = p_session_id for update;
  if not found or v_s.status <> 'lobby' then raise exception 'not_in_lobby'; end if;
  if not public.is_room_staff(v_s.room_id) then raise exception 'only_staff'; end if;
  if coalesce(array_length(v_s.players, 1), 0) < 2 then raise exception 'need_two_players'; end if;
  update public.game_sessions set status = 'playing', seed = v_seed, started_at = now() where id = p_session_id;
  return v_seed;
end $$;

create or replace function public.game_session_cancel(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.game_sessions;
begin
  select * into v_s from public.game_sessions where id = p_session_id for update;
  if not found or v_s.status not in ('lobby', 'playing') then return; end if;
  if not public.is_room_staff(v_s.room_id) then raise exception 'only_staff'; end if;
  perform public._game_refund_all(v_s);
  update public.game_sessions set status = 'cancelled', finished_at = now() where id = p_session_id;
end $$;

create or replace function public.game_session_report(p_session_id uuid, p_winner uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_s public.game_sessions; v_n int; v_votes int; v_prize int;
begin
  select * into v_s from public.game_sessions where id = p_session_id for update;
  if not found or v_s.status <> 'playing' then return 'closed'; end if;
  if not (v_user = any (v_s.players)) then raise exception 'not_player'; end if;
  if p_winner is not null and not (p_winner = any (v_s.players)) then raise exception 'invalid_winner'; end if;
  insert into public.game_session_reports (session_id, user_id, winner) values (p_session_id, v_user, p_winner)
  on conflict (session_id, user_id) do update set winner = excluded.winner, created_at = now();
  v_n := array_length(v_s.players, 1);
  select count(*) into v_votes from public.game_session_reports where session_id = p_session_id and winner is not distinct from p_winner;
  if v_votes < (v_n / 2) + 1 then return 'waiting'; end if;
  if p_winner is null then
    perform public._game_refund_all(v_s);
  elsif v_s.entry > 0 then
    v_prize := floor(v_s.entry * v_n * 0.9);
    update public.wallets set coins = coins + v_prize, updated_at = now() where user_id = p_winner;
    insert into public.transactions (user_id, type, amount, currency, description) values (p_winner, 'mission', v_prize, 'coins', 'Premio de ' || v_s.game);
  end if;
  update public.game_sessions set status = 'finished', winner = p_winner, finished_at = now() where id = p_session_id;
  return 'paid';
end $$;

revoke execute on function public._game_refund_all(public.game_sessions) from public, anon, authenticated;
grant execute on function public.game_session_open(uuid, text, int, int), public.game_session_join(uuid), public.game_session_leave(uuid),
  public.game_session_start(uuid), public.game_session_cancel(uuid), public.game_session_report(uuid, uuid) to authenticated;
-- =====================================================================
-- Panel web del dueño: "El control de administración" (/admin)
-- Todo pasa por funciones del servidor que vuelven a comprobar el rol y dejan registro (auditoría).
-- =====================================================================
alter table public.profiles add column if not exists badge text check (badge in ('oficial', 'agencia', 'cs'));
alter table public.profiles add column if not exists agency_name text check (char_length(agency_name) <= 40);
alter table public.profiles add column if not exists team_since timestamptz;
alter table public.profiles add column if not exists bubble_id text;
alter table public.profiles drop constraint if exists profiles_team_role_check;
alter table public.profiles add constraint profiles_team_role_check check (team_role in ('owner', 'admin', 'moderator'));

create table if not exists public.admin_audit (
  id         bigint generated always as identity primary key,
  actor      uuid references public.profiles (id) on delete set null,
  action     text not null,
  target     uuid,
  detail     text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on public.admin_audit (created_at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

-- Catálogo editable desde el panel
alter table public.gifts add column if not exists image_url text;
alter table public.gifts add column if not exists created_at timestamptz not null default now();
alter table public.store_items add column if not exists image_url text;
alter table public.store_items add column if not exists image2_url text;
alter table public.store_items add column if not exists color text;
alter table public.store_items add column if not exists created_at timestamptz not null default now();
alter table public.store_items drop constraint if exists store_items_kind_check;
alter table public.store_items add constraint store_items_kind_check check (kind in ('frame', 'entrance', 'bubble', 'seat_theme'));
create table if not exists public.badges (
  id         text primary key,
  name       text not null check (char_length(name) between 2 and 30),
  image_url  text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.user_badges (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  badge_id text not null references public.badges (id) on delete cascade,
  given_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
drop policy if exists "badges_select" on public.badges;
create policy "badges_select" on public.badges for select to authenticated using (true);
drop policy if exists "user_badges_select" on public.user_badges;
create policy "user_badges_select" on public.user_badges for select to authenticated using (true);
revoke insert, update, delete on public.badges, public.user_badges from anon, authenticated;

-- Súper chat: aviso a todas las salas
create table if not exists public.super_chats (
  id         bigint generated always as identity primary key,
  message    text not null check (char_length(message) between 2 and 200),
  actor      uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.super_chats enable row level security;
drop policy if exists "super_chats_select" on public.super_chats;
create policy "super_chats_select" on public.super_chats for select to authenticated using (created_at > now() - interval '1 day');
revoke insert, update, delete on public.super_chats from anon, authenticated;
do $$ begin alter publication supabase_realtime add table public.super_chats; exception when duplicate_object then null; when undefined_object then null; end $$;

-- Imágenes del catálogo: solo dueño/administración suben
insert into storage.buckets (id, name, public) values ('catalog', 'catalog', true) on conflict (id) do nothing;
drop policy if exists "catalog_read" on storage.objects;
create policy "catalog_read" on storage.objects for select using (bucket_id = 'catalog');
drop policy if exists "catalog_admin_upload" on storage.objects;
create policy "catalog_admin_upload" on storage.objects for insert to authenticated with check (bucket_id = 'catalog' and public.is_platform_admin());

-- ---------- ayudantes ----------
create or replace function public._need_team(p_admin boolean default false) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text := public.my_team_role();
begin
  if r is null then raise exception 'no_access'; end if;
  if p_admin and r not in ('owner', 'admin') then raise exception 'only_owner_or_admin'; end if;
  return r;
end $$;
create or replace function public._audit(p_action text, p_target uuid, p_detail text) returns void
language sql security definer set search_path = public as $$
  insert into public.admin_audit (actor, action, target, detail) values (auth.uid(), p_action, p_target, left(coalesce(p_detail, ''), 300));
$$;

create or replace function public.admin_whoami() returns json
language plpgsql stable security definer set search_path = public as $$
declare r text := public.my_team_role();
begin
  if r is null then raise exception 'no_access'; end if;
  return (select json_build_object('id', id, 'name', display_name, 'role', team_role, 'avatar', avatar_url) from public.profiles where id = auth.uid());
end $$;

create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return json_build_object(
    'accounts', (select count(*) from public.profiles),
    'new_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'team', (select count(*) from public.profiles where team_role is not null),
    'suspended', (select count(*) from public.profiles where suspended_until > now()),
    'rooms_open', (select count(*) from public.rooms where not is_closed),
    'rooms_private', (select count(*) from public.rooms where not is_closed and is_locked),
    'seated', (select count(*) from public.room_seats where user_id is not null),
    'messages_24h', (select count(*) from public.chat_messages where created_at > now() - interval '24 hours'),
    'diamonds_24h', (select coalesce(sum(floor(total_coins * 0.7)), 0) from public.gift_transactions where created_at > now() - interval '24 hours'),
    'signups', (select json_agg(json_build_object('day', d::date, 'count', (select count(*) from public.profiles p where p.created_at::date = d::date)) order by d)
                from generate_series(current_date - 6, current_date, interval '1 day') d),
    'top_rooms', (select coalesce(json_agg(x), '[]') from (
        select r.id, r.title, (select count(*) from public.chat_messages m where m.room_id = r.id and m.created_at > now() - interval '24 hours') as messages,
               (select coalesce(sum(g.total_coins), 0) from public.gift_transactions g where g.room_id = r.id and g.created_at > now() - interval '24 hours') as coins
          from public.rooms r where not r.is_closed order by 4 desc, 3 desc limit 5) x),
    'audit', (select coalesce(json_agg(x), '[]') from (
        select a.action, a.detail, a.created_at, p.display_name as actor from public.admin_audit a left join public.profiles p on p.id = a.actor order by a.created_at desc limit 8) x)
  );
end $$;

create or replace function public.admin_search_users(p_q text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select p.id, p.display_name, p.avatar_url, p.team_role, p.level, p.badge, p.agency_name, p.suspended_until, p.vip_tier,
           coalesce(w.diamonds, 0) as diamonds, coalesce(w.coins, 0) as coins, u.email, u.phone
      from public.profiles p
      left join public.wallets w on w.user_id = p.id
      left join auth.users u on u.id = p.id
     where coalesce(p_q, '') = ''
        or p.display_name ilike '%' || p_q || '%'
        or p.id::text ilike p_q || '%'
        or right(replace(p.id::text, '-', ''), 8) ilike '%' || p_q || '%'
        or u.email ilike '%' || p_q || '%'
     order by p.created_at desc limit 50) x);
end $$;

create or replace function public.admin_user_detail(p_user uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return json_build_object(
    'messages', (select coalesce(json_agg(x), '[]') from (select m.text, m.created_at, r.title as room from public.chat_messages m left join public.rooms r on r.id = m.room_id
                  where m.user_id = p_user and m.created_at > now() - interval '30 days' order by m.created_at desc limit 50) x),
    'gifts', (select coalesce(json_agg(x), '[]') from (select g.gift_id, g.count, g.total_coins, g.created_at, case when g.sender_id = p_user then 'enviado' else 'recibido' end as dir
                  from public.gift_transactions g where (g.sender_id = p_user or g.receiver_id = p_user) and g.created_at > now() - interval '30 days' order by g.created_at desc limit 50) x),
    'open_reports', (select count(*) from public.reports where reported_id = p_user and status in ('open', 'reviewing')),
    'badges', (select coalesce(json_agg(badge_id), '[]') from public.user_badges where user_id = p_user)
  );
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public._need_team(true); cur text;
begin
  select team_role into cur from public.profiles where id = p_user;
  if p_role is not null and p_role not in ('owner', 'admin', 'moderator') then raise exception 'invalid_role'; end if;
  if (p_role = 'owner' or cur = 'owner') and me <> 'owner' then raise exception 'only_owner'; end if;
  if me = 'admin' and (p_role = 'admin' or cur = 'admin') then raise exception 'only_owner'; end if;
  if p_user = auth.uid() then raise exception 'cannot_change_own_role'; end if;
  update public.profiles set team_role = p_role, team_since = case when p_role is null then null else coalesce(team_since, now()) end where id = p_user;
  perform public._audit('rol', p_user, coalesce(p_role, 'sin rol'));
end $$;

create or replace function public.admin_set_badge(p_user uuid, p_badge text, p_agency text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  update public.profiles set badge = nullif(p_badge, ''), agency_name = nullif(trim(coalesce(p_agency, '')), '') where id = p_user;
  perform public._audit('insignia', p_user, coalesce(p_badge, 'ninguna') || coalesce(' · ' || p_agency, ''));
end $$;

create or replace function public.admin_suspend(p_user uuid, p_days int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team();
  if p_days is not null and p_days not in (0, 1, 7, 30) then raise exception 'invalid_duration'; end if;
  if exists (select 1 from public.profiles where id = p_user and team_role is not null) then raise exception 'cannot_suspend_team'; end if;
  if p_days = 0 then
    update public.profiles set suspended_until = null, is_banned = false where id = p_user;
    perform public._audit('quitar suspensión', p_user, p_reason);
  else
    update public.profiles set suspended_until = case when p_days is null then 'infinity'::timestamptz else now() + make_interval(days => p_days) end,
           is_banned = (p_days is null) where id = p_user;
    update public.reports set status = 'actioned' where reported_id = p_user and status in ('open', 'reviewing');
    perform public._audit('suspender', p_user, coalesce(p_days::text || ' días', 'para siempre') || ' · ' || coalesce(p_reason, ''));
  end if;
end $$;

create or replace function public.admin_reports(p_pending boolean) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select r.id, r.reason, r.detail, r.status, r.created_at, r.reported_id,
           a.display_name as reporter, b.display_name as reported, b.avatar_url as reported_avatar,
           (select count(*) from public.reports o where o.reported_id = r.reported_id and o.status in ('open', 'reviewing')) as open_count
      from public.reports r join public.profiles a on a.id = r.reporter_id join public.profiles b on b.id = r.reported_id
     where (p_pending and r.status in ('open', 'reviewing')) or (not p_pending and r.status in ('actioned', 'dismissed'))
     order by r.created_at desc limit 200) x);
end $$;

create or replace function public.admin_review_report(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_target uuid;
begin
  perform public._need_team();
  update public.reports set status = 'dismissed' where id = p_id and status in ('open', 'reviewing') returning reported_id into v_target;
  perform public._audit('denuncia revisada', v_target, p_id::text);
end $$;

create or replace function public.admin_help_reports(p_pending boolean) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select h.id, h.category, h.description, h.reference, h.created_at, h.reviewed_at, a.display_name as author, rv.display_name as reviewer
      from public.help_reports h join public.profiles a on a.id = h.author_id left join public.profiles rv on rv.id = h.reviewed_by
     where (p_pending and h.reviewed_at is null) or (not p_pending and h.reviewed_at is not null)
     order by h.created_at desc limit 200) x);
end $$;

create or replace function public.admin_team() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select id, display_name, avatar_url, team_role, coalesce(team_since, created_at) as since from public.profiles where team_role is not null
     order by case team_role when 'owner' then 0 when 'admin' then 1 else 2 end, display_name) x);
end $$;

create or replace function public.admin_audit_list() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select a.created_at, a.action, a.detail, p.display_name as actor, t.display_name as target
      from public.admin_audit a left join public.profiles p on p.id = a.actor left join public.profiles t on t.id = a.target
     order by a.created_at desc limit 100) x);
end $$;

create or replace function public.admin_rooms() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team();
  return (select coalesce(json_agg(x), '[]') from (
    select r.id, r.title, r.mode, r.is_locked, r.is_house, r.seat_count, coalesce(p.display_name, r.host_name) as host,
           (select count(*) from public.room_seats s where s.room_id = r.id and s.user_id is not null) as seated
      from public.rooms r left join public.profiles p on p.id = r.host_id
     where not r.is_closed order by r.is_house desc, seated desc, r.created_at desc limit 200) x);
end $$;

create or replace function public.admin_close_room(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team();
  if exists (select 1 from public.rooms where id = p_room and is_house) then raise exception 'house_room_always_open'; end if;
  update public.rooms set is_closed = true where id = p_room;
  perform public._audit('cerrar sala', null, (select title from public.rooms where id = p_room));
end $$;

create or replace function public.admin_grant_coins(p_user uuid, p_amount int, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  perform public._need_team(true);
  if p_amount = 0 or abs(p_amount) > 10000000 then raise exception 'invalid_amount'; end if;
  update public.wallets set coins = greatest(0, coins + p_amount), updated_at = now() where user_id = p_user returning coins into v;
  if not found then raise exception 'user_not_found'; end if;
  insert into public.transactions (user_id, type, amount, currency, description) values (p_user, 'recharge', p_amount, 'coins', 'Equipo: ' || coalesce(nullif(p_reason, ''), 'ajuste'));
  perform public._audit('monedas', p_user, p_amount::text || ' · ' || coalesce(p_reason, ''));
  return v;
end $$;

create or replace function public.admin_grant_vip(p_user uuid, p_tier vip_tier) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  perform public._need_team(true);
  update public.profiles set vip_tier = p_tier, vip_expires_at = greatest(coalesce(vip_expires_at, now()), now()) + interval '30 days'
   where id = p_user returning vip_expires_at into v;
  perform public._audit('vip', p_user, p_tier::text || ' · 30 días');
  return v;
end $$;

create or replace function public.admin_super_chat(p_message text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  insert into public.super_chats (message, actor) values (trim(p_message), auth.uid());
  perform public._audit('súper chat', null, p_message);
end $$;

create or replace function public.admin_add_gift(p_id text, p_name text, p_emoji text, p_price int, p_category text, p_animation text, p_image text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  insert into public.gifts (id, name, emoji, price, category, animation, image_url)
  values (p_id, p_name, coalesce(nullif(p_emoji, ''), '🎁'), p_price, p_category, p_animation, nullif(p_image, ''))
  on conflict (id) do update set name = excluded.name, emoji = excluded.emoji, price = excluded.price, category = excluded.category,
    animation = excluded.animation, image_url = excluded.image_url, is_active = true;
  perform public._audit('regalo', null, p_name || ' · ' || p_price);
end $$;

create or replace function public.admin_add_item(p_kind text, p_ref text, p_name text, p_price int, p_days int, p_image text, p_image2 text, p_color text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text := 's-' || p_kind || '-' || p_ref;
begin
  perform public._need_team(true);
  if p_kind not in ('frame', 'entrance', 'bubble', 'seat_theme') then raise exception 'invalid_kind'; end if;
  insert into public.store_items (id, name, kind, ref_id, price_coins, duration_days, emoji, image_url, image2_url, color)
  values (v_id, p_name, p_kind, p_ref, p_price, greatest(p_days, 1), '', nullif(p_image, ''), nullif(p_image2, ''), nullif(p_color, ''))
  on conflict (id) do update set name = excluded.name, price_coins = excluded.price_coins, duration_days = excluded.duration_days,
    image_url = excluded.image_url, image2_url = excluded.image2_url, color = excluded.color;
  perform public._audit(p_kind, null, p_name || ' · ' || p_price);
  return v_id;
end $$;

create or replace function public.admin_add_badge(p_id text, p_name text, p_image text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  insert into public.badges (id, name, image_url) values (p_id, p_name, p_image)
  on conflict (id) do update set name = excluded.name, image_url = excluded.image_url;
  perform public._audit('insignia nueva', null, p_name);
end $$;

create or replace function public.admin_give_badge(p_user uuid, p_badge text, p_give boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  if p_give then insert into public.user_badges (user_id, badge_id) values (p_user, p_badge) on conflict do nothing;
  else delete from public.user_badges where user_id = p_user and badge_id = p_badge; end if;
  perform public._audit(case when p_give then 'dar insignia' else 'quitar insignia' end, p_user, p_badge);
end $$;

-- Los reportes de la sala y las suspensiones que ya existían también dejan registro.
create or replace function public.mark_help_report_reviewed(p_report_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team() then raise exception 'only_team'; end if;
  update public.help_reports set reviewed_at = coalesce(reviewed_at, now()), reviewed_by = coalesce(reviewed_by, auth.uid())
   where id = p_report_id;
  if not found then raise exception 'report_not_found'; end if;
  perform public._audit('reporte revisado', null, p_report_id::text);
end $$;

revoke execute on function public._need_team(boolean), public._audit(text, uuid, text) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['admin_whoami()', 'admin_overview()', 'admin_search_users(text)', 'admin_user_detail(uuid)', 'admin_set_role(uuid,text)',
    'admin_set_badge(uuid,text,text)', 'admin_suspend(uuid,int,text)', 'admin_reports(boolean)', 'admin_review_report(uuid)', 'admin_help_reports(boolean)',
    'admin_team()', 'admin_audit_list()', 'admin_rooms()', 'admin_close_room(uuid)', 'admin_grant_coins(uuid,int,text)', 'admin_grant_vip(uuid,vip_tier)',
    'admin_super_chat(text)', 'admin_add_gift(text,text,text,int,text,text,text)', 'admin_add_item(text,text,text,int,int,text,text,text)',
    'admin_add_badge(text,text,text)', 'admin_give_badge(uuid,text,boolean)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Burbuja de chat: al comprarla queda equipada.
create or replace function public.purchase_store_item(p_item_id text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_item public.store_items;
  v_expires timestamptz;
begin
  select * into v_item from public.store_items where id = p_item_id;
  if not found then raise exception 'item_not_found'; end if;
  update public.wallets set coins = coins - v_item.price_coins, updated_at = now()
   where user_id = v_user and coins >= v_item.price_coins;
  if not found then raise exception 'insufficient_coins'; end if;
  insert into public.user_items (user_id, item_id, expires_at)
  values (v_user, p_item_id, now() + make_interval(days => v_item.duration_days))
  on conflict (user_id, item_id) do update set expires_at = greatest(public.user_items.expires_at, now()) + make_interval(days => v_item.duration_days)
  returning expires_at into v_expires;
  if v_item.kind = 'frame' then update public.profiles set frame_id = v_item.ref_id where id = v_user;
  elsif v_item.kind = 'entrance' then update public.profiles set entrance_effect_id = v_item.ref_id where id = v_user;
  elsif v_item.kind = 'bubble' then update public.profiles set bubble_id = v_item.ref_id where id = v_user;
  end if;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'store', -v_item.price_coins, 'coins', v_item.name);
  return v_expires;
end $$;

-- Perfil: hasta 3 fotos de portada
alter table public.profiles add column if not exists cover_urls text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_cover_urls_max3;
alter table public.profiles add constraint profiles_cover_urls_max3 check (coalesce(array_length(cover_urls, 1), 0) <= 3);
grant update (cover_urls) on public.profiles to authenticated;
-- 11. ID personalizado de pago (y eliminación de cuenta).
alter table public.profiles add column if not exists display_id text;
alter table public.profiles add column if not exists id_changes int not null default 0;
alter table public.profiles drop constraint if exists profiles_display_id_format;
alter table public.profiles add constraint profiles_display_id_format check (display_id is null or display_id ~ '^[A-Za-z0-9]{4,10}$');
create unique index if not exists profiles_display_id_unique on public.profiles (upper(display_id)) where display_id is not null;

-- Precio según largo: 4 → 50000, 5 → 20000, 6 a 10 → 5000 monedas. Dueño y administración: gratis.
create or replace function public.display_id_price(p_len int) returns int language sql immutable as $$
  select case when p_len <= 4 then 50000 when p_len = 5 then 20000 else 5000 end
$$;

create or replace function public.change_display_id(p_new text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_new text := upper(trim(coalesce(p_new, '')));
  v_role text;
  v_cost int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_new !~ '^[A-Z0-9]{4,10}$' then raise exception 'invalid_id'; end if;
  if v_new in ('000111', 'ADMIN', 'ADMINS', 'SOPORTE', 'OFICIAL', 'LATINO', 'EQUIPO', 'STAFF', 'REPORTES', 'SUPPORT', 'OWNER', 'DUENO')
     or v_new ~ '^0+$' then
    raise exception 'reserved_id';
  end if;
  if exists (select 1 from public.profiles where upper(display_id) = v_new and id <> v_uid) then raise exception 'id_taken'; end if;
  select team_role into v_role from public.profiles where id = v_uid for update;
  if not found then raise exception 'not_authenticated'; end if;
  v_cost := case when v_role in ('owner', 'admin') then 0 else public.display_id_price(char_length(v_new)) end;
  if v_cost > 0 then
    update public.wallets set coins = coins - v_cost, updated_at = now() where user_id = v_uid and coins >= v_cost;
    if not found then raise exception 'insufficient_coins'; end if;
    insert into public.transactions (user_id, type, amount, currency, description)
    values (v_uid, 'store', -v_cost, 'coins', 'Cambio de ID a ' || v_new);
  end if;
  update public.profiles set display_id = v_new, id_changes = id_changes + 1 where id = v_uid;
  return v_cost;
end;
$$;
revoke all on function public.change_display_id(text) from public, anon;
grant execute on function public.change_display_id(text) to authenticated;

create or replace function public.delete_my_account(p_confirm text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(p_confirm, '') <> 'ELIMINAR' then raise exception 'confirm_required'; end if;
  select team_role into v_role from public.profiles where id = v_uid;
  if v_role = 'owner' then raise exception 'owner_cannot_delete'; end if;
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
-- 12. Video de YouTube en salas multi-audio (sincronizado, solo anfitrión o moderador).
alter table public.rooms drop constraint if exists rooms_seat_count_chk;
alter table public.rooms add constraint rooms_seat_count_chk check (
  (mode = 'multi_audio'   and seat_count in (4, 5, 6, 8, 10, 15, 20)) or
  (mode = 'multi_camera'  and seat_count in (4, 8, 12, 15)) or
  (mode = 'vertical_live' and seat_count = 1)
);

create table if not exists public.room_video (
  room_id         uuid primary key references public.rooms (id) on delete cascade,
  video_id        text not null check (video_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  title           text not null default '' check (char_length(title) <= 200),
  channel         text not null default '' check (char_length(channel) <= 120),
  thumbnail       text not null default '' check (char_length(thumbnail) <= 400),
  duration_sec    int not null default 0,
  is_live         boolean not null default false,
  playing         boolean not null default true,
  position_sec    double precision not null default 0,
  seat_count      int not null check (seat_count in (4, 6, 8, 10)),
  prev_seat_count int not null default 10,
  set_by          uuid references public.profiles (id) on delete set null,
  updated_at      timestamptz not null default now()
);
alter table public.room_video enable row level security;
drop policy if exists "room_video_select" on public.room_video;
create policy "room_video_select" on public.room_video for select to authenticated using (true);
-- Sin políticas de escritura: solo las funciones de abajo (que comprueban anfitrión o moderador) la cambian.

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'room_video') then
    alter publication supabase_realtime add table public.room_video;
  end if;
end $$;
alter table public.room_video replica identity full;

create or replace function public.server_now_ms() returns double precision
language sql stable set search_path = public as $$ select extract(epoch from clock_timestamp()) * 1000 $$;

create or replace function public.room_video_set(
  p_room_id uuid, p_video_id text, p_title text, p_channel text, p_thumbnail text,
  p_duration_sec int, p_is_live boolean, p_seat_count int
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_room public.rooms;
  v_prev int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found or v_room.is_closed then raise exception 'room_not_found'; end if;
  if not public.is_room_staff(p_room_id) then raise exception 'only_staff'; end if;
  if v_room.mode <> 'multi_audio' then raise exception 'only_multi_audio'; end if;
  if p_seat_count not in (4, 6, 8, 10) then raise exception 'invalid_seats'; end if;
  select prev_seat_count into v_prev from public.room_video where room_id = p_room_id;
  v_prev := coalesce(v_prev, case when v_room.seat_count in (5, 10, 15, 20) then v_room.seat_count else 10 end);

  insert into public.room_video (room_id, video_id, title, channel, thumbnail, duration_sec, is_live, playing, position_sec, seat_count, prev_seat_count, set_by, updated_at)
  values (p_room_id, p_video_id, left(coalesce(p_title, ''), 200), left(coalesce(p_channel, ''), 120), left(coalesce(p_thumbnail, ''), 400),
          greatest(coalesce(p_duration_sec, 0), 0), coalesce(p_is_live, false), true, 0, p_seat_count, v_prev, auth.uid(), clock_timestamp())
  on conflict (room_id) do update set
    video_id = excluded.video_id, title = excluded.title, channel = excluded.channel, thumbnail = excluded.thumbnail,
    duration_sec = excluded.duration_sec, is_live = excluded.is_live, playing = true, position_sec = 0,
    seat_count = excluded.seat_count, set_by = excluded.set_by, updated_at = clock_timestamp();

  -- Asientos: la sala queda con 4, 6, 8 o 10; los de más se quitan.
  update public.rooms set seat_count = p_seat_count where id = p_room_id;
  delete from public.room_seats where room_id = p_room_id and seat_index >= p_seat_count;
end $$;

create or replace function public.room_video_control(p_room_id uuid, p_playing boolean, p_position_sec double precision)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_room_staff(p_room_id) then raise exception 'only_staff'; end if;
  update public.room_video
     set playing = coalesce(p_playing, playing),
         position_sec = greatest(coalesce(p_position_sec, 0), 0),
         updated_at = clock_timestamp()
   where room_id = p_room_id;
  if not found then raise exception 'no_video'; end if;
end $$;

create or replace function public.room_video_clear(p_room_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_prev int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_room_staff(p_room_id) then raise exception 'only_staff'; end if;
  delete from public.room_video where room_id = p_room_id returning prev_seat_count into v_prev;
  if v_prev is null then return null; end if;
  update public.rooms set seat_count = v_prev where id = p_room_id and mode = 'multi_audio';
  return v_prev;
end $$;

revoke all on function public.room_video_set(uuid, text, text, text, text, int, boolean, int) from public, anon;
revoke all on function public.room_video_control(uuid, boolean, double precision) from public, anon;
revoke all on function public.room_video_clear(uuid) from public, anon;
grant execute on function public.room_video_set(uuid, text, text, text, text, int, boolean, int) to authenticated;
grant execute on function public.room_video_control(uuid, boolean, double precision) to authenticated;
grant execute on function public.room_video_clear(uuid) to authenticated;
grant execute on function public.server_now_ms() to authenticated;

-- 13. Luz RGB de la pantalla de video (anfitrión o moderador).
alter table public.room_video add column if not exists rgb_on boolean not null default true;
create or replace function public.room_video_rgb(p_room_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_room_staff(p_room_id) then raise exception 'only_staff'; end if;
  update public.room_video set rgb_on = coalesce(p_on, true) where room_id = p_room_id;
  if not found then raise exception 'no_video'; end if;
end $$;
revoke all on function public.room_video_rgb(uuid, boolean) from public, anon;
grant execute on function public.room_video_rgb(uuid, boolean) to authenticated;
-- 14. Salas privadas con contraseña de 6 dígitos (la pone el anfitrión).
create table if not exists public.room_secrets (
  room_id    uuid primary key references public.rooms (id) on delete cascade,
  code_hash  text not null,
  updated_at timestamptz not null default now()
);
alter table public.room_secrets enable row level security;
-- Sin políticas: nadie la lee directamente, solo las funciones de abajo.

create table if not exists public.room_access (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_access enable row level security;

create table if not exists public.room_pass_attempts (
  room_id uuid not null,
  user_id uuid not null,
  at      timestamptz not null default now()
);
alter table public.room_pass_attempts enable row level security;
create index if not exists room_pass_attempts_idx on public.room_pass_attempts (user_id, room_id, at);

create or replace function public.room_set_password(p_room_id uuid, p_code text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_room_host(p_room_id) then raise exception 'only_host'; end if;
  if p_code is null or p_code = '' then
    delete from public.room_secrets where room_id = p_room_id;
    delete from public.room_access where room_id = p_room_id;
    update public.rooms set is_locked = false where id = p_room_id;
    return;
  end if;
  if p_code !~ '^[0-9]{6}$' then raise exception 'invalid_code'; end if;
  insert into public.room_secrets (room_id, code_hash, updated_at)
  values (p_room_id, crypt(p_code, gen_salt('bf')), now())
  on conflict (room_id) do update set code_hash = excluded.code_hash, updated_at = now();
  -- Al cambiar la contraseña, los que habían entrado tienen que volver a escribirla.
  delete from public.room_access where room_id = p_room_id;
  update public.rooms set is_locked = true where id = p_room_id;
end $$;

-- ¿Puedo entrar? Sí si no es privada, si soy anfitrión/moderador, del equipo, o ya puse la contraseña.
create or replace function public.room_can_enter(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not r.is_locked from public.rooms r where r.id = p_room_id), true)
      or public.is_room_staff(p_room_id)
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.team_role in ('owner', 'admin'))
      or exists (select 1 from public.room_access a where a.room_id = p_room_id and a.user_id = auth.uid());
$$;

create or replace function public.room_enter_password(p_room_id uuid, p_code text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  v_hash text;
  v_recent int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select count(*) into v_recent from public.room_pass_attempts
   where user_id = auth.uid() and room_id = p_room_id and at > now() - interval '5 minutes';
  if v_recent >= 5 then raise exception 'too_many_attempts'; end if;
  select code_hash into v_hash from public.room_secrets where room_id = p_room_id;
  if v_hash is null then return true; end if;
  if crypt(coalesce(p_code, ''), v_hash) = v_hash then
    insert into public.room_access (room_id, user_id) values (p_room_id, auth.uid()) on conflict do nothing;
    return true;
  end if;
  insert into public.room_pass_attempts (room_id, user_id) values (p_room_id, auth.uid());
  return false;
end $$;

revoke all on function public.room_set_password(uuid, text) from public, anon;
revoke all on function public.room_can_enter(uuid) from public, anon;
revoke all on function public.room_enter_password(uuid, text) from public, anon;
grant execute on function public.room_set_password(uuid, text) to authenticated;
grant execute on function public.room_can_enter(uuid) to authenticated;
grant execute on function public.room_enter_password(uuid, text) to authenticated;

-- 15. Marcos de multi-cámara (tienda): ref_id 'cam-*' se guarda en profiles.camera_frame_id.
alter table public.profiles add column if not exists camera_frame_id text;
insert into public.store_items (id, name, kind, ref_id, price_coins, duration_days, emoji) values
  ('s-camframe-celestial', 'Cámara Celestial', 'frame', 'cam-celestial', 6000, 30, '🔮'),
  ('s-camframe-royal', 'Cámara Real Latino', 'frame', 'cam-royal', 12000, 30, '👑'),
  ('s-camframe-gold-star', 'Cámara Estrella Dorada', 'frame', 'cam-gold-star', 8000, 30, '⭐')
on conflict (id) do nothing;
-- 16. PK real entre dos salas: invitación (aceptar/rechazar), puntos por regalos, voz entre anfitriones y silenciar al rival.
create table if not exists public.pk_matches (
  id           uuid primary key default gen_random_uuid(),
  room_a       uuid not null references public.rooms (id) on delete cascade,
  room_b       uuid not null references public.rooms (id) on delete cascade,
  host_a       uuid not null references public.profiles (id) on delete cascade,
  host_b       uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'cancelled', 'ended')),
  duration_sec int not null default 300 check (duration_sec between 60 and 1800),
  started_at   timestamptz,
  ends_at      timestamptz,
  voice        text not null default 'off' check (voice in ('off', 'requested_a', 'requested_b', 'on')),
  mute_a       boolean not null default false,
  mute_b       boolean not null default false,
  created_at   timestamptz not null default now(),
  check (room_a <> room_b)
);
create index if not exists pk_matches_a_idx on public.pk_matches (room_a, status);
create index if not exists pk_matches_b_idx on public.pk_matches (room_b, status);
alter table public.pk_matches enable row level security;
drop policy if exists "pk_matches_select" on public.pk_matches;
create policy "pk_matches_select" on public.pk_matches for select to authenticated using (true);

-- Vence invitaciones viejas (2 min) y PK terminados hace rato.
create or replace function public._pk_housekeeping() returns void language sql security definer set search_path = public as $$
  update public.pk_matches set status = 'cancelled' where status = 'pending' and created_at < now() - interval '2 minutes';
  update public.pk_matches set status = 'ended' where status = 'active' and ends_at < now() - interval '3 minutes';
$$;

create or replace function public.pk_invite(p_from_room uuid, p_to_room uuid, p_duration int)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_from public.rooms;
  v_to public.rooms;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public._pk_housekeeping();
  select * into v_from from public.rooms where id = p_from_room;
  if not found or v_from.host_id <> auth.uid() then raise exception 'only_host'; end if;
  select * into v_to from public.rooms where id = p_to_room;
  if not found or v_to.is_closed then raise exception 'room_closed'; end if;
  if v_to.is_house or v_from.is_house then raise exception 'house_room'; end if;
  if exists (select 1 from public.pk_matches where status in ('pending', 'active')
             and (room_a in (p_from_room, p_to_room) or room_b in (p_from_room, p_to_room))) then
    raise exception 'busy';
  end if;
  insert into public.pk_matches (room_a, room_b, host_a, host_b, duration_sec)
  values (p_from_room, p_to_room, v_from.host_id, v_to.host_id, greatest(60, least(1800, coalesce(p_duration, 300))))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.pk_respond(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v public.pk_matches;
begin
  select * into v from public.pk_matches where id = p_id for update;
  if not found or v.status <> 'pending' then raise exception 'not_pending'; end if;
  if v.host_b <> auth.uid() then raise exception 'only_host'; end if;
  if p_accept then
    update public.pk_matches set status = 'active', started_at = now(), ends_at = now() + make_interval(secs => duration_sec) where id = p_id;
    update public.rooms set is_pk_active = true where id in (v.room_a, v.room_b);
  else
    update public.pk_matches set status = 'rejected' where id = p_id;
  end if;
end $$;

create or replace function public.pk_stop(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.pk_matches;
begin
  select * into v from public.pk_matches where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if auth.uid() not in (v.host_a, v.host_b) then raise exception 'only_host'; end if;
  update public.pk_matches set status = case when status = 'pending' then 'cancelled' else 'ended' end,
         ends_at = case when status = 'active' then least(coalesce(ends_at, now()), now()) else ends_at end,
         voice = 'off'
   where id = p_id and status in ('pending', 'active');
  update public.rooms set is_pk_active = false where id in (v.room_a, v.room_b);
end $$;

-- Voz entre las dos salas: un anfitrión la pide y el otro acepta o rechaza; cualquiera la corta.
create or replace function public.pk_voice(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v public.pk_matches;
  me text;
begin
  select * into v from public.pk_matches where id = p_id for update;
  if not found or v.status <> 'active' then raise exception 'not_active'; end if;
  me := case when auth.uid() = v.host_a then 'a' when auth.uid() = v.host_b then 'b' else null end;
  if me is null then raise exception 'only_host'; end if;
  if p_action = 'request' then
    if v.voice = 'off' then update public.pk_matches set voice = 'requested_' || me where id = p_id; end if;
  elsif p_action = 'accept' then
    if v.voice = 'requested_' || (case when me = 'a' then 'b' else 'a' end) then update public.pk_matches set voice = 'on' where id = p_id; end if;
  elsif p_action in ('reject', 'stop') then
    update public.pk_matches set voice = 'off' where id = p_id;
  else
    raise exception 'bad_action';
  end if;
end $$;

-- El anfitrión silencia (o vuelve a oír) al rival en SU sala.
create or replace function public.pk_mute(p_id uuid, p_muted boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v public.pk_matches;
begin
  select * into v from public.pk_matches where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if auth.uid() = v.host_a then update public.pk_matches set mute_a = coalesce(p_muted, false) where id = p_id;
  elsif auth.uid() = v.host_b then update public.pk_matches set mute_b = coalesce(p_muted, false) where id = p_id;
  else raise exception 'only_host'; end if;
end $$;

-- PK actual de una sala, con los puntos (regalos recibidos en cada sala durante el PK).
create or replace function public.pk_current(p_room uuid)
returns table (
  id uuid, room_a uuid, room_b uuid, host_a uuid, host_b uuid, status text, duration_sec int,
  started_at timestamptz, ends_at timestamptz, voice text, mute_a boolean, mute_b boolean,
  score_a bigint, score_b bigint, now_ms double precision
) language plpgsql security definer set search_path = public as $$
begin
  perform public._pk_housekeeping();
  return query
  select b.id, b.room_a, b.room_b, b.host_a, b.host_b, b.status, b.duration_sec, b.started_at, b.ends_at, b.voice, b.mute_a, b.mute_b,
         coalesce((select sum(g.total_coins) from public.gift_transactions g where g.room_id = b.room_a and b.started_at is not null and g.created_at between b.started_at and b.ends_at), 0)::bigint,
         coalesce((select sum(g.total_coins) from public.gift_transactions g where g.room_id = b.room_b and b.started_at is not null and g.created_at between b.started_at and b.ends_at), 0)::bigint,
         (extract(epoch from clock_timestamp()) * 1000)::double precision
    from public.pk_matches b
   where (b.room_a = p_room or b.room_b = p_room)
     and (b.status in ('pending', 'active') or (b.status = 'ended' and b.ends_at > now() - interval '3 minutes'))
   order by b.created_at desc
   limit 1;
end $$;

revoke all on function public._pk_housekeeping() from public, anon, authenticated;
revoke all on function public.pk_invite(uuid, uuid, int) from public, anon;
revoke all on function public.pk_respond(uuid, boolean) from public, anon;
revoke all on function public.pk_stop(uuid) from public, anon;
revoke all on function public.pk_voice(uuid, text) from public, anon;
revoke all on function public.pk_mute(uuid, boolean) from public, anon;
revoke all on function public.pk_current(uuid) from public, anon;
grant execute on function public.pk_invite(uuid, uuid, int) to authenticated;
grant execute on function public.pk_respond(uuid, boolean) to authenticated;
grant execute on function public.pk_stop(uuid) to authenticated;
grant execute on function public.pk_voice(uuid, text) to authenticated;
grant execute on function public.pk_mute(uuid, boolean) to authenticated;
grant execute on function public.pk_current(uuid) to authenticated;
-- 17. Racha de PK: PK ganados seguidos por sala (al perder vuelve a 0; el empate no la cambia).
alter table public.rooms add column if not exists pk_streak int not null default 0;
alter table public.pk_matches add column if not exists settled boolean not null default false;

create or replace function public._pk_settle() returns void language plpgsql security definer set search_path = public as $$
declare
  m record;
  sa bigint;
  sb bigint;
begin
  for m in
    select * from public.pk_matches
     where not settled and started_at is not null
       and (status = 'ended' or (status = 'active' and ends_at <= now()))
     for update skip locked
  loop
    select coalesce(sum(total_coins), 0) into sa from public.gift_transactions where room_id = m.room_a and created_at between m.started_at and m.ends_at;
    select coalesce(sum(total_coins), 0) into sb from public.gift_transactions where room_id = m.room_b and created_at between m.started_at and m.ends_at;
    if sa > sb then
      update public.rooms set pk_streak = pk_streak + 1 where id = m.room_a;
      update public.rooms set pk_streak = 0 where id = m.room_b;
    elsif sb > sa then
      update public.rooms set pk_streak = pk_streak + 1 where id = m.room_b;
      update public.rooms set pk_streak = 0 where id = m.room_a;
    end if;
    update public.pk_matches set settled = true, status = 'ended', voice = 'off' where id = m.id;
    update public.rooms set is_pk_active = false where id in (m.room_a, m.room_b);
  end loop;
end $$;

create or replace function public._pk_housekeeping() returns void language plpgsql security definer set search_path = public as $$
begin
  update public.pk_matches set status = 'cancelled' where status = 'pending' and created_at < now() - interval '2 minutes';
  perform public._pk_settle();
end $$;

-- Rachas actuales de dos salas (para mostrarlas en el PK).
create or replace function public.pk_streaks(p_a uuid, p_b uuid)
returns table (room_id uuid, streak int) language sql stable security definer set search_path = public as $$
  select id, pk_streak from public.rooms where id in (p_a, p_b);
$$;
revoke all on function public._pk_settle() from public, anon, authenticated;
revoke all on function public.pk_streaks(uuid, uuid) from public, anon;
grant execute on function public.pk_streaks(uuid, uuid) to authenticated;
-- 18. Banners de eventos (los cambia el dueño desde el panel), buscar por ID y dar marcos.
create table if not exists public.banners (
  id         uuid primary key default gen_random_uuid(),
  image_url  text not null,
  title      text not null default '',
  link       text not null default '',
  sort       int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.banners enable row level security;
create policy "banners_select" on public.banners for select to authenticated using (active or public.is_platform_admin());

create or replace function public.admin_save_banner(p_id uuid, p_image text, p_title text, p_link text, p_sort int, p_active boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform public._need_team(true);
  if p_id is null then
    insert into public.banners (image_url, title, link, sort, active) values (p_image, coalesce(p_title, ''), coalesce(p_link, ''), coalesce(p_sort, 0), coalesce(p_active, true)) returning id into v;
  else
    update public.banners set image_url = coalesce(nullif(p_image, ''), image_url), title = coalesce(p_title, title), link = coalesce(p_link, link),
      sort = coalesce(p_sort, sort), active = coalesce(p_active, active) where id = p_id returning id into v;
  end if;
  perform public._audit('banner', null, coalesce(p_title, ''));
  return v;
end $$;

create or replace function public.admin_delete_banner(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  delete from public.banners where id = p_id;
  perform public._audit('banner borrado', null, p_id::text);
end $$;

-- Buscar una cuenta por su ID (personalizado, los 8 caracteres que se ven en el perfil, o el ID completo).
create or replace function public.admin_find_user(p_q text) returns json
language plpgsql stable security definer set search_path = public as $$
declare q text := upper(trim(coalesce(p_q, '')));
begin
  perform public._need_team(false);
  return (select json_agg(row_to_json(t)) from (
    select p.id, p.display_name, p.avatar_url, p.team_role, p.badge, p.agency_name, p.display_id, p.frame_id, p.camera_frame_id
      from public.profiles p
     where upper(coalesce(p.display_id, '')) = q
        or upper(right(replace(p.id::text, '-', ''), 8)) = replace(q, '-', '')
        or p.id::text = lower(trim(p_q))
     limit 5) t);
end $$;

-- Dar un marco (de perfil o de cámara) por N días.
create or replace function public.admin_give_frame(p_user uuid, p_item text, p_days int) returns void
language plpgsql security definer set search_path = public as $$
declare v public.store_items;
begin
  perform public._need_team(true);
  select * into v from public.store_items where id = p_item and kind = 'frame';
  if not found then raise exception 'item_not_found'; end if;
  insert into public.user_items (user_id, item_id, expires_at)
  values (p_user, p_item, now() + make_interval(days => greatest(1, coalesce(p_days, 30))))
  on conflict (user_id, item_id) do update set expires_at = greatest(public.user_items.expires_at, now()) + make_interval(days => greatest(1, coalesce(p_days, 30)));
  if v.ref_id like 'cam-%' then update public.profiles set camera_frame_id = v.ref_id where id = p_user;
  else update public.profiles set frame_id = v.ref_id where id = p_user; end if;
  perform public._audit('dar marco', p_user, v.name || ' · ' || coalesce(p_days, 30) || ' días');
end $$;

revoke all on function public.admin_save_banner(uuid, text, text, text, int, boolean) from public, anon;
revoke all on function public.admin_delete_banner(uuid) from public, anon;
revoke all on function public.admin_find_user(text) from public, anon;
revoke all on function public.admin_give_frame(uuid, text, int) from public, anon;
grant execute on function public.admin_save_banner(uuid, text, text, text, int, boolean) to authenticated;
grant execute on function public.admin_delete_banner(uuid) to authenticated;
grant execute on function public.admin_find_user(text) to authenticated;
grant execute on function public.admin_give_frame(uuid, text, int) to authenticated;
-- 19. Tarjeta de perfil: fondo GIF que pone el equipo por ID + estadísticas públicas.
alter table public.profiles add column if not exists card_bg_url text;

create or replace function public.profile_card(p_user uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'display_id', p.display_id,
    'card_bg_url', p.card_bg_url,
    'gender', p.gender,
    'followers', (select count(*) from public.follows f where f.following_id = p.id),
    'following', (select count(*) from public.follows f where f.follower_id = p.id),
    'received', coalesce((select sum(total_coins) from public.gift_transactions g where g.receiver_id = p.id), 0),
    'sent', coalesce((select sum(total_coins) from public.gift_transactions g where g.sender_id = p.id), 0),
    'badges', coalesce((select json_agg(json_build_object('name', b.name, 'image_url', b.image_url)) from public.user_badges ub join public.badges b on b.id = ub.badge_id where ub.user_id = p.id), '[]'::json))
  from public.profiles p where p.id = p_user;
$$;

create or replace function public.admin_set_card_bg(p_user uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._need_team(true);
  update public.profiles set card_bg_url = nullif(p_url, '') where id = p_user;
  perform public._audit('fondo de tarjeta', p_user, coalesce(p_url, 'quitado'));
end $$;

revoke all on function public.profile_card(uuid) from public, anon;
revoke all on function public.admin_set_card_bg(uuid, text) from public, anon;
grant execute on function public.profile_card(uuid) to authenticated;
grant execute on function public.admin_set_card_bg(uuid, text) to authenticated;
-- 20. Dados y ruleta: el anfitrión/moderador activa uno a la vez; la ruleta se sortea en el servidor.
alter table public.rooms add column if not exists fun_mode text not null default 'none' check (fun_mode in ('none', 'dice', 'roulette'));

create or replace function public.set_room_fun(p_room uuid, p_mode text) returns text
language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_mode not in ('none', 'dice', 'roulette') then raise exception 'invalid_mode'; end if;
  if not public.is_room_staff(p_room) then raise exception 'only_host'; end if;
  select fun_mode into cur from public.rooms where id = p_room for update;
  if not found then raise exception 'room_not_found'; end if;
  -- No se pueden tener los dos: primero se desactiva uno y luego se activa el otro.
  if p_mode <> 'none' and cur <> 'none' and cur <> p_mode then raise exception 'other_active'; end if;
  update public.rooms set fun_mode = p_mode where id = p_room;
  return p_mode;
end $$;

create table if not exists public.roulette_spins (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  number     text not null check (number ~ '^[0-9]{3}$'),
  created_at timestamptz not null default now()
);
create index if not exists roulette_spins_room_idx on public.roulette_spins (room_id, created_at desc);
alter table public.roulette_spins enable row level security;
drop policy if exists "roulette_select" on public.roulette_spins;
create policy "roulette_select" on public.roulette_spins for select to authenticated using (true);

-- Sorteo en el servidor: 3 dígitos independientes y uniformes (0-9) con bytes aleatorios criptográficos.
create or replace function public.spin_roulette(p_room uuid) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare d int[] := '{}'; b bytea; v int; n text; sid uuid; last timestamptz;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if (select fun_mode from public.rooms where id = p_room) is distinct from 'roulette' then raise exception 'roulette_off'; end if;
  select max(created_at) into last from public.roulette_spins where user_id = auth.uid();
  if last is not null and last > now() - interval '4 seconds' then raise exception 'too_fast'; end if;
  while coalesce(array_length(d, 1), 0) < 3 loop
    b := gen_random_bytes(1);
    v := get_byte(b, 0);
    if v < 250 then d := d || (v % 10); end if; -- se descarta 250..255 para no tener sesgo
  end loop;
  n := d[1]::text || d[2]::text || d[3]::text;
  insert into public.roulette_spins (room_id, user_id, number) values (p_room, auth.uid(), n) returning id into sid;
  return json_build_object('id', sid, 'number', n);
end $$;

revoke all on function public.set_room_fun(uuid, text) from public, anon;
revoke all on function public.spin_roulette(uuid) from public, anon;
grant execute on function public.set_room_fun(uuid, text) to authenticated;
grant execute on function public.spin_roulette(uuid) to authenticated;
-- 21. Compras reales de monedas (Google Play / App Store), verificadas en el servidor.
create table if not exists public.iap_products (
  product_id text primary key,
  coins      int not null check (coins > 0),
  bonus      int not null default 0 check (bonus >= 0),
  price_usd  numeric(8, 2) not null,
  active     boolean not null default true
);
insert into public.iap_products (product_id, coins, bonus, price_usd) values
  ('lcr.coins.70', 70, 0, 0.99), ('lcr.coins.350', 350, 20, 4.99), ('lcr.coins.700', 700, 50, 9.99),
  ('lcr.coins.2100', 2100, 200, 29.99), ('lcr.coins.7000', 7000, 900, 99.99)
on conflict (product_id) do nothing;
alter table public.iap_products enable row level security;
drop policy if exists "iap_products_select" on public.iap_products;
create policy "iap_products_select" on public.iap_products for select to authenticated using (true);

create table if not exists public.iap_purchases (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  platform       text not null check (platform in ('android', 'ios')),
  product_id     text not null references public.iap_products (product_id),
  purchase_token text not null unique,
  order_id       text,
  coins          int not null,
  created_at     timestamptz not null default now()
);
create index if not exists iap_purchases_user_idx on public.iap_purchases (user_id, created_at desc);
alter table public.iap_purchases enable row level security;
drop policy if exists "iap_purchases_select_own" on public.iap_purchases;
create policy "iap_purchases_select_own" on public.iap_purchases for select to authenticated using (user_id = auth.uid());

-- Solo la Edge Function verify-purchase (service_role) puede acreditar. Cada compra (token) se acredita una sola vez.
create or replace function public.iap_credit(p_user uuid, p_platform text, p_product text, p_token text, p_order text) returns json
language plpgsql security definer set search_path = public as $$
declare pr public.iap_products; total int; inserted uuid; bal bigint;
begin
  select * into pr from public.iap_products where product_id = p_product and active;
  if not found then raise exception 'unknown_product'; end if;
  total := pr.coins + pr.bonus;
  insert into public.iap_purchases (user_id, platform, product_id, purchase_token, order_id, coins)
  values (p_user, p_platform, p_product, p_token, p_order, total)
  on conflict (purchase_token) do nothing returning id into inserted;
  if inserted is null then
    select coins into bal from public.wallets where user_id = p_user;
    return json_build_object('credited', false, 'already', true, 'coins', 0, 'balance', bal);
  end if;
  update public.wallets set coins = coins + total, total_recharged = total_recharged + total, updated_at = now()
   where user_id = p_user returning coins into bal;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (p_user, 'recharge', total, 'coins', 'Recarga ' || pr.coins || case when pr.bonus > 0 then ' + ' || pr.bonus || ' bonus' else '' end);
  return json_build_object('credited', true, 'already', false, 'coins', total, 'balance', bal);
end $$;
revoke all on function public.iap_credit(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.iap_credit(uuid, text, text, text, text) to service_role;
-- 22. Filtro automático de palabras en el chat (lista editable desde el panel).
create table if not exists public.chat_banned_words (
  word       text primary key check (char_length(word) between 2 and 40),
  created_at timestamptz not null default now()
);
alter table public.chat_banned_words enable row level security;
drop policy if exists "banned_words_select" on public.chat_banned_words;
create policy "banned_words_select" on public.chat_banned_words for select to authenticated using (true);
insert into public.chat_banned_words (word) values
  ('puta'), ('puto'), ('pendejo'), ('pendeja'), ('mierda'), ('verga'), ('pinche'), ('cabron'), ('cabrón'), ('culero'),
  ('maricon'), ('maricón'), ('zorra'), ('perra'), ('estupido'), ('estúpido'), ('idiota'), ('imbecil'), ('imbécil'),
  ('coño'), ('joder'), ('gilipollas'), ('malparido'), ('hijueputa'), ('hdp'), ('ctm'), ('chinga'), ('chingada'),
  ('porno'), ('nudes'), ('fuck'), ('shit'), ('bitch'), ('onlyfans')
on conflict do nothing;

-- Censura en el servidor (aunque alguien salte la app): cada palabra prohibida se cambia por asteriscos.
create or replace function public.censor_text(p_text text) returns text
language plpgsql stable security definer set search_path = public as $$
declare t text := p_text; w record;
begin
  if t is null or t = '' then return t; end if;
  for w in select word from public.chat_banned_words loop
    t := regexp_replace(t, '(^|[^[:alnum:]])(' || regexp_replace(w.word, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || ')(?=$|[^[:alnum:]])',
                        '\1' || repeat('*', char_length(w.word)), 'gi');
  end loop;
  return t;
end $$;

create or replace function public.chat_censor_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'text' then new.text := public.censor_text(new.text); end if;
  return new;
end $$;
drop trigger if exists chat_censor on public.chat_messages;
create trigger chat_censor before insert on public.chat_messages for each row execute function public.chat_censor_trg();

create or replace function public.admin_set_banned_word(p_word text, p_add boolean) returns void
language plpgsql security definer set search_path = public as $$
declare w text := lower(trim(p_word));
begin
  perform public._need_team(true);
  if char_length(w) < 2 then raise exception 'invalid_word'; end if;
  if p_add then insert into public.chat_banned_words (word) values (w) on conflict do nothing;
  else delete from public.chat_banned_words where word = w; end if;
  perform public._audit(case when p_add then 'palabra prohibida' else 'palabra permitida' end, null, w);
end $$;
revoke all on function public.admin_set_banned_word(text, boolean) from public, anon;
grant execute on function public.admin_set_banned_word(text, boolean) to authenticated;
revoke all on function public.chat_censor_trg() from public, anon, authenticated;
-- 23. Retiro de diamantes a dinero real (el equipo paga a mano y lo marca en el panel).
-- Tasa: 1000 diamantes = US$ 5.00. Mínimo 2000 diamantes. Los diamantes se apartan al pedir y se devuelven si se rechaza.
create table if not exists public.withdrawal_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  diamonds    bigint not null check (diamonds >= 2000),
  usd         numeric(10, 2) not null,
  method      text not null check (method in ('paypal', 'binance', 'bank')),
  account     text not null check (char_length(account) between 4 and 120),
  status      text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  note        text not null default '',
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id)
);
create index if not exists withdrawal_user_idx on public.withdrawal_requests (user_id, created_at desc);
create index if not exists withdrawal_status_idx on public.withdrawal_requests (status, created_at);
alter table public.withdrawal_requests enable row level security;
drop policy if exists "withdrawal_select_own" on public.withdrawal_requests;
create policy "withdrawal_select_own" on public.withdrawal_requests for select to authenticated using (user_id = auth.uid() or public.is_platform_admin());

create or replace function public.request_withdrawal(p_diamonds bigint, p_method text, p_account text) returns json
language plpgsql security definer set search_path = public as $$
declare bal bigint; usd numeric(10, 2); rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_diamonds is null or p_diamonds < 2000 then raise exception 'min_2000'; end if;
  if p_method not in ('paypal', 'binance', 'bank') then raise exception 'invalid_method'; end if;
  if char_length(trim(coalesce(p_account, ''))) < 4 then raise exception 'invalid_account'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = auth.uid() and status = 'pending') then raise exception 'pending_exists'; end if;
  update public.wallets set diamonds = diamonds - p_diamonds, updated_at = now()
   where user_id = auth.uid() and diamonds >= p_diamonds returning diamonds into bal;
  if not found then raise exception 'insufficient_diamonds'; end if;
  usd := round(p_diamonds * 5.0 / 1000, 2);
  insert into public.withdrawal_requests (user_id, diamonds, usd, method, account)
  values (auth.uid(), p_diamonds, usd, p_method, trim(p_account)) returning id into rid;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (auth.uid(), 'exchange', -p_diamonds, 'diamonds', 'Retiro solicitado: US$ ' || usd);
  return json_build_object('id', rid, 'usd', usd, 'diamonds', bal);
end $$;

create or replace function public.admin_withdrawals(p_status text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._need_team(true);
  return coalesce((select json_agg(row_to_json(t)) from (
    select w.*, p.display_name, p.avatar_url, p.display_id
      from public.withdrawal_requests w join public.profiles p on p.id = w.user_id
     where p_status is null or w.status = p_status
     order by w.created_at desc limit 200) t), '[]'::json);
end $$;

create or replace function public.admin_review_withdrawal(p_id uuid, p_paid boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare w public.withdrawal_requests;
begin
  perform public._need_team(true);
  select * into w from public.withdrawal_requests where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if w.status <> 'pending' then raise exception 'already_reviewed'; end if;
  update public.withdrawal_requests set status = case when p_paid then 'paid' else 'rejected' end, note = coalesce(p_note, ''),
         reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
  if not p_paid then
    update public.wallets set diamonds = diamonds + w.diamonds, updated_at = now() where user_id = w.user_id;
    insert into public.transactions (user_id, type, amount, currency, description)
    values (w.user_id, 'exchange', w.diamonds, 'diamonds', 'Retiro rechazado: diamantes devueltos');
  end if;
  perform public._audit(case when p_paid then 'retiro pagado' else 'retiro rechazado' end, w.user_id, 'US$ ' || w.usd || ' · ' || coalesce(p_note, ''));
end $$;

revoke all on function public.request_withdrawal(bigint, text, text) from public, anon;
revoke all on function public.admin_withdrawals(text) from public, anon;
revoke all on function public.admin_review_withdrawal(uuid, boolean, text) from public, anon;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;
grant execute on function public.admin_withdrawals(text) to authenticated;
grant execute on function public.admin_review_withdrawal(uuid, boolean, text) to authenticated;

-- 24. Diseño y forma de asientos (multi-audio), elegidos al crear la sala.
alter table public.rooms add column if not exists seat_layout text not null default 'grid' check (seat_layout in ('grid', 'circle', 'pyramid', 'stage', 'arc'));
alter table public.rooms add column if not exists seat_shape text not null default 'circle' check (seat_shape in ('circle', 'heart'));
alter table public.rooms add column if not exists camera_layout text not null default 'grid' check (camera_layout in ('grid', 'spotlight', 'mosaic'));

-- 22. Contador de regalos en los asientos (el anfitrión o un administrador lo enciende o apaga).
alter table public.rooms add column if not exists gift_counter boolean not null default true;
alter table public.rooms add column if not exists gift_counter_since timestamptz;

create or replace function public.set_room_gift_counter(p_room uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_room_staff(p_room) then raise exception 'only_host'; end if;
  -- Al encenderlo, el contador empieza de cero.
  update public.rooms
     set gift_counter = p_on,
         gift_counter_since = case when p_on then now() else gift_counter_since end
   where id = p_room;
  if not found then raise exception 'room_not_found'; end if;
  return p_on;
end $$;

create or replace function public.room_gift_totals(p_room uuid)
returns table (user_id uuid, total bigint)
language sql stable security definer set search_path = public as $$
  select g.receiver_id, sum(g.total_coins)::bigint
    from public.gift_transactions g
   where g.room_id = p_room
     and g.created_at >= coalesce((select r.gift_counter_since from public.rooms r where r.id = p_room), '-infinity'::timestamptz)
   group by g.receiver_id;
$$;

revoke all on function public.set_room_gift_counter(uuid, boolean) from public, anon;
revoke all on function public.room_gift_totals(uuid) from public, anon;
grant execute on function public.set_room_gift_counter(uuid, boolean) to authenticated;
grant execute on function public.room_gift_totals(uuid) to authenticated;

-- 23. Stickers propios (hasta 15 por usuario) para enviar en el chat de las salas.
create table if not exists public.user_stickers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  url        text not null check (char_length(url) between 10 and 600),
  created_at timestamptz not null default now()
);
create index if not exists user_stickers_user_idx on public.user_stickers (user_id, created_at);
alter table public.user_stickers enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'user_stickers' and policyname = 'user_stickers_select_own') then
    create policy "user_stickers_select_own" on public.user_stickers for select to authenticated using (user_id = auth.uid());
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'user_stickers' and policyname = 'user_stickers_insert_own') then
    create policy "user_stickers_insert_own" on public.user_stickers for insert to authenticated
  with check (user_id = auth.uid() and url like '%/storage/v1/object/public/chat/' || auth.uid()::text || '/%');
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'user_stickers' and policyname = 'user_stickers_delete_own') then
    create policy "user_stickers_delete_own" on public.user_stickers for delete to authenticated using (user_id = auth.uid());
  end if;
end $$;

create or replace function public.user_stickers_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('stickers:' || new.user_id::text));
  if (select count(*) from public.user_stickers where user_id = new.user_id) >= 15 then
    raise exception 'sticker_limit';
  end if;
  return new;
end $$;
create or replace trigger user_stickers_limit_trg before insert on public.user_stickers
  for each row execute function public.user_stickers_limit();

-- Los stickers del chat se guardan como imagen marcada.
alter table public.chat_messages add column if not exists is_sticker boolean not null default false;

-- 24. Chat global (todas las salas). Cada mensaje cuesta monedas y tiene máximo 116 caracteres.
create table if not exists public.global_chat_settings (
  id    boolean primary key default true check (id),
  price int not null default 10 check (price between 0 and 100000)
);
insert into public.global_chat_settings (id, price) values (true, 10) on conflict (id) do nothing;
alter table public.global_chat_settings enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'global_chat_settings' and policyname = 'global_chat_settings_select') then
    create policy "global_chat_settings_select" on public.global_chat_settings for select to authenticated using (true);
  end if;
end $$;
revoke insert, update, delete on public.global_chat_settings from anon, authenticated;

create table if not exists public.global_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 116),
  price      int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists global_messages_created_idx on public.global_messages (created_at desc);
alter table public.global_messages enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'global_messages' and policyname = 'global_messages_select') then
    create policy "global_messages_select" on public.global_messages for select to authenticated using (created_at > now() - interval '3 days');
  end if;
end $$;
revoke insert, update, delete on public.global_messages from anon, authenticated;
do $$ begin alter publication supabase_realtime add table public.global_messages; exception when duplicate_object then null; when undefined_object then null; end $$;

-- Envía un mensaje global: cobra el precio y lo publica (máximo 1 cada 3 segundos por usuario).
create or replace function public.send_global_message(p_text text) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_text text := btrim(coalesce(p_text, ''));
  v_price int;
  v_balance bigint;
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if char_length(v_text) < 1 then raise exception 'empty'; end if;
  if char_length(v_text) > 116 then raise exception 'too_long'; end if;
  perform pg_advisory_xact_lock(hashtext('global:' || v_user::text));
  if exists (select 1 from public.global_messages where user_id = v_user and created_at > now() - interval '3 seconds') then
    raise exception 'too_fast';
  end if;
  select price into v_price from public.global_chat_settings where id;
  v_price := coalesce(v_price, 10);
  if v_price > 0 then
    update public.wallets set coins = coins - v_price, updated_at = now()
     where user_id = v_user and coins >= v_price
     returning coins into v_balance;
    if not found then raise exception 'insufficient_coins'; end if;
  else
    select coins into v_balance from public.wallets where user_id = v_user;
  end if;
  insert into public.global_messages (user_id, text, price) values (v_user, v_text, v_price) returning id into v_id;
  return json_build_object('id', v_id, 'balance', v_balance, 'price', v_price);
end $$;
revoke all on function public.send_global_message(text) from public, anon;
grant execute on function public.send_global_message(text) to authenticated;

-- 25. Informes de cierres inesperados de la app (solo se pueden enviar; los lee el equipo).
create table if not exists public.app_crash_reports (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid default auth.uid() references public.profiles (id) on delete set null,
  platform   text,
  report     text not null check (char_length(report) between 1 and 8000),
  created_at timestamptz not null default now()
);
alter table public.app_crash_reports enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'app_crash_reports' and policyname = 'app_crash_reports_insert') then
    create policy "app_crash_reports_insert" on public.app_crash_reports for insert to authenticated with check (user_id = auth.uid());
  end if;
end $$;

-- 26. Si una sala se cierra, su PK (pendiente o en curso) se cancela automáticamente.
create or replace function public.rooms_close_cancel_pk() returns trigger
language plpgsql security definer set search_path = public as $$
declare v public.pk_matches;
begin
  if new.is_closed and not coalesce(old.is_closed, false) then
    for v in select * from public.pk_matches where (room_a = new.id or room_b = new.id) and status in ('pending', 'active') for update loop
      update public.pk_matches
         set status = 'cancelled',
             ends_at = case when v.status = 'active' then least(coalesce(v.ends_at, now()), now()) else v.ends_at end,
             voice = 'off'
       where id = v.id;
      update public.rooms set is_pk_active = false where id in (v.room_a, v.room_b);
    end loop;
  end if;
  return new;
end $$;
create or replace trigger rooms_close_cancel_pk_trg after update of is_closed on public.rooms
  for each row execute function public.rooms_close_cancel_pk();

-- 27. Ruleta de castigo del PK personalizada por cada sala (null = la lista normal).
alter table public.rooms add column if not exists pk_punishments jsonb;

-- 28. Latido del anfitrión: cuenta de personas en la sala y cierre automático si el anfitrión
--     cierra la app y no vuelve en 2 minutos.
alter table public.rooms add column if not exists host_last_seen timestamptz;

create or replace function public.room_heartbeat(p_room uuid, p_viewers int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  -- Anfitrión: latido + número de personas. Sala oficial: cualquiera de los presentes actualiza el número.
  update public.rooms
     set host_last_seen = case when host_id = auth.uid() then now() else host_last_seen end,
         viewer_count = greatest(0, least(coalesce(p_viewers, 0), 100000))
   where id = p_room and not is_closed and (host_id = auth.uid() or coalesce(is_house, false));
end $$;
revoke all on function public.room_heartbeat(uuid, int) from public, anon;
grant execute on function public.room_heartbeat(uuid, int) to authenticated;

-- Cierra las salas cuyo anfitrión lleva más de 2 minutos sin dar señal (no toca la sala oficial).
create or replace function public.close_stale_rooms() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.rooms
     set is_closed = true, viewer_count = 0
   where not is_closed and not coalesce(is_house, false)
     and (host_last_seen < now() - interval '2 minutes'
          -- Salas de versiones viejas de la app (sin latido): se cierran tras 12 horas.
          or (host_last_seen is null and created_at < now() - interval '12 hours'));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.close_stale_rooms() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('close-stale-rooms', '* * * * *', 'select public.close_stale_rooms()')
 where not exists (select 1 from cron.job where jobname = 'close-stale-rooms');

-- 29. Economía: la PRIMERA recarga de cada usuario da el doble de monedas.
create or replace function public.iap_credit(p_user uuid, p_platform text, p_product text, p_token text, p_order text) returns json
language plpgsql security definer set search_path = public as $$
declare pr public.iap_products; total int; extra int := 0; inserted uuid; bal bigint; first boolean;
begin
  select * into pr from public.iap_products where product_id = p_product and active;
  if not found then raise exception 'unknown_product'; end if;
  perform pg_advisory_xact_lock(hashtext('iap:' || p_user::text));
  first := not exists (select 1 from public.iap_purchases where user_id = p_user);
  if first then extra := pr.coins; end if;
  total := pr.coins + pr.bonus + extra;
  insert into public.iap_purchases (user_id, platform, product_id, purchase_token, order_id, coins)
  values (p_user, p_platform, p_product, p_token, p_order, total)
  on conflict (purchase_token) do nothing returning id into inserted;
  if inserted is null then
    select coins into bal from public.wallets where user_id = p_user;
    return json_build_object('credited', false, 'already', true, 'coins', 0, 'balance', bal);
  end if;
  update public.wallets set coins = coins + total, total_recharged = total_recharged + total, updated_at = now()
   where user_id = p_user returning coins into bal;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (p_user, 'recharge', total, 'coins', 'Recarga ' || pr.coins
          || case when pr.bonus > 0 then ' + ' || pr.bonus || ' bonus' else '' end
          || case when extra > 0 then ' + ' || extra || ' primera recarga x2' else '' end);
  return json_build_object('credited', true, 'already', false, 'coins', total, 'balance', bal, 'first_bonus', extra);
end $$;
revoke all on function public.iap_credit(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.iap_credit(uuid, text, text, text, text) to service_role;

-- ¿Ya hizo su primera recarga? (para mostrar la promo "x2" en la billetera)
create or replace function public.has_recharged() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.iap_purchases where user_id = auth.uid());
$$;
revoke all on function public.has_recharged() from public, anon;
grant execute on function public.has_recharged() to authenticated;

-- 30. Cambio de diamantes por monedas en el servidor (90%; antes solo cambiaba en el teléfono).
create or replace function public.exchange_diamonds(p_amount int) returns json
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_coins int; w public.wallets;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if p_amount is null or p_amount < 10 or p_amount > 10000000 then raise exception 'invalid_amount'; end if;
  v_coins := floor(p_amount * 0.9);
  update public.wallets set diamonds = diamonds - p_amount, coins = coins + v_coins, updated_at = now()
   where user_id = v_user and diamonds >= p_amount
   returning * into w;
  if not found then raise exception 'insufficient_diamonds'; end if;
  insert into public.transactions (user_id, type, amount, currency, description)
  values (v_user, 'exchange', v_coins, 'coins', 'Cambio de ' || p_amount || ' diamantes');
  return json_build_object('coins', w.coins, 'diamonds', w.diamonds, 'got', v_coins);
end $$;
revoke all on function public.exchange_diamonds(int) from public, anon;
grant execute on function public.exchange_diamonds(int) to authenticated;

-- 31. Videollamadas de pago en los chats privados. Quien llama paga por minuto; quien recibe gana diamantes.
create table if not exists public.video_call_settings (
  id            boolean primary key default true check (id),
  price_per_min int not null default 60 check (price_per_min between 0 and 100000),
  callee_share  numeric not null default 0.5 check (callee_share between 0 and 1)
);
insert into public.video_call_settings (id) values (true) on conflict (id) do nothing;
alter table public.video_call_settings enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'video_call_settings' and policyname = 'video_call_settings_select') then
    create policy "video_call_settings_select" on public.video_call_settings for select to authenticated using (true);
  end if;
end $$;
revoke insert, update, delete on public.video_call_settings from anon, authenticated;

create table if not exists public.video_calls (
  id             uuid primary key default gen_random_uuid(),
  caller_id      uuid not null references public.profiles (id) on delete cascade,
  callee_id      uuid not null references public.profiles (id) on delete cascade,
  status         text not null default 'ringing' check (status in ('ringing', 'active', 'declined', 'cancelled', 'missed', 'ended')),
  price_per_min  int not null,
  callee_share   numeric not null,
  minutes_billed int not null default 0,
  created_at     timestamptz not null default now(),
  started_at     timestamptz,
  ended_at       timestamptz
);
create index if not exists video_calls_callee_idx on public.video_calls (callee_id, created_at desc);
create index if not exists video_calls_caller_idx on public.video_calls (caller_id, created_at desc);
alter table public.video_calls enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'video_calls' and policyname = 'video_calls_select_own') then
    create policy "video_calls_select_own" on public.video_calls for select to authenticated using (auth.uid() in (caller_id, callee_id));
  end if;
end $$;
revoke insert, update, delete on public.video_calls from anon, authenticated;
do $$ begin alter publication supabase_realtime add table public.video_calls; exception when duplicate_object then null; when undefined_object then null; end $$;

-- Cobra un minuto a quien llama y paga su parte en diamantes a quien recibe. false = sin saldo.
create or replace function public._call_charge_minute(c public.video_calls) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_dia int;
begin
  if c.price_per_min > 0 then
    update public.wallets set coins = coins - c.price_per_min, updated_at = now()
     where user_id = c.caller_id and coins >= c.price_per_min;
    if not found then return false; end if;
    v_dia := floor(c.price_per_min * c.callee_share);
    if v_dia > 0 then
      update public.wallets set diamonds = diamonds + v_dia, updated_at = now() where user_id = c.callee_id;
    end if;
  end if;
  update public.video_calls set minutes_billed = minutes_billed + 1 where id = c.id;
  return true;
end $$;
revoke all on function public._call_charge_minute(public.video_calls) from public, anon, authenticated;

create or replace function public.call_start(p_callee uuid) returns public.video_calls
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); s public.video_call_settings; c public.video_calls; v_coins bigint;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if p_callee is null or p_callee = v_user then raise exception 'invalid_callee'; end if;
  if not exists (select 1 from public.profiles where id = p_callee) then raise exception 'invalid_callee'; end if;
  select * into s from public.video_call_settings where id;
  select coins into v_coins from public.wallets where user_id = v_user;
  if coalesce(v_coins, 0) < s.price_per_min then raise exception 'insufficient_coins'; end if;
  -- Cuelga llamadas viejas que hayan quedado sonando.
  update public.video_calls set status = 'cancelled', ended_at = now()
   where caller_id = v_user and status = 'ringing';
  if exists (select 1 from public.video_calls where status = 'active' and (caller_id = p_callee or callee_id = p_callee)) then
    raise exception 'busy';
  end if;
  insert into public.video_calls (caller_id, callee_id, price_per_min, callee_share)
  values (v_user, p_callee, s.price_per_min, s.callee_share) returning * into c;
  return c;
end $$;

create or replace function public.call_answer(p_call uuid, p_accept boolean) returns public.video_calls
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); c public.video_calls;
begin
  select * into c from public.video_calls where id = p_call for update;
  if not found or c.callee_id <> v_user then raise exception 'not_found'; end if;
  if c.status <> 'ringing' then return c; end if;
  if c.created_at < now() - interval '60 seconds' then
    update public.video_calls set status = 'missed', ended_at = now() where id = p_call returning * into c;
    return c;
  end if;
  if not p_accept then
    update public.video_calls set status = 'declined', ended_at = now() where id = p_call returning * into c;
    return c;
  end if;
  -- El primer minuto se cobra al contestar.
  if not public._call_charge_minute(c) then
    update public.video_calls set status = 'cancelled', ended_at = now() where id = p_call returning * into c;
    return c;
  end if;
  update public.video_calls set status = 'active', started_at = now() where id = p_call returning * into c;
  return c;
end $$;

-- Cada participante lo llama cada ~20 s: cobra el minuto siguiente cuando toca; sin saldo, la llamada termina.
create or replace function public.call_tick(p_call uuid) returns public.video_calls
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); c public.video_calls;
begin
  select * into c from public.video_calls where id = p_call for update;
  if not found or v_user not in (c.caller_id, c.callee_id) then raise exception 'not_found'; end if;
  if c.status = 'ringing' and c.created_at < now() - interval '60 seconds' then
    update public.video_calls set status = 'missed', ended_at = now() where id = p_call returning * into c;
    return c;
  end if;
  if c.status <> 'active' then return c; end if;
  if now() >= c.started_at + make_interval(mins => c.minutes_billed) - interval '10 seconds' then
    if not public._call_charge_minute(c) then
      update public.video_calls set status = 'ended', ended_at = now() where id = p_call returning * into c;
      return c;
    end if;
    select * into c from public.video_calls where id = p_call;
  end if;
  return c;
end $$;

create or replace function public.call_end(p_call uuid) returns public.video_calls
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); c public.video_calls;
begin
  select * into c from public.video_calls where id = p_call for update;
  if not found or v_user not in (c.caller_id, c.callee_id) then raise exception 'not_found'; end if;
  if c.status = 'ringing' then
    update public.video_calls set status = case when v_user = c.caller_id then 'cancelled' else 'declined' end, ended_at = now()
     where id = p_call returning * into c;
  elsif c.status = 'active' then
    update public.video_calls set status = 'ended', ended_at = now() where id = p_call returning * into c;
  end if;
  return c;
end $$;

-- Limpieza cada minuto: llamadas sin contestar → perdidas; llamadas sin pagar el minuto → terminadas.
create or replace function public.close_stale_calls() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.video_calls set status = 'missed', ended_at = now()
   where status = 'ringing' and created_at < now() - interval '60 seconds';
  update public.video_calls set status = 'ended', ended_at = now()
   where status = 'active' and started_at + make_interval(mins => minutes_billed) < now() - interval '40 seconds';
end $$;
revoke all on function public.close_stale_calls() from public, anon, authenticated;
select cron.schedule('close-stale-calls', '* * * * *', 'select public.close_stale_calls()')
 where not exists (select 1 from cron.job where jobname = 'close-stale-calls');

revoke all on function public.call_start(uuid) from public, anon;
revoke all on function public.call_answer(uuid, boolean) from public, anon;
revoke all on function public.call_tick(uuid) from public, anon;
revoke all on function public.call_end(uuid) from public, anon;
grant execute on function public.call_start(uuid) to authenticated;
grant execute on function public.call_answer(uuid, boolean) to authenticated;
grant execute on function public.call_tick(uuid) to authenticated;
grant execute on function public.call_end(uuid) to authenticated;

-- 32. Perfil: visitas y estadísticas (seguidores, me gusta, visitas, experiencia, sala abierta).
create table if not exists public.profile_visits (
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  visitor_id uuid not null references public.profiles (id) on delete cascade,
  day        date not null default current_date,
  primary key (owner_id, visitor_id, day)
);
alter table public.profile_visits enable row level security;
revoke all on public.profile_visits from anon, authenticated;

create or replace function public.record_profile_visit(p_owner uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_owner is null or p_owner = auth.uid() then return; end if;
  insert into public.profile_visits (owner_id, visitor_id) values (p_owner, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.profile_stats(p_user uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'followers', coalesce(p.followers_count, 0),
    'following', coalesce(p.following_count, 0),
    'likes', (select coalesce(sum(likes_count), 0) from public.moments where author_id = p_user),
    'visits', (select count(*) from public.profile_visits where owner_id = p_user),
    'xp', coalesce(p.xp, 0),
    'level', coalesce(p.level, 1),
    'room_id', (select id from public.rooms where host_id = p_user and not is_closed order by created_at desc limit 1)
  ) from public.profiles p where p.id = p_user
$$;

revoke all on function public.record_profile_visit(uuid) from public, anon;
revoke all on function public.profile_stats(uuid) from public, anon;
grant execute on function public.record_profile_visit(uuid) to authenticated;
grant execute on function public.profile_stats(uuid) to authenticated;
