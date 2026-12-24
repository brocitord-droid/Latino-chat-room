import { appAlert } from '@/components/ui/AppAlert';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GameLobby, GamePickerSheet } from '@/components/games/GameControls';
import { GameTablePanel } from '@/components/games/GameTablePanel';
import { ReportModal } from '@/components/profile/ReportModal';
import { CameraGrid } from '@/components/room/CameraGrid';
import { DiceOverlay, type DiceOverlayHandle } from '@/components/room/dice/DiceOverlay';
import { diceChatText, rouletteChatText } from '@/components/room/dice/diceRandom';
import { ChatPanel } from '@/components/room/ChatPanel';
import { DjSheet } from '@/components/room/DjSheet';
import { GiftAnimationLayer } from '@/components/room/GiftAnimationLayer';
import { GiftSheet } from '@/components/room/GiftSheet';
import { pickImage } from '@/services/deviceService';
import { DriftingLayer } from '@/components/room/DriftingLayer';
import { StickerSheet } from '@/components/room/StickerSheet';
import { sendRoomHeartbeat } from '@/services/roomService';
import { PunishmentEditorSheet } from '@/components/room/PunishmentEditorSheet';
import { VerticalGuests } from '@/components/room/VerticalGuests';
import { useGlobalChat } from '@/hooks/useGlobalChat';
import { GLOBAL_MAX_CHARS, sendGlobalMessage } from '@/services/globalChatService';
import { GiftCounterContext } from '@/components/room/GiftCounter';
import { HelpReportSheet } from '@/components/room/HelpReportSheet';
import { MessageActionSheet } from '@/components/room/MessageActionSheet';
import { PkBar, PkControlSheet } from '@/components/room/PkBar';
import { RoomControls } from '@/components/room/RoomControls';
import { ConnectionBanner, EntranceBanner, InvitePrompt, RoomHeader } from '@/components/room/RoomOverlays';
import { EmptySeatSheet, ExpressionSheet, MembersSheet, MoreSheet, RoomSettingsSheet, TopDonorsSheet } from '@/components/room/RoomSheets';
import { RtcVideoView } from '@/components/room/RtcVideoView';
import { ScreenSharePanel } from '@/components/room/ScreenShare';
import { SeatGrid } from '@/components/room/SeatGrid';
import { RoomVideoPlayer } from '@/components/room/RoomVideoPlayer';
import { ScreenShareStage } from '@/components/room/ScreenShareStage';
import { PkStage } from '@/components/room/PkStage';
import { PkInviteSheet } from '@/components/room/PkInviteSheet';
import { PkInviteDialogs, PkVoiceControls, usePkAudio } from '@/components/room/PkLive';
import { usePkMatch } from '@/hooks/usePkMatch';
import { fetchPkStreaks, stopPkMatch } from '@/services/pkService';
import { isMockBackend } from '@/services/supabase';
import { VideoPickerSheet } from '@/components/room/VideoPickerSheet';
import { useRoomVideo } from '@/hooks/useRoomVideo';
import { getMiniRoom, onCloseMiniRoom, onLeaveMiniRoom, setMiniRoom } from '@/store/miniRoom';
import { RoomPasswordSheet, RoomGate } from '@/components/room/RoomPrivate';
import { CompactConfirm, IconMenu } from '@/components/ui';
import { rtcService } from '@/services/rtcService';
import { updateSettings, useApp } from '@/store/appStore';
import { enterPip, pipSupported, usePipMode } from '@/hooks/usePipMode';
import { SeatThemeSheet } from '@/components/room/SeatThemePicker';
import { UserActionSheet } from '@/components/room/UserActionSheet';
import { Button, EmptyState, PressableScale, Screen, showToast } from '@/components/ui';
import { useRoom } from '@/hooks/useRoom';
import { useRtcState } from '@/hooks/useRtcState';
import { TEXTURES } from '@/constants/textures';
import { colors, radius, ForceDarkPalette } from '@/theme/dark';
import type { ChatMessage, PkState, PublicUser, RoomRole, Seat } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

type SheetName =
  | 'gift'
  | 'user'
  | 'emptySeat'
  | 'members'
  | 'invitePick'
  | 'donors'
  | 'expressions'
  | 'settings'
  | 'more'
  | 'dj'
  | 'pk'
  | 'report'
  | 'games'
  | 'seatTheme'
  | 'helpReport'
  | 'video'
  | 'password'
  | null;

function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const roomId = String(id);
  const { state, me, myRole, mySeatIndex, canModerate, canConfigure, volumes, channelStatus, micOn, cameraOn, actions } = useRoom(roomId);
  const rtc = useRtcState();
  // PK real entre salas (con servidor). En modo demo se usa el PK simulado.
  const realPk = !isMockBackend;
  const pkReal = usePkMatch(roomId, realPk && state.status === 'ready');
  const pkMatch = pkReal.match;
  const pkSide = pkReal.side;
  const pk: PkState = useMemo(() => {
    if (!realPk) return state.pk;
    const idle: PkState = { phase: 'idle', opponentRoomId: null, opponentHost: null, ourScore: 0, theirScore: 0, endsAt: null, durationSec: 0, punishment: state.pk.punishment, winner: null };
    if (!pkMatch || !pkSide) return idle;
    const ours = pkSide === 'a' ? pkMatch.scoreA : pkMatch.scoreB;
    const theirs = pkSide === 'a' ? pkMatch.scoreB : pkMatch.scoreA;
    const base = {
      ...idle,
      opponentRoomId: pkSide === 'a' ? pkMatch.roomB : pkMatch.roomA,
      opponentHost: pkReal.opponent?.host ?? null,
      ourScore: ours,
      theirScore: theirs,
      durationSec: pkMatch.durationSec,
      endsAt: pkMatch.endsAt !== null ? pkMatch.endsAt - pkMatch.clockOffset : null,
    };
    if (pkMatch.status === 'pending') return pkSide === 'a' ? { ...base, phase: 'matching' } : idle;
    const over = pkMatch.status === 'ended' || (pkMatch.endsAt !== null && Date.now() + pkMatch.clockOffset >= pkMatch.endsAt);
    if (pkMatch.status === 'active' && !over) return { ...base, phase: 'fighting' };
    if (pkMatch.status === 'active' || pkMatch.status === 'ended')
      return { ...base, phase: 'punishment', winner: ours > theirs ? 'us' : ours < theirs ? 'them' : 'draw' };
    return idle;
  }, [realPk, state.pk, pkMatch, pkSide, pkReal.opponent]);
  // Voz entre las dos salas (los anfitriones) y silencio del rival en mi sala.
  usePkAudio(pkMatch, pkSide, state.room?.host.id === me?.id, pkReal.opponent?.host.id ?? null, state.room?.mode === 'multi_camera');
  // Sala de voz en PK con una sala multi-cámara: se recibe la imagen del anfitrión rival.
  const pkVideoOn = state.room?.mode === 'multi_audio' && state.pk.phase !== 'idle' && state.pk.phase !== 'matching' && !!state.pk.opponentRoomId;
  useEffect(() => {
    if (!pkVideoOn) return undefined;
    void rtcService.setReceiveVideo(true).catch(() => undefined);
    return () => void rtcService.setReceiveVideo(false).catch(() => undefined);
  }, [pkVideoOn]);
  // Racha de PK ganados seguidos de cada sala.
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!pkMatch) return;
    void fetchPkStreaks(pkMatch.roomA, pkMatch.roomB).then(setStreaks);
  }, [pkMatch?.id, pkMatch?.status]);
  // Video de YouTube (solo salas multi-audio): estado compartido por el servidor.
  const roomVideo = useRoomVideo(roomId, state.room?.mode === 'multi_audio', (count, text) => {
    if (count) void actions.applyVideoMode(count, text);
  });

  // Imagen en imagen (Android): al salir al inicio, la sala sigue en una ventana flotante.
  const pip = usePipMode(state.status === 'ready', roomVideo ? [16, 10] : state.room?.mode === 'multi_camera' ? [3, 4] : [9, 16]);
  // Filtro de belleza de la cámara (piel limpia): se guarda en Ajustes y se aplica al encender la cámara.
  const beautyLevel = useApp((s) => s.settings.beautyLevel ?? 2);
  useEffect(() => {
    void rtcService.setBeauty(beautyLevel);
  }, [beautyLevel]);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [dialog, setDialog] = useState<'exit' | 'leaveSeat' | null>(null);
  // Dados 3D / ruleta 000–999: los activa el anfitrión (solo uno a la vez).
  const funMode = state.room?.funMode ?? 'none';
  const diceMode = funMode === 'dice';
  const [floorY, setFloorY] = useState<number | undefined>(undefined);
  const diceRef = useRef<DiceOverlayHandle>(null);
  const controlsRef = useRef<React.ComponentRef<typeof View>>(null);
  const [privateOn, setPrivateOn] = useState<boolean | null>(null);
  const navigation = useNavigation();
  // Al volver a la sala desde el cuadrito, se quita el cuadrito.
  useFocusEffect(
    useCallback(() => {
      const m = getMiniRoom();
      if (m && m.id === roomId) setMiniRoom(null);
    }, [roomId]),
  );
  // Cerrar desde el cuadrito: salimos de la sala (sigue montada debajo de la pantalla actual).
  useEffect(
    () =>
      onLeaveMiniRoom((id) => {
        if (id === roomId) navigation.goBack();
      }),
    [roomId, navigation],
  );
  // Latido del anfitrión cada 30 s: actualiza cuántas personas hay (lo que se ve en la lista de salas)
  // y avisa que sigue conectado. Si cierra la app y no vuelve en 2 minutos, el servidor cierra la sala.
  // En la sala oficial (sin anfitrión) cualquiera de los presentes actualiza el número de personas.
  const hbRoomId = state.room && !state.room.isClosed && (state.room.isHouse || state.room.host.id === me?.id) ? state.room.id : null;
  const memberCountRef = useRef(0);
  memberCountRef.current = state.members.length;
  useEffect(() => {
    if (!hbRoomId) return undefined;
    const beat = () => void sendRoomHeartbeat(hbRoomId, Math.max(1, memberCountRef.current));
    beat();
    const t = setInterval(beat, 30000);
    return () => clearInterval(t);
  }, [hbRoomId]);
  // Cuando entra o sale alguien, el número se actualiza a los pocos segundos.
  useEffect(() => {
    if (!hbRoomId) return undefined;
    const t = setTimeout(() => void sendRoomHeartbeat(hbRoomId, Math.max(1, memberCountRef.current)), 3000);
    return () => clearTimeout(t);
  }, [hbRoomId, state.members.length]);

  // El anfitrión entra a otra sala: su sala minimizada se cierra para todos.
  const closeRoomRef = useRef<() => Promise<void>>(async () => undefined);
  useEffect(
    () =>
      onCloseMiniRoom(async (id) => {
        if (id !== roomId) return;
        await closeRoomRef.current().catch(() => undefined);
        navigation.goBack();
      }),
    [roomId, navigation],
  );
  const [selectedUser, setSelectedUser] = useState<PublicUser | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [inviteSeatIndex, setInviteSeatIndex] = useState<number | undefined>(undefined);
  const [giftTarget, setGiftTarget] = useState<string | undefined>(undefined);
  const [menuMessage, setMenuMessage] = useState<ChatMessage | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [reportTarget, setReportTarget] = useState<{ user: PublicUser; messageId?: string } | null>(null);
  // Partida multijugador abierta en pantalla (jugadores y espectadores).
  const [viewSession, setViewSession] = useState<string | null>(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [punishEdit, setPunishEdit] = useState(false);
  const [chatTab, setChatTab] = useState<'room' | 'global'>('room');
  const globalChat = useGlobalChat(chatTab === 'global');
  const [gameMinimized, setGameMinimized] = useState(false);
  const roomTable = state.room?.game.table ?? null;
  const tableKey = roomTable ? `${roomTable.sessionId}-${roomTable.status}` : null;

  // Al empezar la partida, se abre sola para los jugadores. Si la mesa se cierra o cambia, se cierra la vista.
  useEffect(() => {
    if (!roomTable || roomTable.status === 'cancelled') {
      setViewSession(null);
      return;
    }
    if (viewSession && viewSession !== roomTable.sessionId) setViewSession(null);
    if (roomTable.status === 'playing' && me && roomTable.players.some((p) => p.id === me.id) && viewSession !== roomTable.sessionId) {
      setViewSession(roomTable.sessionId);
      setGameMinimized(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKey]);

  const { room, seats } = state;
  const mySeat = mySeatIndex !== null ? seats[mySeatIndex] : null;
  const seatedIds = useMemo(() => seats.filter((s) => s.user).map((s) => s.user!.id), [seats]);
  const donors = useMemo(() => Object.values(state.donors).sort((a, b) => b.totalCoins - a.totalCoins), [state.donors]);
  const djUser = useMemo(
    () => state.members.find((m) => m.user.id === state.dj.djUserId)?.user ?? seats.find((s) => s.user?.id === state.dj.djUserId)?.user ?? null,
    [state.members, state.dj.djUserId, seats],
  );

  const roleOf = (userId: string): RoomRole => {
    if (!room) return 'member';
    if (room.host.id === userId) return 'host';
    return room.moderatorIds.includes(userId) ? 'moderator' : 'member';
  };

  // Inicia la captura real cuando el anfitrión aprueba mi solicitud.
  useEffect(() => {
    if (state.screenShare.status === 'active' && state.screenShare.userId === me?.id) {
      void actions.startApprovedScreenShare();
    }
  }, [state.screenShare, me?.id, actions]);

  // Cada tirada (mía o de otro, llega por tiempo real) se anima con los mismos valores en todos los teléfonos.
  const lastDiceId = state.lastDice?.id;
  useEffect(() => {
    const d = state.lastDice;
    if (d) diceRef.current?.rollTwoDiceFromSeat(d.seatIndex, d.userName, d.values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastDiceId]);
  const lastSpinId = state.lastRoulette?.id;
  useEffect(() => {
    const r = state.lastRoulette;
    if (r) diceRef.current?.spinRouletteFromSeat(r.seatIndex, r.userName, r.number, r.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSpinId]);

  // Live vertical: el anfitrión entra directo al asiento de transmisión con cámara y micrófono encendidos
  // (en esta vista no hay asientos para tocar, por eso antes nunca empezaba la transmisión).
  const autoLiveDone = useRef(false);
  const vRoom = state.room;
  const vHostSeatEmpty = !state.seats[0]?.user;
  useEffect(() => {
    if (autoLiveDone.current || state.status !== 'ready' || !vRoom || vRoom.mode !== 'vertical_live') return;
    if (!me || vRoom.host.id !== me.id || !vHostSeatEmpty) return;
    autoLiveDone.current = true;
    void (async () => {
      const ok = await actions.takeSeat(0);
      if (!ok) {
        autoLiveDone.current = false;
        showToast('Activa los permisos de cámara y micrófono para transmitir', 'error');
        return;
      }
      // Se espera a que el asiento quede registrado antes de encender la cámara y el micrófono.
      await new Promise((r) => setTimeout(r, 700));
      const cam = await actions.toggleCamera();
      if (!cam.ok && cam.error) showToast(cam.error, 'error');
      await actions.toggleMic();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, vRoom?.id, vHostSeatEmpty, me?.id]);

  // ---------- Estados terminales ----------
  if (state.status !== 'ready' || !room || !me) {
    const info: Record<string, { icon: 'hourglass' | 'alert-circle' | 'lock-closed' | 'exit' | 'ban' | 'search'; title: string; subtitle?: string }> = {
      loading: { icon: 'hourglass', title: 'Entrando a la sala…' },
      not_found: { icon: 'search', title: 'Sala no encontrada' },
      closed: { icon: 'lock-closed', title: 'La sala fue cerrada', subtitle: 'El anfitrión terminó la transmisión.' },
      kicked: { icon: 'exit', title: 'Fuiste expulsado', subtitle: 'Un moderador te sacó de la sala.' },
      banned: { icon: 'ban', title: 'Estás vetado de esta sala', subtitle: 'No puedes volver a entrar.' },
      error: { icon: 'alert-circle', title: 'No se pudo entrar', subtitle: state.error ?? undefined },
    };
    const current = info[state.status] ?? info.loading;
    return (
      <Screen back title="">
        <View style={styles.center}>
          {state.status === 'loading' ? <ActivityIndicator color={colors.gold} size="large" /> : null}
          <EmptyState icon={current.icon} title={current.title} subtitle={current.subtitle} />
          {state.status !== 'loading' ? <Button title="Volver" onPress={() => router.back()} /> : null}
        </View>
      </Screen>
    );
  }

  const isHost = myRole === 'host';
  const activeGame = room.game;
  const table = activeGame.table ?? null;
  const showTable = !!table && !!activeGame.gameId && viewSession === table.sessionId && (table.status === 'playing' || table.status === 'finished');
  const presentIds = state.members.map((m) => m.user.id);
  // A quién se le puede regalar: anfitrión, sentados y quienes están en la sala. Nunca a uno mismo.
  const recipients: PublicUser[] = (() => {
    const list: PublicUser[] = [room.host, ...seats.filter((s) => s.user).map((s) => s.user!), ...state.members.map((m) => m.user)];
    const seen = new Set<string>();
    return list.filter((u) => {
      if (!u || u.id === me.id || seen.has(u.id)) return false;
      seen.add(u.id);
      return true;
    });
  })();

  // ---------- Handlers ----------
  const openUser = (user: PublicUser) => {
    setSelectedUser(user);
    setSelectedSeat(seats.find((s) => s.user?.id === user.id) ?? null);
    setSheet('user');
  };

  // Tocar un asiento vacío = subirte. Tocar tu propio asiento = bajarte (con confirmación).
  const onSeatPress = (seat: Seat) => {
    // Con los dados activos, tocar un asiento lanza los dados desde ahí (si no estás sentado, tocar uno vacío te sube).
    if (diceMode && !(!seat.user && !mySeat)) {
      void actions.rollDice(seat.index).then(toast);
      return;
    }
    if (seat.user) {
      if (seat.user.id === me?.id) setDialog('leaveSeat');
      else openUser(seat.user);
      return;
    }
    if (seat.isLocked && !canModerate) {
      showToast('Este asiento está bloqueado por el anfitrión.', 'info');
      return;
    }
    void actions.takeSeat(seat.index).then((ok) =>
      ok ? showToast(`Te subiste al asiento ${seat.index + 1}`, 'success') : showToast('No se pudo tomar el asiento (¿permiso de micrófono?)', 'error'),
    );
  };
  // Mantener presionado: moderadores bloquean o invitan en asientos vacíos.
  const onSeatLongPress = (seat: Seat) => {
    if (seat.user) return openUser(seat.user);
    if (!canModerate) return onSeatPress(seat);
    setSelectedSeat(seat);
    setSheet('emptySeat');
  };

  const onMessageLongPress = (message: ChatMessage) => setMenuMessage(message);


  const toast = (result: { ok: boolean; error: string | null } | void) => {
    if (result && result.error) showToast(result.error, result.ok ? 'info' : 'error');
  };

  const leave = () => setDialog('exit');
  closeRoomRef.current = actions.closeRoom;

  // Minimizar: la sala sigue sonando en un cuadrito flotante mientras navegas por la app.
  const minimize = () => {
    setMiniRoom({ id: room.id, title: room.title, coverUrl: room.coverUrl, seated: !!mySeat, isHost: isHost && !room.isHouse });
    router.push('/');
  };

  const isVertical = room.mode === 'vertical_live';
  const isReports = room.kind === 'reports';
  const gameOpen = showTable && !gameMinimized;
  const hostSeat = seats[0];

  return (
    <ForceDarkPalette>
    <GiftCounterContext.Provider value={room.giftCounter !== false ? state.giftTotals : null}>
    <View style={styles.root}>
      <StatusBar style="light" />
      {/* Fondo */}
      {isVertical && hostSeat?.user ? (
        <View style={StyleSheet.absoluteFill}>
          <RtcVideoView roomId={room.id} user={hostSeat.user} isLocal={hostSeat.user.id === me.id} cameraOn={hostSeat.cameraOn || hostSeat.user.id !== me.id} />
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent', 'rgba(0,0,0,0.75)']} style={StyleSheet.absoluteFill} />
        </View>
      ) : room.backgroundUrl ? (
        <View style={StyleSheet.absoluteFill}>
          <Image source={{ uri: room.backgroundUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['rgba(5,2,12,0.45)', 'rgba(5,2,12,0.15)', 'rgba(5,2,12,0.75)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
        </View>
      ) : (
        <>
          <Image
            source={{ uri: room.coverUrl }}
            style={[StyleSheet.absoluteFill, { opacity: isReports ? 0.85 : 0.25 }, isReports && styles.blurWeb]}
            blurRadius={isReports ? 16 : 20}
          />
          <LinearGradient
            colors={isReports ? ['rgba(26,11,51,0.3)', 'rgba(11,6,20,0.62)', 'rgba(5,2,12,0.95)'] : ['rgba(26,11,51,0.85)', 'rgba(11,6,20,0.95)', '#05020C']}
            style={StyleSheet.absoluteFill}
          />
          <DriftingLayer source={TEXTURES.roomBokeh} opacity={isReports ? 0.35 : 0.45} />
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'transparent', 'rgba(0,0,0,0.55)']} locations={[0, 0.18, 0.7, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </>
      )}

      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {pip ? null : (
          <RoomHeader
            room={room}
            memberCount={state.members.length}
            topDonors={donors}
            onHostPress={() => openUser(room.host)}
            onMembersPress={() => setSheet('members')}
            onDonorsPress={() => setSheet('donors')}
            onClose={leave}
          />
          )}
          <ConnectionBanner channelStatus={channelStatus} rtcState={rtc.connectionState} />
          {rtc.fallbackReason ? <Text style={styles.mockNote}>Modo mock RTC · {rtc.fallbackReason}</Text> : null}
          <PkBar pk={pk} host={room.host} ourStreak={streaks[room.id] ?? room.pkStreak ?? 0} theirStreak={pk.opponentRoomId ? streaks[pk.opponentRoomId] ?? 0 : 0} />
          <ScreenSharePanel
            state={state.screenShare}
            meId={me.id}
            isHost={isHost}
            onApprove={() => void actions.approveScreenShare()}
            onDeny={() => void actions.denyScreenShare()}
            onStop={() => void actions.stopScreenShare()}
          />
          <GameLobby
            game={activeGame}
            meId={me.id}
            seated={!!mySeat}
            canManage={canModerate}
            viewing={showTable && !gameMinimized}
            onJoin={() => void actions.joinGameTable().then(toast)}
            onLeave={() => void actions.leaveGameTable()}
            onStart={() => void actions.startGameTable().then(toast)}
            onClose={() => void actions.closeGameTable()}
            onWatch={() => {
              if (table) setViewSession(table.sessionId);
              setGameMinimized(false);
            }}
            onNewTable={() => setSheet('games')}
          />
          {state.dj.isPlaying && state.dj.queue[state.dj.currentIndex] ? (
            <Pressable style={styles.djPill} onPress={() => setSheet('dj')}>
              <Ionicons name="musical-notes" size={13} color={colors.gold} />
              <Text style={styles.djText} numberOfLines={1}>
                {state.dj.queue[state.dj.currentIndex].title} · DJ {djUser?.displayName ?? ''}
              </Text>
            </Pressable>
          ) : null}

          {room.mode === 'multi_audio' && roomVideo ? <RoomVideoPlayer roomId={room.id} video={roomVideo} canControl={canModerate} /> : null}
          {pk.phase !== 'idle' && pk.phase !== 'matching' && pk.opponentRoomId && !isVertical ? (
            <PkStage
              seats={seats}
              roomId={room.id}
              meId={me.id}
              opponentRoomId={pk.opponentRoomId}
              onSeatPress={onSeatPress}
              controls={
                realPk && isHost && pkMatch && pkMatch.status === 'active' ? (
                  <PkVoiceControls match={pkMatch} side={pkSide!} onChanged={() => void pkReal.refresh()} />
                ) : null
              }
            />
          ) : state.screenShare.status === 'active' && state.screenShare.userId && !isVertical ? (
            <ScreenShareStage
              state={state.screenShare}
              meId={me.id}
              isHost={isHost}
              seats={seats}
              volumes={volumes}
              hostId={room.host.id}
              onSeatPress={onSeatPress}
              onSeatLongPress={onSeatLongPress}
              onStop={() => void actions.stopScreenShare()}
            />
          ) : room.mode === 'multi_audio' && !(pip && roomVideo) ? (
            <SeatGrid compact={gameOpen} dense={!!roomVideo} seatTheme={room.seatTheme} layout={room.mode === 'multi_audio' ? room.seatLayout : 'grid'} shape={room.mode === 'multi_audio' ? room.seatShape : 'circle'} seats={seats} volumes={volumes} hostId={room.host.id} moderatorIds={room.moderatorIds} interactions={state.interactions} onSeatPress={onSeatPress} onSeatLongPress={onSeatLongPress} />
          ) : room.mode === 'multi_camera' ? (
            <CameraGrid compact={gameOpen} design={room.cameraLayout} seatTheme={room.seatTheme} roomId={room.id} seats={seats} meId={me.id} volumes={volumes} hostId={room.host.id} onSeatPress={onSeatPress} onSeatLongPress={onSeatLongPress} onFlipCamera={() => void actions.switchCamera()} />
          ) : (
            <View style={styles.flex} />
          )}

          {showTable && table && activeGame.gameId ? (
            <GameTablePanel
              key={table.sessionId}
              gameId={activeGame.gameId}
              table={table}
              me={me}
              presentIds={presentIds}
              minimized={gameMinimized}
              onMinimize={() => setGameMinimized(true)}
              onExit={() => setViewSession(null)}
              onResult={(winnerId) =>
                void actions.finishGameTable(winnerId).then((paid) => {
                  if (winnerId === me.id) showToast(paid ? `¡Ganaste ${paid.toLocaleString()} monedas!` : '¡Ganaste!', 'success');
                  else if (winnerId === null && paid) showToast(`Empate: te devolvimos ${paid.toLocaleString()} monedas`, 'info');
                })
              }
              sendMp={(e) => void actions.sendGameMp(e)}
            />
          ) : null}

          {isVertical && !pip ? (
            <VerticalGuests roomId={room.id} seats={seats} meId={me.id} canInvite={canModerate} onSeatPress={onSeatPress} onSeatLongPress={onSeatLongPress} />
          ) : null}
          {pip ? null : (
          <View style={[styles.chat, isVertical && styles.chatVertical, gameOpen && styles.chatWithGame]}>
            <View style={styles.chatTabs}>
              {(['room', 'global'] as const).map((t) => (
                <Pressable key={t} onPress={() => setChatTab(t)} style={[styles.chatTab, chatTab === t && styles.chatTabOn]} accessibilityRole="tab" accessibilityState={{ selected: chatTab === t }}>
                  <Text style={[styles.chatTabText, chatTab === t && styles.chatTabTextOn]}>{t === 'room' ? 'Sala' : <><Glyph e="🌐" size={13} /> Global</>}</Text>
                  {t === 'global' && globalChat.unread > 0 && chatTab !== 'global' ? <View style={styles.chatDot} /> : null}
                </Pressable>
              ))}
            </View>
            <ChatPanel messages={chatTab === 'global' ? globalChat.messages : state.messages} onUserPress={openUser} onMessageLongPress={onMessageLongPress} compact={isVertical} light={isReports} meId={me.id} />
          </View>
          )}
          {isReports && !pip ? (
            <PressableScale style={styles.reportBtn} onPress={() => setSheet('helpReport')} accessibilityRole="button" accessibilityLabel="Dejar un reporte">
              <LinearGradient colors={['#FFE08A', '#F5C542', '#C8901E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.reportBtnInner}>
                <Ionicons name="document-text" size={18} color="#2A1A00" />
                <Text style={styles.reportBtnText}>Dejar un reporte</Text>
              </LinearGradient>
            </PressableScale>
          ) : null}

          {pip ? null : (
          <View
            ref={controlsRef}
            onLayout={() =>
              requestAnimationFrame(() => controlsRef.current?.measureInWindow((_x, y) => { if (y > 0) setFloorY(y); }))
            }
          >
          {funMode !== 'none' ? (
            <View style={styles.diceBar}>
              <Image source={require('../../../assets/logo-256.webp')} style={styles.funLogo} />
              <Text style={styles.diceBarText} numberOfLines={2}>
                {diceMode ? 'Dados · toca un asiento o Tirar' : mySeat ? 'Ruleta 000–999' : 'Ruleta 000–999 · súbete a un asiento'}
              </Text>
              <PressableScale
                onPress={() => void (diceMode ? actions.rollDice(mySeat?.index ?? 0) : actions.spinRoulette()).then(toast)}
                style={styles.diceBtn}
                accessibilityRole="button"
                accessibilityLabel={diceMode ? 'Tirar los dados' : 'Girar la ruleta'}
              >
                <Text style={styles.diceBtnText}>{diceMode ? 'Tirar' : 'Girar'}</Text>
              </PressableScale>
              {canModerate ? (
                <Pressable onPress={() => void actions.setFunMode('none').then(toast)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Desactivar">
                  <Ionicons name="close-circle" size={26} color="rgba(255,255,255,0.8)" />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <RoomControls
            seated={!!mySeat}
            micOn={micOn}
            cameraOn={cameraOn}
            isMuted={!!mySeat?.isMuted}
            showCamera={room.mode !== 'multi_audio'}
            flipInBar={isVertical}
            globalPrice={chatTab === 'global' ? globalChat.price : null}
            maxChars={chatTab === 'global' ? GLOBAL_MAX_CHARS : 300}
            onSend={(t) => {
              if (chatTab === 'global') {
                void sendGlobalMessage(t, globalChat.price).then((r) => {
                  if (!r.ok && r.error) showToast(r.error, 'error');
                });
                return;
              }
              void actions.sendChat(t, replyTo ?? undefined);
              setReplyTo(null);
            }}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onToggleMic={() => void actions.toggleMic().then(toast)}
            onToggleCamera={() => void actions.toggleCamera().then(toast)}
            onSwitchCamera={() => void actions.switchCamera()}
            onExpressions={() => setSheet('expressions')}
            onGift={() => {
              setGiftTarget(undefined);
              setSheet('gift');
            }}
            onMore={() => setSheet('more')}
            onVideo={room.mode === 'multi_audio' && canModerate ? () => setSheet('video') : undefined}
            videoOn={!!roomVideo}
            onPhoto={
              room.allowPhotos || canModerate
                ? () =>
                    void pickImage().then((uri) => {
                      if (!uri) return;
                      showToast('Enviando foto…', 'info');
                      void actions.sendPhoto(uri, replyTo ?? undefined).then((r) => {
                        if (!r.ok) showToast(r.error ?? 'No se pudo enviar', 'error');
                        setReplyTo(null);
                      });
                    })
                : undefined
            }
            onSticker={() => setStickersOpen(true)}
            onLeaveSeat={() => void actions.leaveSeat()}
            unreadBadge={isHost && state.screenShare.status === 'requested' ? 1 : undefined}
          />
          </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Capas superpuestas */}
      <GiftAnimationLayer queue={state.giftQueue} onDone={actions.giftAnimationDone} />
      {/* Dados 3D: encima de todo (también del chat) y sin bloquear toques. */}
      <DiceOverlay
        ref={diceRef}
        floorY={floorY}
        onRollEnd={(r) => actions.localNote(diceChatText(r.userName, r.seatIndex, r), true)}
        onSpinEnd={(r) => actions.localNote(rouletteChatText(r.userName, r.number), true)}
      />
      <EntranceBanner entrance={state.entrance} onDone={actions.dismissEntrance} />
      <InvitePrompt
        invite={state.invites[0]}
        onAccept={(i) => void actions.acceptInvite(i)}
        onDecline={actions.declineInvite}
      />

      {/* Hojas */}
      <GiftSheet
        visible={sheet === 'gift'}
        onClose={() => setSheet(null)}
        recipients={recipients}
        defaultRecipientId={giftTarget && giftTarget !== me.id ? giftTarget : undefined}
        onSend={actions.sendGift}
      />
      <UserActionSheet
        visible={sheet === 'user'}
        onClose={() => setSheet(null)}
        user={selectedUser}
        seat={selectedSeat}
        seats={seats}
        meId={me.id}
        myRole={myRole}
        targetRole={selectedUser ? roleOf(selectedUser.id) : 'member'}
        iAmSeated={!!mySeat}
        actions={{
          inviteToSeat: (u) => void actions.inviteToSeat(u).then(() => showToast(`Invitación enviada a ${u.displayName}`, 'success')),
          muteSeat: (i, m) => void actions.muteSeat(i, m),
          moveUser: (f, t) => void actions.moveUser(f, t),
          removeFromSeat: (i) => void actions.removeFromSeat(i),
          expel: (u) => void actions.expel(u),
          ban: (u) => void actions.ban(u),
          setModerator: (u, v) => void actions.setModerator(u, v),
          interact: (t, e) => void actions.interact(t, e).then(toast),
          sendGiftTo: (u) => {
            setGiftTarget(u.id);
            setTimeout(() => setSheet('gift'), 250);
          },
          report: (u) => {
            setReportTarget({ user: u });
            setTimeout(() => setSheet('report'), 250);
          },
        }}
      />
      <EmptySeatSheet
        visible={sheet === 'emptySeat'}
        onClose={() => setSheet(null)}
        seat={selectedSeat}
        canModerate={canModerate}
        iAmSeated={!!mySeat}
        onTake={(i) => void actions.takeSeat(i).then((ok) => !ok && showToast('No se pudo tomar el asiento (¿permiso de micrófono?)', 'error'))}
        onLock={(i, l) => void actions.lockSeat(i, l)}
        onInvite={(i) => {
          setInviteSeatIndex(i);
          setTimeout(() => setSheet('invitePick'), 250);
        }}
      />
      <MembersSheet visible={sheet === 'members'} onClose={() => setSheet(null)} members={state.members} roleOf={roleOf} seatedIds={seatedIds} onSelect={openUser} />
      <MembersSheet
        visible={sheet === 'invitePick'}
        onClose={() => setSheet(null)}
        members={state.members}
        roleOf={roleOf}
        seatedIds={seatedIds}
        pickMode
        title="Invitar a un asiento"
        onSelect={(u) => void actions.inviteToSeat(u, inviteSeatIndex).then((r) => toast(r.ok ? { ok: true, error: `Invitación enviada a ${u.displayName}` } : r))}
      />
      <TopDonorsSheet visible={sheet === 'donors'} onClose={() => setSheet(null)} donors={donors} onSelect={openUser} />
      <ExpressionSheet
        visible={sheet === 'expressions'}
        onClose={() => setSheet(null)}
        seated={!!mySeat}
        onSticker={(sid) => void actions.sendSticker(sid).then(toast)}
        onReaction={(e) => void actions.sendReaction(e).then(toast)}
      />
      <RoomSettingsSheet
        key={`${room.mode}-${room.seatCount}`}
        visible={sheet === 'settings'}
        onClose={() => setSheet(null)}
        room={room}
        isHost={canConfigure}
        canClose={!room.isHouse}
        canAnnounce={room.isHouse ? canConfigure : true}
        onApply={(count, mode) => void actions.setSeatConfig(count, mode)}
        onAnnouncement={(t) => void actions.updateAnnouncement(t)}
        onCloseRoom={() => {
          setSheet(null);
          void actions.closeRoom();
        }}
      />
      <MoreSheet
        visible={sheet === 'more'}
        onClose={() => setSheet(null)}
        items={[
          {
            icon: 'game-controller',
            title: 'Juego',
            tone: 'purple',
            section: 'fun',
            badge: activeGame.gameId ? 'MESA' : undefined,
            badgeOn: true,
            subtitle: activeGame.gameId
              ? 'Hay una mesa abierta debajo de los asientos'
              : canModerate
                ? 'Abre una mesa de Parchís, Dominó, UNO o Ajedrez'
                : 'Solo el anfitrión o un administrador puede abrir una mesa',
            onPress: () => setTimeout(() => setSheet('games'), 250),
          },
          ...(['dice', 'roulette'] as const).map((m) => ({
            icon: (m === 'dice' ? 'dice' : 'aperture') as 'dice' | 'aperture',
            title: m === 'dice' ? 'Dados' : 'Ruleta',
            tone: (m === 'dice' ? 'gold' : 'pink') as 'gold' | 'pink',
            section: 'fun' as const,
            badge: funMode === m ? 'ON' : undefined,
            badgeOn: true,
            subtitle: m === 'dice' ? '2 dados 3D desde los asientos' : 'Número al azar del 000 al 999',
            onPress: () => {
              if (!canModerate) {
                showToast(funMode === m ? (m === 'dice' ? 'Toca un asiento o Tirar' : 'Súbete a un asiento y toca Girar') : 'Solo el anfitrión puede activarlo', 'info');
                return;
              }
              void actions.setFunMode(funMode === m ? 'none' : m).then(toast);
            },
          })),
          {
            icon: 'heart-circle' as const,
            title: 'Contador',
            tone: 'pink' as const,
            section: 'fun' as const,
            badge: room.giftCounter !== false ? 'ON' : 'OFF',
            badgeOn: room.giftCounter !== false,
            subtitle: canModerate ? 'Muestra los regalos de cada asiento (al encenderlo empieza de cero)' : 'Solo el anfitrión o un administrador puede cambiarlo',
            onPress: () => {
              if (!canModerate) {
                showToast('Solo el anfitrión o un administrador puede cambiarlo', 'info');
                return;
              }
              void actions.setGiftCounter(room.giftCounter === false).then(toast);
            },
          },
          { icon: 'logo-youtube', title: 'Video', tone: 'red', section: 'fun', badge: roomVideo ? 'ON' : undefined, badgeOn: true, subtitle: 'Pon un video de YouTube para todos', hidden: !(room.mode === 'multi_audio' && canModerate), onPress: () => setTimeout(() => setSheet('video'), 250) },
          {
            icon: 'sparkles',
            title: 'Belleza',
            tone: 'pink',
            section: 'fun',
            badge: ['OFF', 'BAJO', 'MEDIO', 'ALTO'][beautyLevel] ?? 'MEDIO',
            badgeOn: beautyLevel > 0,
            subtitle: 'Filtro de cámara para piel limpia (toca para cambiar)',
            hidden: room.mode === 'multi_audio',
            onPress: () => {
              const next = (beautyLevel + 1) % 4;
              updateSettings({ beautyLevel: next });
              showToast(next ? `Filtro de belleza: ${['', 'bajo', 'medio', 'alto'][next]}` : 'Filtro de belleza apagado', 'info');
            },
          },
          {
            icon: (privateOn ?? room.isLocked) ? 'lock-closed' : 'lock-open',
            title: 'Privada',
            tone: 'slate',
            section: 'room',
            badge: (privateOn ?? room.isLocked) ? 'ON' : 'OFF',
            badgeOn: !!(privateOn ?? room.isLocked),
            subtitle: 'Sala privada con contraseña de 6 dígitos',
            hidden: !isHost || !!room.isHouse,
            onPress: () => setTimeout(() => setSheet('password'), 250),
          },
          { icon: 'remove-circle', title: 'Minimizar', tone: 'blue', section: 'room', subtitle: 'Seguir en la sala mientras navegas por la app', onPress: () => setTimeout(minimize, 250) },
          { icon: 'albums', title: 'PiP', tone: 'teal', section: 'room', subtitle: 'Ver la sala en una ventana flotante fuera de la app', hidden: !pipSupported(), onPress: () => setTimeout(() => { if (!enterPip()) showToast('Tu teléfono no permite ventana flotante (PiP).', 'error'); }, 300) },
          { icon: 'flash', title: 'PK', tone: 'orange', section: 'fun', badge: pk.phase === 'idle' ? undefined : 'EN VIVO', badgeOn: true, subtitle: 'Enfrenta a otra sala', onPress: () => setTimeout(() => setSheet('pk'), 250) },
          { icon: 'musical-notes', title: 'Música', tone: 'pink', section: 'fun', subtitle: djUser ? `DJ: ${djUser.displayName}` : 'Pon música para todos', onPress: () => setTimeout(() => setSheet('dj'), 250) },
          {
            icon: 'phone-portrait',
            title: 'Pantalla',
            tone: 'blue',
            section: 'fun',
            badge: state.screenShare.status === 'requested' && isHost ? '1' : undefined,
            badgeOn: true,
            subtitle: isHost ? 'Compartir pantalla al instante' : 'Compartir pantalla (requiere permiso del anfitrión)',
            onPress: () => void actions.requestScreenShare().then(toast),
          },
          {
            icon: 'image',
            title: 'Fondo',
            tone: 'teal',
            section: 'room',
            subtitle: room.backgroundUrl ? 'Cambiar o quitar el fondo' : 'Pon una foto de fondo para todos',
            hidden: !canConfigure,
            onPress: () =>
              setTimeout(() => {
                const choose = () =>
                  void pickImage().then((uri) => {
                    if (!uri) return;
                    showToast('Subiendo fondo…', 'info');
                    void actions.setBackground(uri).then(toast);
                  });
                if (!room.backgroundUrl || Platform.OS === 'web') return choose();
                appAlert('Fondo de la sala', '¿Qué quieres hacer?', [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Quitar fondo', style: 'destructive', onPress: () => void actions.setBackground(null).then(toast) },
                  { text: 'Elegir otra foto', onPress: choose },
                ]);
              }, 250),
          },
          {
            icon: 'images',
            title: 'Fotos',
            tone: 'green',
            section: 'room',
            badge: room.allowPhotos ? 'ON' : 'OFF',
            badgeOn: !!room.allowPhotos,
            subtitle: room.allowPhotos ? 'Fotos en el chat activadas. Toca para desactivar' : 'Fotos en el chat desactivadas. Toca para activar',
            hidden: !canConfigure,
            onPress: () =>
              void actions.setAllowPhotos(!room.allowPhotos).then(() => showToast(room.allowPhotos ? 'Fotos en el chat desactivadas' : 'Fotos en el chat activadas', 'success')),
          },
          { icon: 'color-palette', title: 'Asientos', tone: 'gold', section: 'room', subtitle: 'Tema de asientos por 15 días', hidden: !isHost, onPress: () => setTimeout(() => setSheet('seatTheme'), 250) },
          { icon: 'people', title: 'Usuarios', tone: 'blue', section: 'room', subtitle: 'Usuarios en la sala', onPress: () => setTimeout(() => setSheet('members'), 250) },
          { icon: 'person-add', title: 'Invitar', tone: 'purple', section: 'room', subtitle: 'Invitar a un asiento', hidden: !canModerate, onPress: () => { setInviteSeatIndex(undefined); setTimeout(() => setSheet('invitePick'), 250); } },
          { icon: 'settings', title: 'Ajustes', tone: 'slate', section: 'room', subtitle: 'Ajustes de la sala', hidden: !canModerate, onPress: () => setTimeout(() => setSheet('settings'), 250) },
          { icon: 'document-text', title: 'Reporte', tone: 'gold', section: 'help', subtitle: 'Cuéntale al equipo lo que no funciona', hidden: !isReports, onPress: () => setTimeout(() => setSheet('helpReport'), 250) },
          {
            icon: 'shield-checkmark',
            title: 'Equipo',
            tone: 'green',
            section: 'help',
            subtitle: 'Panel del equipo: reportes y denuncias',
            hidden: !(isReports && canModerate),
            onPress: () => {
              setSheet(null);
              router.push('/team?tab=reportes');
            },
          },
          { icon: 'flag', title: 'Denunciar', tone: 'red', section: 'help', subtitle: 'Reportar sala o anfitrión', hidden: isHost || !!room.isHouse, onPress: () => { setReportTarget({ user: room.host }); setTimeout(() => setSheet('report'), 250); } },
        ]}
      />
      <DjSheet
        visible={sheet === 'dj'}
        onClose={() => setSheet(null)}
        dj={state.dj}
        me={me}
        djUser={djUser}
        onBecomeDj={() => void actions.becomeDj().then(toast)}
        onLeaveDj={() => void actions.leaveDj()}
        onPlayTrack={(i) => void actions.playTrack(i)}
        onTogglePlay={() => void actions.togglePlay()}
        onNext={() => void actions.nextTrack()}
        onVolume={(v) => void actions.setDjVolume(v)}
      />
      {realPk && isHost && pk.phase === 'idle' ? (
        <PkInviteSheet visible={sheet === 'pk'} onClose={() => setSheet(null)} roomId={room.id} onSent={() => void pkReal.refresh()} onCustomize={() => setPunishEdit(true)} />
      ) : (
        <PkControlSheet
          visible={sheet === 'pk'}
          onClose={() => setSheet(null)}
          pk={pk}
          isHost={isHost}
          onStart={(d) => void actions.startPk(d).then(toast)}
          onSpin={actions.spinPunishment}
          punishments={room.pkPunishments}
          onCustomize={isHost ? () => setPunishEdit(true) : undefined}
          onEnd={() => {
            if (realPk && pkMatch) void stopPkMatch(pkMatch.id).then(() => pkReal.refresh());
            else void actions.endPk();
          }}
        />
      )}
      <PkInviteDialogs match={pkMatch} side={pkSide} isHost={isHost} opponentTitle={pkReal.opponent?.title ?? 'Otra sala'} onChanged={() => void pkReal.refresh()} />
      <SeatThemeSheet
        visible={sheet === 'seatTheme'}
        onClose={() => setSheet(null)}
        appliedId={room.seatTheme.id}
        onApply={(id) => void actions.applySeatTheme(id).then((r) => toast(r.ok ? { ok: true, error: 'Tema de asientos aplicado' } : r))}
      />
      <GamePickerSheet
        key={`${activeGame.gameId}-${activeGame.openedAt}`}
        visible={sheet === 'games'}
        onClose={() => setSheet(null)}
        game={activeGame}
        canManage={canModerate}
        onOpenTable={(g, n, entry, showHands) => void actions.openGameTable(g, n, entry, showHands).then(toast)}
        onCloseTable={() => void actions.closeGameTable()}
      />
      <MessageActionSheet
        message={menuMessage}
        meId={me.id}
        onClose={() => setMenuMessage(null)}
        onReply={(m) => setReplyTo(m)}
        onTranslate={(m) => void actions.translateMessage(m.id)}
        onViewUser={(m) => m.user && setTimeout(() => openUser(m.user!), 250)}
        onReport={(m) => {
          if (!m.user) return;
          setReportTarget({ user: m.user, messageId: m.id });
          setTimeout(() => setSheet('report'), 250);
        }}
      />
      <HelpReportSheet visible={sheet === 'helpReport'} onClose={() => setSheet(null)} />
      <RoomPasswordSheet
        visible={sheet === 'password'}
        onClose={() => setSheet(null)}
        roomId={room.id}
        isPrivate={!!(privateOn ?? room.isLocked)}
        onChanged={(on) => setPrivateOn(on)}
      />
      <IconMenu
        visible={dialog === 'exit'}
        onClose={() => setDialog(null)}
        actions={[
          { icon: 'contract', label: 'Minimizar la sala', onPress: minimize },
          // El anfitrión no puede irse dejando su sala abierta: la minimiza o la cierra.
          ...(isHost && !room.isHouse ? [] : [{ icon: 'log-out-outline' as const, label: 'Salir de la sala', onPress: () => router.back() }]),
          ...(isHost && !room.isHouse ? [{ icon: 'power' as const, label: 'Cerrar la sala para todos', danger: true, onPress: () => void actions.closeRoom().then(() => router.back()) }] : []),
        ]}
      />
      <CompactConfirm
        visible={dialog === 'leaveSeat'}
        onClose={() => setDialog(null)}
        title="¿Bajarte del asiento?"
        confirmLabel="Bajarme"
        confirmIcon="arrow-down"
        onConfirm={() => void actions.leaveSeat()}
      />
      {room.mode === 'multi_audio' && canModerate ? (
        <VideoPickerSheet visible={sheet === 'video'} onClose={() => setSheet(null)} roomId={room.id} current={roomVideo} roomSeatCount={room.seatCount} meId={me.id} />
      ) : null}
      <ReportModal
        visible={sheet === 'report'}
        user={reportTarget?.user ?? null}
        roomId={room.id}
        messageId={reportTarget?.messageId}
        onClose={() => {
          setSheet(null);
          setReportTarget(null);
        }}
      />
      <PunishmentEditorSheet visible={punishEdit} onClose={() => setPunishEdit(false)} current={room.pkPunishments} onSave={actions.savePkPunishments} />
      <StickerSheet
        visible={stickersOpen}
        userId={me.id}
        onClose={() => setStickersOpen(false)}
        onSend={(url) => void actions.sendChatSticker(url).then((r) => !r.ok && showToast(r.error ?? 'No se pudo enviar', 'error'))}
      />
    </View>
    </GiftCounterContext.Provider>
    </ForceDarkPalette>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  chatTabs: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingBottom: 4 },
  chatTab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  chatTabOn: { backgroundColor: 'rgba(245,197,66,0.2)', borderColor: colors.gold },
  chatTabText: { color: colors.textSecondary, fontSize: 12, fontWeight: '800' },
  chatTabTextOn: { color: colors.goldLight },
  chatDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger, marginLeft: 5 },
  chat: { flex: 1, minHeight: 140, justifyContent: 'flex-end', overflow: 'hidden' },
  diceBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 10, marginBottom: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(20,8,40,0.55)', borderWidth: 1, borderColor: 'rgba(245,197,66,0.6)' },
  diceBarText: { flex: 1, color: '#fff', fontWeight: '700', fontSize: 12 },
  funLogo: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#F5C542' },
  diceBtn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F5C542' },
  diceBtnText: { color: '#2A1A00', fontWeight: '900' },
  chatWithGame: { minHeight: 72 },
  chatVertical: { flex: 0, height: 260, width: '68%' },
  mockNote: { color: colors.warning, fontSize: 10, textAlign: 'center', marginHorizontal: 10 },
  djPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderWidth: 1,
    borderColor: colors.glassGoldBorder,
    maxWidth: '80%',
  },
  djText: { color: colors.goldLight, fontSize: 12, fontWeight: '700' },
  blurWeb: Platform.OS === 'web' ? ({ filter: 'blur(10px)', transform: [{ scale: 1.12 }] } as object) : {},
  reportBtn: { marginHorizontal: 12, marginTop: 6, marginBottom: 2, borderRadius: radius.pill, overflow: 'hidden', shadowColor: colors.gold, shadowOpacity: 0.45, shadowRadius: 12, elevation: 6 },
  reportBtnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11 },
  reportBtnText: { color: '#2A1A00', fontWeight: '900', fontSize: 15 },
});

/** Entrada a la sala: si es privada, primero se pide la contraseña de 6 dígitos. */
export default function RoomScreenGate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <RoomGate roomId={String(id)}>
      <RoomScreen />
    </RoomGate>
  );
}
