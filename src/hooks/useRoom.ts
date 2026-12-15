import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { isFreeSeatTheme } from '@/constants/seatImages';
import { DJ_LIBRARY, PK_PUNISHMENTS, SEAT_STICKERS, meetsVip } from '@/constants/catalog';
import { toPublicUser } from '@/services/authService';
import { ensurePermission } from '@/services/deviceService';
import { seatThemeExpiry, sendGift as sendGiftTx } from '@/services/economyService';
import { MOCK_USERS } from '@/services/mockData';
import { createRoomChannel, type ChannelStatus, type RoomChannel } from '@/services/realtimeService';
import {
  banFromRoom,
  closeRoom as closeRoomRemote,
  fetchRecentChat,
  fetchSeats,
  fetchTopDonors,
  findPkOpponent,
  getRoom,
  persistChatMessage,
  persistSeat,
  setModerator as setModeratorRemote,
  updateRoomConfig,
} from '@/services/roomService';
import { rtcService } from '@/services/rtcService';
import { isMockBackend } from '@/services/supabase';
import { detectLanguage, translate } from '@/services/translationService';
import { appStore, trackMission, useApp } from '@/store/appStore';
import type {
  ChatMessage,
  ChatReplyRef,
  DjState,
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
        trackMission('m-join');

        channel = createRoomChannel(room.id, room.host.id);
        channelRef.current = channel;
        unsubs.push(channel.onEvent((event) => dispatch({ type: 'event', event, meId: me.id })));
        unsubs.push(channel.onPresence((members) => dispatch({ type: 'presence', members })));
        unsubs.push(channel.onStatus(setChannelStatus));
        await channel.connect(me);
        if (cancelled) return;

        const amHost = room.host.id === me.id;
        await rtcService.joinRoom({ roomId: room.id, userId: me.id, mode: room.mode, asBroadcaster: amHost });
        rtcService.registerUsers(seats.filter((s) => s.user).map((s) => s.user!.id));

        await channel.send({ type: 'member_join', user: me, entranceEffectId: appStore.getState().user?.entranceEffectId ?? 'none' });

        // El anfitrión ocupa automáticamente el asiento 0 si está libre.
        if (amHost && !seats[0]?.user) {
          await channel.send({ type: 'seat_take', seatIndex: 0, user: me });
        }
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
        const clean = text.trim().slice(0, 300);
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
        };
        await broadcast({ type: 'chat', message });
        void persistChatMessage(message);
        trackMission('m-chat');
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
        void persistSeat(room.id, { ...seat, user: me });
        trackMission('m-seat');
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return true;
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
        return { ok: true, error: null };
      },

      toggleCamera: async () => {
        const seat = mySeat();
        if (!seat) return { ok: false, error: 'Súbete a un espacio para activar la cámara.' };
        if (!(await ensurePermission('camera'))) return { ok: false, error: 'Permiso de cámara denegado.' };
        const next = !rtcService.getState().cameraOn;
        await rtcService.setCamera(next);
        await broadcast({ type: 'seat_state', seatIndex: seat.index, micOn: rtcService.getState().micOn, cameraOn: next });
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

      spinPunishment: async () => {
        if (myRole !== 'host') return null;
        const punishment = pick(PK_PUNISHMENTS);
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
