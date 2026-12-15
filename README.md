# LATINO CHAT ROOM

App de salas de voz, multi-cámara y LIVE vertical estilo Bigo Live, con Expo SDK 58, React Native 0.88, TypeScript y Expo Router.
Tema oscuro con acentos dorado/morado y acabados glassmorphism.

## Arranque rápido (modo demo, sin claves)

```bash
npm install
npx expo start
```

Abre en **Expo Go** (escanea el QR) o pulsa `a` / `i` para emulador.
Sin `.env`, la app arranca en **modo mock**: salas, bots que chatean y regalan, anillos de voz simulados, PK con rival simulado, DJ, pantalla compartida, etc.

```bash
npm run typecheck   # tsc --noEmit
```

## Producción

1. `cp .env.example .env` y rellena Supabase.
2. En Supabase SQL Editor ejecuta `supabase/schema.sql` y luego `supabase/seed.sql`.
3. Activa **Auth > Providers > Anonymous sign-ins** (o cambia `ensureSession` por tu login).
4. RTC real (requiere development build, no funciona en Expo Go):
   - Agora: `npx expo install react-native-agora`, `EXPO_PUBLIC_RTC_PROVIDER=agora`, `EXPO_PUBLIC_AGORA_APP_ID`, y despliega `supabase/functions/rtc-token`.
   - ZEGOCLOUD: `npm i zego-express-engine-reactnative`, `EXPO_PUBLIC_RTC_PROVIDER=zego`, `EXPO_PUBLIC_ZEGO_APP_ID`, `EXPO_PUBLIC_ZEGO_APP_SIGN` (o servidor de tokens).
   - `npx expo prebuild` / `npx eas-cli@latest build --profile development`.

Si el SDK elegido no está instalado o faltan claves, `rtcService` vuelve a mock automáticamente y lo indica en la sala y en Perfil > Diagnóstico.

## Juegos de mesa en la sala

Parchís, Dominó, UNO y Ajedrez (carpeta `games/`) se juegan dentro de la sala:

- Solo el **anfitrión o un moderador** los activa desde **Más > Juegos de la sala**, eligiendo el juego y las entradas permitidas.
- Mientras está activo, todos ven el banner **"Jugar"**. Sin juego activo, nadie puede abrirlos.
- Si el anfitrión cierra o cambia el juego en mitad de una partida pagada, se devuelve la entrada.
- El monedero de los juegos (`src/services/gameService.ts` y las RPC `game_*` de `schema.sql`) no confía en el juego: solo cobra entradas de la lista, calcula el premio en el servidor (entrada × multiplicador), paga un premio por entrada, ignora reintentos con el mismo id, exige 30 s de partida y aplica un límite diario de 50 000 monedas.
- Si modificas algo dentro de `games/`, ejecuta `npm run build:games` para regenerar `src/games/generated/`.
- "UNO" es marca registrada de Mattel: cámbiale el nombre antes de publicar en las tiendas.

## Temas de asiento

- El **anfitrión** compra un tema (Real Rojo 5.000 🪙, Corazón Real 8.000 🪙, Dragón Rojo 12.000 🪙, Dragón Imperial 20.000 🪙 — el más caro) por **15 días** desde la sala (**Más > Tema de asientos**) o en **Tienda > Asientos**, y lo aplica a su sala: todos los usuarios lo ven.
- Comprar de nuevo suma 15 días. Al caducar, la sala vuelve al tema **Normal** (micrófono y candado dorados sobre morado), que es el de por defecto.
- En Supabase, el trigger `validate_room_seat_theme` impide cambiar el tema si no eres el anfitrión o no lo tienes vigente, y fija la caducidad en el servidor.
- Para añadir otro tema: pon `<id>-abierto.webp` y `<id>-cerrado.webp` en `assets/seats/`, añádelo a `SEAT_THEMES` (`src/constants/seatImages.ts`), al tipo `SeatThemeId` y a `seed.sql`.

## Ranking y marcos SVGA

- Pantalla **Ranking** (trofeo en Salas o Perfil > Ranking): Riqueza (monedas regaladas) y Carisma (recibidas), por día, semana o mes. RPC `ranking` en `schema.sql`.
- Los puestos 1, 2 y 3 llevan los marcos de corona animados (`assets/frames/ranking-top*.webp`), también en el Top donantes de cada sala.
- Los marcos se convierten desde SVGA con `tools/render.py` (Python + cairocffi + Pillow), porque React Native no reproduce SVGA sin un módulo nativo:
  `python3 tools/render.py archivo.svga 30 vista.png` renderiza un fotograma; ver la función `render()` para exportar todos.

## Diseño y experiencia (UI/UX)

- `src/components/ui/Motion.tsx` reúne la base de interacción: `PressableScale` (rebote + vibración al tocar), `FadeIn` (entrada escalonada de listas), `Skeleton`/`SkeletonList` (carga con brillo), `PulseRing` (halo en LIVE y regalos), `tapFeedback` y `useReduceMotion`.
- Todas las animaciones decorativas se desactivan si el sistema tiene activado **Reducir movimiento**.
- Botones, filas, chips, tarjetas de sala y asientos responden al tacto; avisos con icono y vibración de éxito/error; pestañas con halo dorado y vibración.

## Gráficos y texturas

- Fondos con textura (`assets/textures`): auroras, estrellas y grano fino en todas las pantallas; luces bokeh que se mueven despacio en las salas (se paran si el sistema pide menos movimiento).
- Paneles de cristal con grano, brillo superior y filo de luz.
- Asientos de tema en 256 px y marcos de ranking re-renderizados desde los SVGA a 300 px y 20 fps.
- Avatares, portadas y fotos con `expo-image`: caché en disco, transición suave y mejor nitidez.

## Panel web del dueño (/admin)

- Archivo: `docs/admin/index.html` (una sola página). Se publica con **GitHub Pages**: Settings → Pages → Branch `main`, carpeta `/docs`. Queda en `https://<usuario>.github.io/<repo>/admin/`.
- Entra con correo y contraseña de una cuenta con rol (Dueño, Administración o Moderación). Sin rol: "Esta cuenta no tiene acceso". Cada acción la vuelve a comprobar el servidor (`admin_*`) y queda en la auditoría.
- Pestañas: Resumen, Personas, Reportes (denuncias y **Reportes y ayuda**), Equipo, Auditoría, Salas, Tienda y regalos, Súper chat.
- Suspender 1, 7, 30 días o para siempre; monedas; VIP/SVIP 30 días; insignias Oficial/Agencia/CS e insignias con imagen; regalos, marcos, entradas, burbujas y temas de asiento con imagen (bucket `catalog`). La app los descarga al entrar (`src/services/remoteCatalog.ts`).

## Juegos multijugador (mesas)

- El anfitrión o un administrador abre una **mesa** (Más → Juegos): elige juego, **jugadores** (Parchís, Dominó y UNO de 2 a 4; Ajedrez 2) y **entrada**.
- Solo se unen quienes están **sentados en un asiento**, con el botón **Unirse**, en orden de llegada. El anfitrión decide **cuándo iniciar** (mínimo 2).
- Todos los teléfonos ejecutan el mismo juego; las jugadas viajan por el canal de la sala (`games/_mp.js`). Si alguien no juega en 30 s, el juego mueve por él.
- El ganador se lleva el bote menos 10%; en empate se devuelven las entradas. Lo paga el servidor (`game_session_*`) cuando la mayoría de jugadores reporta el mismo ganador.

## Inicio de sesión

- Correo y contraseña, **Google** o **teléfono (SMS)**. Google y SMS hay que activarlos en Supabase → Authentication → Providers.

## Familias

- Crear una familia cuesta **5.000 🪙** (lo paga el creador, que queda como líder).
- La familia puede tener **foto** (se sube al bucket `families`); el líder la cambia gratis.
- El **primer cambio de nombre es gratis**; desde el segundo cuesta **2.000 🪙**.
- Lo hace cumplir el servidor con las RPC `create_family` y `rename_family` (el cliente no puede insertar ni renombrar directamente).

## Sala "Reportes y ayuda" y panel del equipo

- **Migración 0111** (final de `supabase/schema.sql`): crea la sala fija de la casa con 10 asientos, portada Palacio y asientos **Dragón Imperial permanentes**. Siempre abierta; anfitrión sin cuenta "Equipo Latino Live". No se puede cerrar ni borrar desde la app.
- Solo el **dueño** y la **administración** cambian asientos, forma, fondo y anuncio; cualquier persona del **equipo** modera dentro; los demás escriben. Sale primero en la cartelera con la etiqueta **REPORTES**.
- Botón dorado **Dejar un reporte** → 3 pasos (categoría · qué pasó de 10 a 800 letras · dato opcional hasta 120). Máximo **3 reportes cada 2 minutos** (RPC `submit_help_report`).
- **Panel del equipo** (`/team`, en Perfil para el equipo): pestaña **Reportes** con contador de pendientes y "Marcar revisado"; pestaña **Denuncias** con suspensiones de 1, 7, 30 días o para siempre (RPC `suspend_user`).
- Avisos: trigger que crea la notificación en la app + Edge Function `notify-team` para el push (ver instrucciones dentro del archivo). Al tocarla se abre el panel en la app.
- Roles: `profiles.team_role` (`owner`, `admin`, `moderator`) y la insignia **Atención al cliente** (`support_badge`); solo el dueño los asigna (`set_team_role`, `set_support_badge`). El primer dueño se pone a mano:
  `update public.profiles set team_role = 'owner', support_badge = true where id = '<tu-uuid>';`
- En la demo sin Supabase: Perfil → Diagnóstico → "Probar como equipo (demo)".

## Estructura

```
src/app/            Rutas (Expo Router): (tabs), room/[id], chat/[id], user/[id], profile/*, …
src/components/     games/ (visor y panel de juegos), ui/ (glass, botones, hojas), room/ (asientos, cámaras, chat, regalos, PK, DJ…), profile/, moments/
src/hooks/          useRoom (núcleo de la sala), roomReducer, useCountdown, useAsync, useRtcState, useNetworkStatus
src/services/       rtcService + rtc/ (mock, Agora, ZEGO), supabase, realtimeService, roomService, economyService,
                    socialService, moderationService, translationService, deviceService, authService, mockData
src/store/          Store global persistido (AsyncStorage)
src/theme/          Colores, degradados, tipografía, glass
src/types/          Tipos centralizados
games/              Juegos HTML5 originales (parchis, domino, uno, ajedrez)
src/games/generated Juegos compilados a un HTML autocontenido (npm run build:games)
supabase/           schema.sql (tablas, índices, RLS, RPC), seed.sql, functions/rtc-token
```
