import * as Haptics from 'expo-haptics';
import { randomDigit, rollPair } from '@/components/room/dice/diceRandom';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { isFreeSeatTheme } from '@/constants/seatImages';
import { DJ_LIBRARY, PK_PUNISHMENTS, SEAT_STICKERS, meetsVip } from '@/constants/catalog';
import { toPublicUser } from '@/services/authService';
import { ensurePermission } from '@/services/deviceService';
import { uploadImage } from '@/services/socialService';
import { BUBBLE_COLORS } from '@/services/remoteCatalog';

const bubbleColorOf = (id?: string | null): string | undefined => (id ? BUBBLE_COLORS[id] : undefined);
import { seatThemeExpiry, sendGift as sendGiftTx } from '@/services/economyService';
import { MOCK_USERS } from '@/services/mockData';
import { createRoomChannel, type ChannelStatus, type RoomChannel } from '@/services/realtimeService';
import {
  banFromRoom,
  closeRoom as closeRoomRemote,
  fetchRecentChat,
  fetchSeats,
  fetchGiftTotals,
  fetchTopDonors,
  findPkOpponent,
  getRoom,
  persistChatMessage,
  persistSeat,
  persistSeatMedia,
  setModerator as setModeratorRemote,
  updateRoomConfig,
} from '@/services/roomService';
import { rtcService } from '@/services/rtcService';
import { censor, loadBannedWords } from '@/services/chatFilter';
import { isMockBackend, supabase } from '@/services/supabase';
import { detectLanguage, translate } from '@/services/translationService';
import { appStore, trackMission, useApp } from '@/store/appStore';
import type {
  RoomGameState,
  ChatMessage,
  ChatReplyRef,
  DjState,
  FunMode,
  GameId,
  Gift,
  SeatThemeId,
  PkState,
  PublicUser,
  RoomEvent,
  RoomMode,
  RoomRole,
  SeatInvite,
} from '@/types';
import { canConfigureHouse, isTeam } from '@/constants/reports';
import { pick, uid } from '@/utils';
import { TypedEmitter } from '@/utils/emitter';
import { cancelTable, fetchTablePlayerOrder, joinTable, leaveTable, openTable, reportTableResult, startTable } from '@/services/gameTableService';
import { fetchPublicUser } from '@/services/socialService';
import { gameInfo as gameInfoOf, PLAYER_OPTIONS } from '@/constants/games';

/** Jugadas de las mesas multijugador (no pasan por el estado de la sala, van directo al juego). */
export type GameMpEvent = Extract<RoomEvent, { type: 'game_mp' }>;
export const gameMpBus = new TypedEmitter<{ mp: GameMpEvent }>();
/** Registro de jugadas confirmadas por mesa: permite abrir la partida a mitad y ponerse al día. */
export const gameMpLog = new Map<string, { seq: number; action: unknown }[]>();
gameMpBus.on('mp', (e) => {
  if (e.kind !== 'commit' || typeof e.seq !== 'number') return;
  const log = gameMpLog.get(e.sessionId) ?? [];
  if (!log.some((m) => m.seq === e.seq)) log.push({ seq: e.seq, action: e.action });
  gameMpLog.set(e.sessionId, log);
});

import { initialRoomState, roomReducer, type RoomViewState } from './roomReducer';

export interface UseRoomResult {
  state: RoomViewState;
  me: PublicUser | null;
  myRole: RoomRole;
  mySeatIndex: number | null;
  canModerate: boolean;
  /** Puede cambiar asientos, forma, fondo y anuncio (anfitrión, o dueño/administración en salas de la casa). */
  canConfigure: boolean;
  volumes: Record<string, number>;
  channelStatus: ChannelStatus;
  micOn: boolean;
  cameraOn: boolean;
  actions: ReturnType<typeof useRoomActions>;
}

/**
 * Hook central de la sala: conecta tiempo real (Supabase Realtime o mock),
 * RTC (Agora/ZEGO/mock), sincroniza asientos, chat, regalos, PK, DJ,
 * pantalla compartida y moderación.
 */
export const useRoom = (roomId: string): UseRoomResult => {
  const profile = useApp((s) => s.user);
  const me = useMemo(() => (profile ? toPublicUser(profile) : null), [profile]);
  const [state, dispatch] = useReducer(roomReducer, initialRoomState);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [channelStatus, setChannelStatus] = useState<ChannelStatus>('connecting');
  const [rtcLocal, setRtcLocal] = useState(rtcService.getState());

  const channelRef = useRef<RoomChannel | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const meRef = useRef(me);
  meRef.current = me;

  // ---------- Conexión ----------
  useEffect(() => {
    if (!me) return undefined;
    let cancelled = false;
    let channel: RoomChannel | null = null;
    const unsubs: (() => void)[] = [];

    const start = async () => {
      try {
        const room = await getRoom(roomId);
        if (cancelled) return;
        if (!room) {
          dispatch({ type: 'status', status: 'not_found' });
          return;
        }
        if (room.isClosed) {
          dispatch({ type: 'status', status: 'closed' });
          return;
        }
        if (room.bannedUserIds.includes(me.id)) {
          dispatch({ type: 'status', status: 'banned' });
          return;
        }
        const [seats, messages, donors] = await Promise.all([fetchSeats(room), fetchRecentChat(room.id), fetchTopDonors(room.id)]);
        if (cancelled) return;
        dispatch({ type: 'loaded', room, seats, messages, donors });
        void fetchGiftTotals(room.id).then((totals) => {
          if (!cancelled) dispatch({ type: 'gift_totals', totals });
        });
        void loadBannedWords();
        trackMission('m-join');

        channel = createRoomChannel(room.id, room.host.id);
        channelRef.current = channel;
        unsubs.push(
          channel.onEvent((event) => {
            if (event.type === 'game_mp') gameMpBus.emit('mp', event);
            else dispatch({ type: 'event', event, meId: me.id });
          }),
        );
        unsubs.push(channel.onPresence((members) => dispatch({ type: 'presence', members })));
        unsubs.push(channel.onStatus(setChannelStatus));
        await channel.connect(me);
        if (cancelled) return;

        const amHost = room.host.id === me.id;
        // Primero avisar a la sala (así los demás te ven al instante) y después conectar el audio/vídeo,
        // que puede tardar unos segundos mientras se pide el permiso de Agora.
        await channel.send({ type: 'member_join', user: me, entranceEffectId: appStore.getState().user?.entranceEffectId ?? 'none' });

        // El anfitrión ocupa automáticamente el asiento 0 si está libre.
        if (amHost && !seats[0]?.user) {
          await channel.send({ type: 'seat_take', seatIndex: 0, user: me });
        }

        await rtcService.joinRoom({ roomId: room.id, userId: me.id, mode: room.mode, asBroadcaster: amHost });
        rtcService.registerUsers(seats.filter((s) => s.user).map((s) => s.user!.id));
      } catch (error) {
        if (!cancelled) dispatch({ type: 'status', status: 'error', error: error instanceof Error ? error.message : String(error) });
      }
    };

    void start();

    unsubs.push(
      rtcService.on('volumes', (list) => {
        setVolumes((prev) => {
          const next: Record<string, number> = { ...prev };
          list.forEach((v) => {
            next[v.uid] = v.volume;
          });
          return next;
        });
      }),
    );
    unsubs.push(rtcService.subscribeState(setRtcLocal));
    unsubs.push(rtcService.on('musicProgress', ({ positionSec }) => dispatch({ type: 'dj_progress', positionSec })));

    const sweep = setInterval(() => dispatch({ type: 'sweep', now: Date.now() }), 500);

    return () => {
      cancelled = true;
      clearInterval(sweep);
      unsubs.forEach((u) => u());
      const current = stateRef.current;
      const mySeat = current.seats.find((s) => s.user?.id === me.id);
      if (mySeat && channel) {
        void channel.send({ type: 'seat_leave', seatIndex: mySeat.index, userId: me.id });
        if (current.room) void persistSeat(current.room.id, { ...mySeat, user: null, micOn: false, cameraOn: false });
      }
      void channel?.send({ type: 'member_leave', userId: me.id });
      void channel?.disconnect();
      channelRef.current = null;
      void rtcService.stopMusic();
      void rtcService.leaveRoom();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, me?.id]);

  // ---------- Derivados ----------
  const myRole: RoomRole = useMemo(() => {
    if (!state.room || !me) return 'member';
    if (state.room.host.id === me.id) return 'host';
    if (state.room.moderatorIds.includes(me.id)) return 'moderator';
    // Salas de la casa: cualquier persona del equipo modera dentro.
    if (state.room.isHouse && isTeam(profile?.teamRole)) return 'moderator';
    return 'member';
  }, [state.room, me, profile?.teamRole]);

  const canConfigure = !!state.room && (myRole === 'host' || (!!state.room.isHouse && canConfigureHouse(profile?.teamRole)));

  const mySeatIndex = useMemo(() => state.seats.find((s) => s.user?.id === me?.id)?.index ?? null, [state.seats, me?.id]);

  // Simulación de habla en mock: usuarios sentados con micro abierto.
  useEffect(() => {
    rtcService.setSimulatedSpeakers(state.seats.filter((s) => s.user && s.micOn && !s.isMuted).map((s) => s.user!.id));
  }, [state.seats]);

  // Si me silencian o me bajan del asiento, apagar micro/cámara locales.
  useEffect(() => {
    const seat = mySeatIndex !== null ? state.seats[mySeatIndex] : null;
    if ((!seat || seat.isMuted) && rtcLocal.micOn) void rtcService.setMic(false);
    if (!seat && rtcLocal.cameraOn) void rtcService.setCamera(false);
    if (!seat && rtcLocal.role === 'broadcaster' && myRole !== 'host') void rtcService.setBroadcaster(false);
  }, [mySeatIndex, state.seats, rtcLocal.micOn, rtcLocal.cameraOn, rtcLocal.role, myRole]);

  // Traducción automática de mensajes entrantes.
  const autoTranslate = useApp((s) => s.settings.autoTranslate);
  const translateTarget = useApp((s) => s.settings.translateTarget);
  const lastMessage = state.messages[state.messages.length - 1];
  useEffect(() => {
    if (!autoTranslate || !lastMessage || lastMessage.kind !== 'text' || lastMessage.translatedText) return;
    if (lastMessage.language === translateTarget) return;
    void translate(lastMessage.text, translateTarget).then((text) => {
      if (text !== lastMessage.text) dispatch({ type: 'translated', messageId: lastMessage.id, text });
    });
  }, [autoTranslate, translateTarget, lastMessage]);

  // ---------- PK: temporizador y oponente simulado (solo el anfitrión es autoridad) ----------
  useEffect(() => {
    if (myRole !== 'host' || state.pk.phase !== 'fighting') return undefined;
    const timer = setInterval(() => {
      const pk = stateRef.current.pk;
      if (pk.phase !== 'fighting' || !pk.endsAt) return;
      if (Date.now() >= pk.endsAt) {
        const winner: PkState['winner'] = pk.ourScore > pk.theirScore ? 'us' : pk.ourScore < pk.theirScore ? 'them' : 'draw';
        void broadcast({ type: 'pk', state: { ...pk, phase: 'punishment', winner, endsAt: null } });
        void rtcService.stopPk();
        return;
      }
      if (isMockBackend && Math.random() < 0.35) {
        const bump = pick([1, 5, 10, 20, 50, 99, 199]);
        void broadcast({ type: 'pk', state: { ...pk, theirScore: pk.theirScore + bump } });
      }
    }, 1500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myRole, state.pk.phase]);

  // DJ: avanzar a la siguiente canción al terminar (solo el DJ).
  useEffect(() => {
    const off = rtcService.on('musicEnded', () => {
      const dj = stateRef.current.dj;
      if (dj.djUserId !== meRef.current?.id) return;
      const nextIndex = dj.currentIndex + 1;
      if (nextIndex < dj.queue.length) {
        void playTrackInternal(dj, nextIndex);
      } else {
        void broadcast({ type: 'dj', state: { ...dj, isPlaying: false, positionSec: 0 } });
      }
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const broadcast = useCallback(async (event: RoomEvent) => {
    await channelRef.current?.send(event);
  }, []);

  const playTrackInternal = async (dj: DjState, index: number) => {
    const track = dj.queue[index];
    if (!track) return;
    await rtcService.playMusic(track.url, track.durationSec);
    await rtcService.setMusicVolume(dj.volume);
    await broadcast({ type: 'dj', state: { ...dj, currentIndex: index, isPlaying: true, positionSec: 0 } });
  };

  // Demo: si el anfitrión es un usuario simulado, inicia la mesa cuando se llena.
  const demoTable = state.room?.game.table;
  useEffect(() => {
    if (!isMockBackend || !state.room || !me || !demoTable || demoTable.status !== 'lobby') return undefined;
    // Empieza cuando te unes (con al menos 2 jugadores) o cuando la mesa se llena.
    const ready = demoTable.players.length >= demoTable.maxPlayers || (demoTable.players.length >= 2 && demoTable.players.some((p) => p.id === me.id));
    if (state.room.host.id === me.id || !ready) return undefined;
    const room = state.room;
    const t = setTimeout(() => {
      const game = { ...room.game, table: { ...demoTable, status: 'playing' as const, seed: (Math.random() * 2147483647) | 0, startedAt: Date.now() } };
      void broadcast({ type: 'game', state: game, by: room.host });
    }, 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoTable?.sessionId, demoTable?.players.length, demoTable?.status]);

  const actions = useRoomActions({ stateRef, meRef, broadcast, myRole, canConfigure, playTrackInternal, dispatch });

  return {
    state,
    me,
    myRole,
    mySeatIndex,
    canModerate: myRole === 'host' || myRole === 'moderator',
    canConfigure,
    volumes,
    channelStatus,
    micOn: rtcLocal.micOn,
    cameraOn: rtcLocal.cameraOn,
    actions,
  };
};

/** Copia corta del mensaje citado (máx. 120 letras). */
export const toReplyRef = (m: ChatMessage): ChatReplyRef => ({
  id: m.id,
  userId: m.user?.id ?? null,
  userName: m.user?.displayName ?? 'Sistema',
  text: m.text.slice(0, 120),
});

// =====================================================================
// Acciones
// =====================================================================

interface ActionDeps {
  stateRef: React.RefObject<RoomViewState>;
  meRef: React.RefObject<PublicUser | null>;
  broadcast: (event: RoomEvent) => Promise<void>;
  myRole: RoomRole;
  canConfigure: boolean;
  playTrackInternal: (dj: DjState, index: number) => Promise<void>;
  dispatch: React.Dispatch<Parameters<typeof roomReducer>[1]>;
}

const useRoomActions = ({ stateRef, meRef, broadcast, myRole, canConfigure, playTrackInternal, dispatch }: ActionDeps) => {
  const canModerate = myRole === 'host' || myRole === 'moderator';

  const ctx = () => {
    const state = stateRef.current;
    const me = meRef.current;
    if (!state?.room || !me) throw new Error('Sala no lista');
    return { state, room: state.room, me };
  };

  const mySeat = () => {
    const { state, me } = ctx();
    return state.seats.find((s) => s.user?.id === me.id) ?? null;
  };

  return useMemo(
    () => ({
      // ----- Chat -----
      sendChat: async (text: string, replyTo?: ChatMessage) => {
        const { room, me } = ctx();
        const clean = censor(text.trim().slice(0, 300));
        if (!clean) return;
        const message: ChatMessage = {
          id: uid('msg'),
          roomId: room.id,
          kind: 'text' as const,
          user: me,
          text: clean,
          language: detectLanguage(clean),
          createdAt: Date.now(),
          ...(replyTo ? { replyTo: toReplyRef(replyTo) } : {}),
          ...(bubbleColorOf(appStore.getState().user?.bubbleId) ? { bubbleColor: bubbleColorOf(appStore.getState().user?.bubbleId) } : {}),
        };
        await broadcast({ type: 'chat', message });
        void persistChatMessage(message);
        trackMission('m-chat');
      },

      /** Foto en el chat: solo si el anfitrión las activó (anfitrión y moderadores siempre pueden). */
      sendPhoto: async (localUri: string, replyTo?: ChatMessage): Promise<{ ok: boolean; error: string | null }> => {
        const { room, me } = ctx();
        if (!room.allowPhotos && !canModerate) return { ok: false, error: 'El anfitrión no permite fotos en esta sala.' };
        let imageUrl: string;
        try {
          imageUrl = await uploadImage('chat', localUri, me.id);
        } catch {
          return { ok: false, error: 'No se pudo subir la foto. Inténtalo otra vez.' };
        }
        const message: ChatMessage = {
          id: uid('msg'),
          roomId: room.id,
          kind: 'image',
          user: me,
          text: '📷 Foto',
          imageUrl,
          language: 'es',
          createdAt: Date.now(),
          ...(replyTo ? { replyTo: toReplyRef(replyTo) } : {}),
        };
        await broadcast({ type: 'chat', message });
        void persistChatMessage(message);
        return { ok: true, error: null };
      },

      /** Sticker propio en el chat (cualquier usuario; cada uno tiene hasta 15). */
      sendChatSticker: async (url: string): Promise<{ ok: boolean; error: string | null }> => {
        const { room, me } = ctx();
        const message: ChatMessage = {
          id: uid('msg'),
          roomId: room.id,
          kind: 'sticker',
          user: me,
          text: '🏷️ Sticker',
          imageUrl: url,
          language: 'es',
          createdAt: Date.now(),
        };
        await broadcast({ type: 'chat', message });
        void persistChatMessage(message);
        return { ok: true, error: null };
      },

      /** Fondo de la sala (anfitrión; en salas de la casa, dueño/administración). null = quitar. */
      setBackground: async (localUri: string | null): Promise<{ ok: boolean; error: string | null }> => {
        if (!canConfigure) return { ok: false, error: 'Solo el anfitrión puede cambiar el fondo.' };
        const { room, me } = ctx();
        let url: string | null = null;
        if (localUri) {
          try {
            url = await uploadImage('rooms', localUri, me.id);
          } catch {
            return { ok: false, error: 'No se pudo subir la imagen. Inténtalo otra vez.' };
          }
        }
        await broadcast({ type: 'room_style', backgroundUrl: url, by: me });
        void updateRoomConfig(room.id, { backgroundUrl: url });
        return { ok: true, error: url ? 'Fondo de la sala actualizado 🖼️' : 'Fondo quitado' };
      },

      setAllowPhotos: async (allow: boolean) => {
        if (!canConfigure) return;
        const { room, me } = ctx();
        await broadcast({ type: 'room_style', allowPhotos: allow, by: me });
        void updateRoomConfig(room.id, { allowPhotos: allow });
      },

      translateMessage: async (messageId: string) => {
        const { state } = ctx();
        const msg = state.messages.find((m) => m.id === messageId);
        if (!msg) return;
        const target = appStore.getState().settings.translateTarget;
        const text = await translate(msg.text, target);
        dispatch({ type: 'translated', messageId, text: text === msg.text ? `${text} (sin cambios)` : text });
      },

      // ----- Asientos -----
      takeSeat: async (index: number) => {
        const { state, room, me } = ctx();
        const seat = state.seats[index];
        if (!seat || seat.user || (seat.isLocked && !canModerate)) return false;
        if (!(await ensurePermission('microphone'))) return false;
        const current = mySeat();
        if (current) {
          await broadcast({ type: 'seat_move', fromIndex: current.index, toIndex: index, userId: me.id });
        } else {
          await broadcast({ type: 'seat_take', seatIndex: index, user: me });
        }
        await rtcService.setBroadcaster(true);
        const media = rtcService.getState();
        void persistSeat(room.id, { ...seat, user: me, micOn: media.micOn, cameraOn: media.cameraOn });
        // Al cambiar de asiento con la cámara o el micro encendidos, se repite su estado para que todos lo vean en el asiento nuevo.
        if (current && (media.cameraOn || media.micOn)) {
          void broadcast({ type: 'seat_state', seatIndex: index, micOn: media.micOn, cameraOn: media.cameraOn });
        }
        trackMission('m-seat');
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return true;
      },

      /** Aplica los asientos del modo video (los decide el servidor). Si mi asiento desaparece, apago micro y cámara. */
      applyVideoMode: async (seatCount: number, text: string | null) => {
        const seat = mySeat();
        if (seat && seat.index >= seatCount) {
          await rtcService.setMic(false);
          await rtcService.setCamera(false);
        }
        dispatch({ type: 'video_mode', seatCount, text });
      },

      leaveSeat: async () => {
        const { room, me } = ctx();
        const seat = mySeat();
        if (!seat) return;
        await rtcService.setMic(false);
        await rtcService.setCamera(false);
        await broadcast({ type: 'seat_leave', seatIndex: seat.index, userId: me.id });
        void persistSeat(room.id, { ...seat, user: null, micOn: false, cameraOn: false });
      },

      toggleMic: async () => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un asiento para hablar.' };
        if (seat.isMuted) return { ok: false, error: 'Un moderador te silenció.' };
        if (!(await ensurePermission('microphone'))) return { ok: false, error: 'Permiso de micrófono denegado.' };
        const next = !rtcService.getState().micOn;
        await rtcService.setMic(next);
        await broadcast({ type: 'seat_state', seatIndex: seat.index, micOn: next, cameraOn: rtcService.getState().cameraOn });
        void persistSeatMedia(ctx().room.id, seat.index, ctx().me.id, next, rtcService.getState().cameraOn).catch(() => undefined);
        return { ok: true, error: null };
      },

      toggleCamera: async () => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un espacio para activar la cámara.' };
        if (!(await ensurePermission('camera'))) return { ok: false, error: 'Permiso de cámara denegado.' };
        const next = !rtcService.getState().cameraOn;
        // Primero se avisa a la sala (el recuadro de vídeo aparece enseguida) y luego se enciende la cámara.
        await broadcast({ type: 'seat_state', seatIndex: seat.index, micOn: rtcService.getState().micOn, cameraOn: next });
        try {
          await rtcService.setCamera(next);
        } catch {
          await broadcast({ type: 'seat_state', seatIndex: seat.index, micOn: rtcService.getState().micOn, cameraOn: !next });
          return { ok: false, error: 'No se pudo encender la cámara.' };
        }
        void persistSeatMedia(ctx().room.id, seat.index, ctx().me.id, rtcService.getState().micOn, next).catch(() => undefined);
        return { ok: true, error: null };
      },

      switchCamera: () => rtcService.switchCamera(),

      sendSticker: async (stickerId: string) => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Las pegatinas son exclusivas para usuarios sentados.' };
        const sticker = SEAT_STICKERS.find((s) => s.id === stickerId);
        if (sticker && !meetsVip(appStore.getState().user?.vipTier ?? 'none', sticker.vipOnly)) {
          return { ok: false, error: 'Pegatina exclusiva VIP.' };
        }
        await broadcast({ type: 'seat_sticker', seatIndex: seat.index, stickerId });
        return { ok: true, error: null };
      },

      /** El anfitrión o un administrador enciende/apaga el contador de regalos de todos los asientos. */
      setGiftCounter: async (on: boolean): Promise<{ ok: boolean; error: string | null }> => {
        const { room, me } = ctx();
        if (!canModerate) return { ok: false, error: 'Solo el anfitrión o un administrador puede cambiar el contador.' };
        if (supabase && !isMockBackend) {
          const { error } = await supabase.rpc('set_room_gift_counter', { p_room: room.id, p_on: on });
          if (error) return { ok: false, error: 'No se pudo cambiar. Inténtalo otra vez.' };
        }
        await broadcast({ type: 'gift_counter', on, by: me });
        return { ok: true, error: null };
      },

      /** El anfitrión o un moderador activa/desactiva dados o ruleta. Solo uno a la vez. */
      setFunMode: async (mode: FunMode): Promise<{ ok: boolean; error: string | null }> => {
        const { room, me } = ctx();
        if (!canModerate) return { ok: false, error: 'Solo el anfitrión o un moderador puede activar los dados o la ruleta.' };
        const cur = room.funMode ?? 'none';
        if (mode !== 'none' && cur !== 'none' && cur !== mode) {
          return { ok: false, error: `Primero desactiva ${cur === 'dice' ? 'los dados' : 'la ruleta'} y luego activa ${mode === 'dice' ? 'los dados' : 'la ruleta'}.` };
        }
        if (supabase && !isMockBackend) {
          const { error } = await supabase.rpc('set_room_fun', { p_room: room.id, p_mode: mode });
          if (error) {
            if (error.message.includes('other_active')) return { ok: false, error: 'Primero desactiva el otro juego.' };
            if (error.message.includes('only_host')) return { ok: false, error: 'Solo el anfitrión o un moderador puede hacerlo.' };
            return { ok: false, error: 'No se pudo cambiar. Inténtalo otra vez.' };
          }
        }
        await broadcast({ type: 'fun_mode', mode, by: me });
        return { ok: true, error: null };
      },

      /** Ruleta 000–999: el número sale del servidor (o de crypto en modo demo) y se ve igual en todos los teléfonos. */
      spinRoulette: async (): Promise<{ ok: boolean; error: string | null }> => {
        const { room, me } = ctx();
        if ((room.funMode ?? 'none') !== 'roulette') return { ok: false, error: 'La ruleta no está activada.' };
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un asiento para tirar la ruleta.' };
        let id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        let number = '';
        if (supabase && !isMockBackend) {
          const { data, error } = await supabase.rpc('spin_roulette', { p_room: room.id });
          if (error) {
            if (error.message.includes('too_fast')) return { ok: false, error: 'Espera unos segundos para volver a tirar.' };
            if (error.message.includes('roulette_off')) return { ok: false, error: 'La ruleta no está activada.' };
            return { ok: false, error: 'No se pudo tirar la ruleta.' };
          }
          const d = data as { id: string; number: string };
          id = d.id;
          number = d.number;
        } else {
          number = [0, 1, 2].map(() => String(randomDigit())).join('');
        }
        await broadcast({ type: 'roulette', id, seatIndex: seat.index, userName: me.displayName, number });
        return { ok: true, error: null };
      },

      /** Tira 2 dados desde un asiento; todos en la sala los ven caer con los mismos valores. */
      rollDice: async (seatIndex: number) => {
        const { me, room } = ctx();
        if ((room.funMode ?? 'none') !== 'dice') return { ok: false, error: 'Los dados no están activados.' };
        const roll = rollPair();
        await broadcast({ type: 'dice', id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, seatIndex, userName: me.displayName, values: roll.values });
        return { ok: true, error: null };
      },

      /** Aviso del sistema solo en este teléfono (p. ej. el resultado de los dados al terminar de girar). */
      localNote: (text: string, fun = false) => {
        const me = meRef.current;
        dispatch({ type: 'event', event: { type: 'local_note', text, fun }, meId: me?.id ?? '' });
      },

      sendReaction: async (emoji: string) => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un asiento para reaccionar.' };
        await broadcast({ type: 'seat_reaction', seatIndex: seat.index, emoji });
        return { ok: true, error: null };
      },

      interact: async (toIndex: number, emoji: string) => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un asiento para interactuar.' };
        await broadcast({ type: 'seat_interaction', fromIndex: seat.index, toIndex, emoji });
        return { ok: true, error: null };
      },

      inviteToSeat: async (user: PublicUser, seatIndex?: number) => {
        const { state, room, me } = ctx();
        const freeIndex = seatIndex ?? state.seats.find((s) => !s.user && !s.isLocked)?.index;
        if (freeIndex === undefined) return { ok: false, error: 'No hay asientos libres.' };
        const invite: SeatInvite = { id: uid('inv'), roomId: room.id, from: me, toUserId: user.id, seatIndex: freeIndex, createdAt: Date.now() };
        await broadcast({ type: 'seat_invite', invite });
        // En mock, el usuario simulado acepta la invitación.
        if (isMockBackend && MOCK_USERS.some((u) => u.id === user.id)) {
          setTimeout(() => {
            void broadcast({ type: 'seat_take', seatIndex: freeIndex, user });
            setTimeout(() => void broadcast({ type: 'seat_state', seatIndex: freeIndex, micOn: true, cameraOn: room.mode === 'multi_camera' }), 400);
          }, 1500);
        }
        return { ok: true, error: null };
      },

      acceptInvite: async (invite: SeatInvite) => {
        dispatch({ type: 'dismiss_invite', id: invite.id });
        const { state } = ctx();
        const seat = state.seats[invite.seatIndex];
        const target = seat && !seat.user ? invite.seatIndex : state.seats.find((s) => !s.user && !s.isLocked)?.index;
        if (target === undefined) return false;
        const { me, room } = ctx();
        if (!(await ensurePermission('microphone'))) return false;
        await broadcast({ type: 'seat_take', seatIndex: target, user: me });
        await rtcService.setBroadcaster(true);
        void persistSeat(room.id, { ...state.seats[target], user: me });
        return true;
      },

      declineInvite: (invite: SeatInvite) => dispatch({ type: 'dismiss_invite', id: invite.id }),

      dismissEntrance: () => dispatch({ type: 'dismiss_entrance' }),

      giftAnimationDone: (id: string) => dispatch({ type: 'gift_done', id }),

      // ----- Moderación (anfitrión/moderadores) -----
      muteSeat: async (index: number, muted: boolean) => {
        if (!canModerate) return;
        const { state, room } = ctx();
        await broadcast({ type: 'seat_mute', seatIndex: index, muted });
        const seat = state.seats[index];
        if (seat?.user) void rtcService.muteRemote(seat.user.id, muted);
        if (seat) void persistSeat(room.id, { ...seat, isMuted: muted });
      },

      lockSeat: async (index: number, locked: boolean) => {
        if (!canModerate) return;
        const { state, room } = ctx();
        await broadcast({ type: 'seat_lock', seatIndex: index, locked });
        const seat = state.seats[index];
        if (seat) void persistSeat(room.id, { ...seat, isLocked: locked });
      },

      moveUser: async (fromIndex: number, toIndex: number) => {
        if (!canModerate) return;
        const { state } = ctx();
        const from = state.seats[fromIndex];
        if (!from?.user) return;
        await broadcast({ type: 'seat_move', fromIndex, toIndex, userId: from.user.id });
      },

      removeFromSeat: async (index: number) => {
        if (!canModerate) return;
        const { state, room } = ctx();
        const seat = state.seats[index];
        if (!seat?.user) return;
        await broadcast({ type: 'seat_leave', seatIndex: index, userId: seat.user.id });
        void persistSeat(room.id, { ...seat, user: null, micOn: false, cameraOn: false });
      },

      expel: async (userId: string) => {
        if (!canModerate) return;
        const { room, me } = ctx();
        if (userId === room.host.id) return;
        await broadcast({ type: 'kick', userId, by: me.id });
      },

      ban: async (userId: string) => {
        if (!canModerate) return;
        const { room, me } = ctx();
        if (userId === room.host.id) return;
        await broadcast({ type: 'ban', userId, by: me.id });
        void banFromRoom(room.id, userId, me.id);
      },

      setModerator: async (userId: string, isModerator: boolean) => {
        if (myRole !== 'host') return;
        const { room } = ctx();
        await broadcast({ type: 'moderator', userId, isModerator });
        void setModeratorRemote(room.id, userId, isModerator);
      },

      updateAnnouncement: async (text: string) => {
        const { room } = ctx();
        // En las salas de la casa el anuncio fijo solo lo cambian el dueño y la administración.
        if (room.isHouse ? !canConfigure : !canModerate) return;
        await broadcast({ type: 'announcement', text });
        void updateRoomConfig(room.id, { announcement: text });
      },

      setSeatConfig: async (seatCount: number, mode: RoomMode) => {
        if (!canConfigure) return;
        const { room } = ctx();
        await broadcast({ type: 'seat_config', seatCount, mode });
        void updateRoomConfig(room.id, { seatCount, mode });
      },

      closeRoom: async () => {
        if (myRole !== 'host') return;
        const { room, me } = ctx();
        if (room.isHouse) return; // Las salas de la casa no se pueden cerrar desde la app.
        await broadcast({ type: 'room_closed', by: me.id });
        await closeRoomRemote(room.id);
      },

      // ----- Regalos -----
      sendGift: async (gift: Gift, count: number, receiver: PublicUser) => {
        const { room, me } = ctx();
        const result = await sendGiftTx({ roomId: room.id, gift, count, sender: me, receiver });
        if (!result.ok) return result;
        await broadcast({ type: 'gift', gift: result.event });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return { ok: true as const };
      },

      // ----- PK -----
      startPk: async (durationSec: number) => {
        if (myRole !== 'host') return { ok: false, error: 'Solo el anfitrión puede iniciar un PK.' };
        const { room } = ctx();
        await broadcast({ type: 'pk', state: { ...stateRef.current!.pk, phase: 'matching', durationSec } });
        const opponent = await findPkOpponent(room.id);
        if (!opponent) {
          await broadcast({ type: 'pk', state: { ...stateRef.current!.pk, phase: 'idle' } });
          return { ok: false, error: 'No se encontró rival. Intenta de nuevo.' };
        }
        await rtcService.startPk(opponent.id, opponent.host.id);
        await broadcast({
          type: 'pk',
          state: {
            phase: 'fighting',
            opponentRoomId: opponent.id,
            opponentHost: opponent.host,
            ourScore: 0,
            theirScore: 0,
            endsAt: Date.now() + durationSec * 1000,
            durationSec,
            punishment: null,
            winner: null,
          },
        });
        void updateRoomConfig(room.id, { isPkActive: true });
        return { ok: true, error: null };
      },

      /** El anfitrión guarda su propia ruleta de castigos (null = la normal). */
      savePkPunishments: async (list: string[] | null): Promise<{ ok: boolean; error: string | null }> => {
        const { room } = ctx();
        if (myRole !== 'host') return { ok: false, error: 'Solo el anfitrión puede cambiar la ruleta.' };
        const clean = list ? list.map((t) => censor(t.trim()).slice(0, 40)).filter(Boolean).slice(0, 10) : null;
        if (clean && clean.length < 2) return { ok: false, error: 'Escribe al menos 2 castigos.' };
        try {
          await updateRoomConfig(room.id, { pkPunishments: clean });
        } catch {
          return { ok: false, error: 'No se pudo guardar la ruleta.' };
        }
        await broadcast({ type: 'pk_punishments', list: clean });
        return { ok: true, error: null };
      },

      spinPunishment: async () => {
        if (myRole !== 'host') return null;
        const own = ctx().room.pkPunishments;
        const punishment = pick(own && own.length >= 2 ? own : PK_PUNISHMENTS);
        await broadcast({ type: 'pk', state: { ...stateRef.current!.pk, punishment } });
        return punishment;
      },

      endPk: async () => {
        if (myRole !== 'host') return;
        const { room } = ctx();
        await rtcService.stopPk();
        await broadcast({
          type: 'pk',
          state: { ...stateRef.current!.pk, phase: 'idle', endsAt: null, opponentRoomId: null, opponentHost: null, ourScore: 0, theirScore: 0, punishment: null, winner: null },
        });
        void updateRoomConfig(room.id, { isPkActive: false });
      },

      // ----- DJ -----
      becomeDj: async () => {
        const { state, me } = ctx();
        if (state.dj.djUserId && state.dj.djUserId !== me.id && !canModerate) {
          return { ok: false, error: 'Ya hay un DJ en la sala.' };
        }
        await broadcast({ type: 'dj', state: { ...state.dj, djUserId: me.id, queue: state.dj.queue.length ? state.dj.queue : DJ_LIBRARY } });
        return { ok: true, error: null };
      },

      leaveDj: async () => {
        const { state, me } = ctx();
        if (state.dj.djUserId !== me.id) return;
        await rtcService.stopMusic();
        await broadcast({ type: 'dj', state: { ...state.dj, djUserId: null, isPlaying: false, positionSec: 0 } });
      },

      playTrack: async (index: number) => {
        const { state, me } = ctx();
        if (state.dj.djUserId !== me.id) return;
        await playTrackInternal(state.dj, index);
      },

      togglePlay: async () => {
        const { state, me } = ctx();
        if (state.dj.djUserId !== me.id) return;
        if (state.dj.isPlaying) {
          await rtcService.pauseMusic();
          await broadcast({ type: 'dj', state: { ...state.dj, isPlaying: false } });
        } else if (state.dj.positionSec > 0) {
          await rtcService.resumeMusic();
          await broadcast({ type: 'dj', state: { ...state.dj, isPlaying: true } });
        } else {
          await playTrackInternal(state.dj, state.dj.currentIndex);
        }
      },

      nextTrack: async () => {
        const { state, me } = ctx();
        if (state.dj.djUserId !== me.id || state.dj.queue.length === 0) return;
        await playTrackInternal(state.dj, (state.dj.currentIndex + 1) % state.dj.queue.length);
      },

      setDjVolume: async (volume: number) => {
        const { state, me } = ctx();
        if (state.dj.djUserId !== me.id) return;
        await rtcService.setMusicVolume(volume);
        await broadcast({ type: 'dj', state: { ...state.dj, volume } });
      },

      // ----- Pantalla compartida (requiere permiso del anfitrión) -----
      requestScreenShare: async () => {
        const { state, room, me } = ctx();
        if (!room.allowScreenShare) return { ok: false, error: 'El anfitrión desactivó la pantalla compartida.' };
        if (state.screenShare.status === 'active') return { ok: false, error: 'Ya hay alguien compartiendo pantalla.' };
        if (myRole === 'host') {
          await rtcService.startScreenShare();
          await broadcast({ type: 'screen_share', state: { status: 'active', userId: me.id, userName: me.displayName } });
          return { ok: true, error: null };
        }
        await broadcast({ type: 'screen_share', state: { status: 'requested', userId: me.id, userName: me.displayName } });
        return { ok: true, error: 'Solicitud enviada al anfitrión.' };
      },

      approveScreenShare: async () => {
        if (myRole !== 'host') return;
        const { state } = ctx();
        if (state.screenShare.status !== 'requested') return;
        await broadcast({ type: 'screen_share', state: { ...state.screenShare, status: 'active' } });
      },

      denyScreenShare: async () => {
        if (myRole !== 'host') return;
        await broadcast({ type: 'screen_share', state: { status: 'idle', userId: null, userName: null } });
      },

      stopScreenShare: async () => {
        const { state, me } = ctx();
        if (state.screenShare.userId !== me.id && myRole !== 'host') return;
        if (state.screenShare.userId === me.id) await rtcService.stopScreenShare();
        await broadcast({ type: 'screen_share', state: { status: 'idle', userId: null, userName: null } });
      },

      // ----- Tema de asientos (solo el anfitrión, con un tema comprado y vigente) -----
      applySeatTheme: async (themeId: SeatThemeId) => {
        if (myRole !== 'host') return { ok: false, error: 'Solo el anfitrión puede cambiar el tema de los asientos.' };
        const free = isFreeSeatTheme(themeId);
        const expiresAt = free ? null : seatThemeExpiry(themeId);
        if (!free && !expiresAt) return { ok: false, error: 'Primero compra este tema (15 días).' };
        const { room, me } = ctx();
        const theme = { id: themeId, expiresAt };
        await broadcast({ type: 'seat_theme', theme, by: me });
        void updateRoomConfig(room.id, { seatTheme: theme });
        return { ok: true, error: null };
      },

      // ----- Juegos (solo anfitrión o moderadores los activan) -----
      activateGame: async (gameId: GameId, entries: number[]) => {
        if (!canModerate) return { ok: false, error: 'Solo el anfitrión o un moderador puede activar juegos.' };
        const { room, me } = ctx();
        const clean = [...new Set(entries.filter((e) => Number.isInteger(e) && e >= 0))].sort((a, b) => a - b);
        const game = { gameId, entries: clean.length ? clean : [0], openedBy: me, openedAt: Date.now() };
        await broadcast({ type: 'game', state: game, by: me });
        void updateRoomConfig(room.id, { game });
        return { ok: true, error: null };
      },

      // ----- Mesas multijugador -----
      openGameTable: async (gameId: GameId, maxPlayers: number, entry: number, showHands = false) => {
        if (!canModerate) return { ok: false, error: 'Solo el anfitrión o un administrador puede abrir una mesa.' };
        const { room, me } = ctx();
        const allowed = PLAYER_OPTIONS[gameId];
        const n = allowed.includes(maxPlayers) ? maxPlayers : allowed[allowed.length - 1];
        const prev = room.game.table;
        if (prev && (prev.status === 'lobby' || prev.status === 'playing') && !isMockBackend) {
          await cancelTable(prev.sessionId, prev.entry, prev.players.some((p) => p.id === me.id), gameInfoOf(room.game.gameId ?? gameId).name);
        } else if (prev && (prev.status === 'lobby' || prev.status === 'playing') && prev.players.some((p) => p.id === me.id)) {
          await cancelTable(prev.sessionId, prev.entry, true, gameInfoOf(room.game.gameId ?? gameId).name);
        }
        const r = await openTable(room.id, gameId, n, entry);
        if (!r.ok) return { ok: false, error: r.error };
        const game: RoomGameState = {
          gameId,
          entries: [entry],
          openedBy: me,
          openedAt: Date.now(),
          table: { sessionId: r.sessionId!, maxPlayers: n, entry, players: [], status: 'lobby', seed: 0, startedAt: null, showHands: showHands && (gameId === 'uno' || gameId === 'domino') },
        };
        await broadcast({ type: 'game', state: game, by: me });
        void updateRoomConfig(room.id, { game });
        return { ok: true, error: null };
      },

      /** Unirse a la mesa: solo quien está sentado en un asiento. */
      joinGameTable: async () => {
        const { room, me } = ctx();
        const t = room.game.table;
        if (!t || t.status !== 'lobby') return { ok: false, error: 'No hay una mesa abierta.' };
        if (!mySeat()) return { ok: false, error: 'Sube a un asiento para unirte al juego.' };
        if (t.players.some((p) => p.id === me.id)) return { ok: true, error: null };
        if (t.players.length >= t.maxPlayers) return { ok: false, error: 'La mesa ya está llena.' };
        const r = await joinTable(t.sessionId, t.entry, gameInfoOf(room.game.gameId!).name);
        if (!r.ok) return { ok: false, error: r.error };
        await broadcast({ type: 'game_join', sessionId: t.sessionId, user: me });
        return { ok: true, error: t.entry ? `Te uniste: pagaste ${t.entry} 🪙 de entrada` : 'Te uniste a la mesa' };
      },

      leaveGameTable: async () => {
        const { room, me } = ctx();
        const t = room.game.table;
        if (!t || t.status !== 'lobby' || !t.players.some((p) => p.id === me.id)) return;
        await leaveTable(t.sessionId, t.entry, gameInfoOf(room.game.gameId!).name);
        await broadcast({ type: 'game_leave', sessionId: t.sessionId, userId: me.id });
      },

      startGameTable: async () => {
        if (!canModerate) return { ok: false, error: 'Solo el anfitrión o un administrador puede iniciar.' };
        const { room, me } = ctx();
        const t = room.game.table;
        if (!t || t.status !== 'lobby') return { ok: false, error: 'No hay una mesa esperando.' };
        if (t.players.length < 2) return { ok: false, error: 'Hacen falta al menos 2 jugadores.' };
        const r = await startTable(t.sessionId);
        if (!r.ok) return { ok: false, error: r.error };
        // Los asientos del juego siguen el orden oficial del servidor (así nadie queda con otro orden).
        let players = t.players;
        const order = await fetchTablePlayerOrder(t.sessionId);
        if (order && order.length >= 2) {
          const known = new Map(t.players.map((p) => [p.id, p]));
          const resolved = await Promise.all(order.map(async (id) => known.get(id) ?? (await fetchPublicUser(id))));
          if (resolved.every((p): p is PublicUser => !!p)) players = resolved;
        }
        const game: RoomGameState = { ...room.game, table: { ...t, players, status: 'playing', seed: r.seed ?? 1, startedAt: Date.now() } };
        await broadcast({ type: 'game', state: game, by: me });
        void updateRoomConfig(room.id, { game });
        return { ok: true, error: null };
      },

      closeGameTable: async () => {
        if (!canModerate) return;
        const { room, me } = ctx();
        const t = room.game.table;
        if (t && (t.status === 'lobby' || t.status === 'playing')) {
          await cancelTable(t.sessionId, t.entry, t.players.some((p) => p.id === me.id), gameInfoOf(room.game.gameId!).name);
        }
        const game: RoomGameState = { gameId: null, entries: room.game.entries, openedBy: null, openedAt: null, table: null };
        await broadcast({ type: 'game', state: game, by: me });
        void updateRoomConfig(room.id, { game });
      },

      /** El juego terminó en este teléfono: se reporta el ganador y se anuncia en la sala. */
      finishGameTable: async (winnerId: string | null) => {
        const { room, me } = ctx();
        const t = room.game.table;
        if (!t || t.status !== 'playing') return 0;
        const isPlayer = t.players.some((p) => p.id === me.id);
        let paid = 0;
        if (isPlayer) {
          paid = await reportTableResult({
            sessionId: t.sessionId,
            winnerId,
            meId: me.id,
            playerCount: t.players.length,
            entry: t.entry,
            gameName: gameInfoOf(room.game.gameId!).name,
          });
        }
        // El primer jugador (o el anfitrión) anuncia el final para todos.
        if (t.players[0]?.id === me.id || myRole === 'host') {
          const game: RoomGameState = { ...room.game, table: { ...t, status: 'finished', winnerId } };
          await broadcast({ type: 'game', state: game, by: me });
          void updateRoomConfig(room.id, { game });
        }
        return paid;
      },

      sendGameMp: async (evt: Omit<GameMpEvent, 'type' | 'from'>) => {
        const { me } = ctx();
        await broadcast({ type: 'game_mp', ...evt, from: me.id });
      },

      deactivateGame: async () => {
        if (!canModerate) return;
        const { room, me } = ctx();
        const game = { gameId: null, entries: room.game.entries, openedBy: null, openedAt: null };
        await broadcast({ type: 'game', state: game, by: me });
        void updateRoomConfig(room.id, { game });
      },

      reportGameResult: async (gameId: GameId, result: 'win' | 'lose' | 'draw', entry: number, prize: number) => {
        const { me } = ctx();
        // Las partidas gratis perdidas no se anuncian para no llenar el chat.
        if (result === 'lose' && entry === 0) return;
        await broadcast({ type: 'game_result', result: { user: me, gameId, result, entry, prize } });
      },

      /** El usuario aprobado inicia la captura real cuando recibe el estado `active`. */
      startApprovedScreenShare: async () => {
        const { state, me } = ctx();
        if (state.screenShare.status === 'active' && state.screenShare.userId === me.id && !rtcService.getState().screenSharing) {
          await rtcService.startScreenShare();
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myRole, canModerate, broadcast],
  );
};
