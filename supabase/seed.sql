-- =====================================================================
-- LATINO CHAT ROOM · Datos de catálogo (ejecutar después de schema.sql)
-- Debe coincidir con src/constants/catalog.ts
-- =====================================================================

insert into public.gifts (id, name, emoji, price, category, animation, vip_only) values
  ('rabano',           'Rábano',            '🥬', 2,    'comida',  'rain',      null),
  ('tomatazo',         'Tomatazo',          '🍅', 3,    'popular', 'rain',      null),
  ('dona-arcoiris',    'Dona Arcoíris',     '🍩', 8,    'comida',  'rain',      null),
  ('berenjena',        'Berenjena',         '🍆', 9,    'comida',  'bounce',    null),
  ('desayuno',         'Desayuno',          '🍳', 12,   'comida',  'bounce',    null),
  ('pizza',            'Pizza',             '🍕', 15,   'comida',  'bounce',    null),
  ('elote',            'Elote',             '🌽', 20,   'comida',  'bounce',    null),
  ('taco-supremo',     'Taco Supremo',      '🌮', 25,   'comida',  'bounce',    null),
  ('sushi',            'Sushi',             '🍣', 30,   'comida',  'bounce',    null),
  ('wok-fideos',       'Wok de Fideos',     '🍜', 99,   'comida',  'spin',      null),
  ('audifonos-gatito', 'Audífonos Gatito',  '🎧', 199,  'popular', 'spin',      null),
  ('parrillada',       'Parrillada',        '🥩', 299,  'comida',  'spin',      null),
  ('flechazo',         'Flechazo',          '💘', 520,  'popular', 'heartbeat', null),
  ('trineo-navidad',   'Trineo de Navidad', '🦌', 4999, 'navidad', 'sleigh',    null),
  ('rose',     'Rosa',          '🌹', 1,     'popular', 'float',      null),
  ('heart',    'Corazón',       '💖', 5,     'popular', 'float',      null),
  ('coffee',   'Cafecito',      '☕', 10,    'popular', 'float',      null),
  ('taco',     'Taco',          '🌮', 20,    'pais',    'burst',      null),
  ('maracas',  'Maracas',       '🪇', 30,    'pais',    'burst',      null),
  ('mate',     'Mate',          '🧉', 30,    'pais',    'burst',      null),
  ('kiss',     'Beso',          '💋', 50,    'popular', 'burst',      null),
  ('crown',    'Corona',        '👑', 199,   'lujo',    'burst',      null),
  ('diamond',  'Diamante',      '💎', 499,   'lujo',    'fullscreen', null),
  ('rocket',   'Cohete',        '🚀', 999,   'lujo',    'fullscreen', null),
  ('castle',   'Castillo',      '🏰', 2999,  'lujo',    'fullscreen', null),
  ('dragon',   'Dragón Dorado', '🐉', 9999,  'vip',     'fullscreen', 'vip1'),
  ('phoenix',  'Fénix Morado',  '🦅', 19999, 'vip',     'fullscreen', 'svip1'),
  ('pk-bolt',  'Rayo PK',       '⚡', 99,    'pk',      'burst',      null),
  ('pk-fire',  'Fuego PK',      '🔥', 299,   'pk',      'fullscreen', null)
on conflict (id) do update set name = excluded.name, emoji = excluded.emoji, price = excluded.price,
  category = excluded.category, animation = excluded.animation, vip_only = excluded.vip_only;

insert into public.vip_plans (tier, name, price_coins, duration_days) values
  ('vip1',  'VIP 1',  3000,   30),
  ('vip2',  'VIP 2',  8000,   30),
  ('vip3',  'VIP 3',  15000,  30),
  ('svip1', 'SVIP 1', 30000,  30),
  ('svip2', 'SVIP 2', 60000,  30),
  ('svip3', 'SVIP 3', 120000, 30)
on conflict (tier) do update set name = excluded.name, price_coins = excluded.price_coins, duration_days = excluded.duration_days;

insert into public.store_items (id, name, kind, ref_id, price_coins, duration_days, emoji) values
  ('s-frame-gold',     'Marco Dorado',          'frame',    'gold',          1500, 30, '🟡'),
  ('s-frame-purple',   'Marco Morado',          'frame',    'purple',        1200, 30, '🟣'),
  ('s-frame-crown',    'Marco Corona Real',     'frame',    'crown',         5000, 30, '👑'),
  ('s-frame-diamond',  'Marco Diamante',        'frame',    'diamond',       4000, 30, '💎'),
  ('s-frame-flame',    'Marco Llama',           'frame',    'flame',         2500, 30, '🔥'),
  ('s-ent-car',        'Entrada Auto Dorado',   'entrance', 'golden-car',    6000, 30, '🏎️'),
  ('s-ent-dragon',     'Entrada Dragón Morado', 'entrance', 'purple-dragon', 9000, 30, '🐲'),
  ('s-ent-carpet',     'Entrada Alfombra Real', 'entrance', 'royal-carpet',  4000, 30, '🧞'),
  ('s-ent-fireworks',  'Entrada Fuegos',        'entrance', 'fireworks',     3000, 30, '🎆'),
  ('s-seat-royal',        'Asientos Real Rojo',    'seat_theme', 'royal',        5000,  15, '❤️'),
  ('s-seat-corazon-real', 'Asientos Corazón Real', 'seat_theme', 'corazon-real', 8000,  15, '💜'),
  ('s-seat-dragon-rojo',  'Asientos Dragón Rojo',  'seat_theme', 'dragon-rojo',  12000, 15, '🐉'),
  ('s-seat-dragon-imperial', 'Asientos Dragón Imperial', 'seat_theme', 'dragon-imperial', 20000, 15, '👑'),
  ('s-seat-corazon-glass', 'Asientos Corazón Cristal', 'seat_theme', 'corazon-glass', 6000, 15, '💜'),
  ('s-seat-estrella-glass', 'Asientos Estrella Cristal', 'seat_theme', 'estrella-glass', 7000, 15, '⭐'),
  ('s-seat-diablito-glass', 'Asientos Diablito Cristal', 'seat_theme', 'diablito-glass', 9000, 15, '😈')
on conflict (id) do update set name = excluded.name, price_coins = excluded.price_coins, duration_days = excluded.duration_days;

insert into public.agencies (name, logo, country, host_count, commission_rate, description) values
  ('Estrella Latina Agency', '⭐', 'MX', 240, 0.10, 'Agencia oficial para anfitriones de México y Centroamérica.'),
  ('Golden Voice',           '🎙️', 'CO', 120, 0.08, 'Especialistas en salas de voz y karaoke.'),
  ('Purple Stars',           '💜', 'US', 95,  0.12, 'Anfitriones bilingües para EE. UU. y España.')
on conflict (name) do nothing;
