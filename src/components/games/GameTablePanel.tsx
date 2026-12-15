import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { GAME_COMPACT, gameInfo, potPrize } from '@/constants/games';
import { GAME_HTML } from '@/games/generated';
import { gameMpBus, gameMpLog } from '@/hooks/useRoom';
import type { GameMessage } from '@/services/gameService';
import { isMockBackend } from '@/services/supabase';
import { colors, radius } from '@/theme';
import type { GameId, GameTable, PublicUser } from '@/types';

import { GameWebView, type GameWebViewHandle } from './GameWebView';

interface Props {
  gameId: GameId;
  table: GameTable;
  me: PublicUser;
  /** Usuarios conectados ahora mismo (para elegir quién "conduce" la partida). */
  presentIds: string[];
  minimized: boolean;
  onMinimize: () => void;
  onExit: () => void;
  onResult: (winnerId: string | null) => void;
  sendMp: (evt: { sessionId: string; kind: 'commit' | 'intent'; seq?: number; action: unknown }) => void;
}

/**
 * Partida multijugador incrustada en la sala. Todos los teléfonos (jugadores y espectadores)
 * ejecutan el mismo juego; las jugadas viajan por el canal en tiempo real de la sala.
 */
export const GameTablePanel = ({ gameId, table, me, presentIds, minimized, onMinimize, onExit, onResult, sendMp }: Props) => {
  const { width, height } = useWindowDimensions();
  const viewRef = useRef<GameWebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const resultSent = useRef(false);
  const info = gameInfo(gameId);
  const compact = GAME_COMPACT[gameId];
  const myIndex = table.players.findIndex((p) => p.id === me.id);

  // El "conductor" es el primer jugador conectado: numera las jugadas y juega por quien se desconecta.
  const driverId = useMemo(() => {
    if (isMockBackend) return me.id;
    return table.players.find((p) => presentIds.includes(p.id))?.id ?? table.players[0]?.id;
  }, [table.players, presentIds, me.id]);
  const isDriver = driverId === me.id;

  const query = useMemo(() => {
    const cfg = {
      seats: table.players.map((p) => ({
        name: p.displayName,
        id: p.id,
        // En la demo los demás jugadores son bots del canal simulado.
        kind: p.id === me.id ? 'me' : isMockBackend ? 'bot' : 'remote',
      })),
      driver: isDriver,
      seed: table.seed,
      me: myIndex,
    };
    return `wallet=app&entradas=0&mp=${encodeURIComponent(JSON.stringify(cfg))}`;
    // La configuración se fija al abrir la partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.sessionId, table.seed]);

  // Avisar al juego si este teléfono pasa a ser el conductor (el anterior se fue).
  const lastDriver = useRef(isDriver);
  useEffect(() => {
    if (lastDriver.current === isDriver) return;
    lastDriver.current = isDriver;
    viewRef.current?.mp({ kind: 'driver', value: isDriver });
  }, [isDriver]);

  // Jugadas que llegan por el canal → al juego.
  useEffect(
    () =>
      gameMpBus.on('mp', (e) => {
        if (e.sessionId !== table.sessionId) return;
        if (e.kind === 'commit') viewRef.current?.mp({ kind: 'commit', seq: e.seq, action: e.action });
        else if (e.kind === 'intent' && e.from !== me.id) viewRef.current?.mp({ kind: 'intent', action: e.action, from: e.from });
      }),
    [table.sessionId, me.id],
  );

  const handleMessage = (msg: GameMessage) => {
    if (!ready) {
      setReady(true);
      // Ponerse al día con las jugadas que ya ocurrieron (si abriste la partida a mitad).
      (gameMpLog.get(table.sessionId) ?? []).forEach((m) => viewRef.current?.mp({ kind: 'commit', seq: m.seq, action: m.action }));
    }
    if (msg.type === 'mp:commit') sendMp({ sessionId: table.sessionId, kind: 'commit', seq: msg.seq, action: msg.action });
    else if (msg.type === 'mp:intent') sendMp({ sessionId: table.sessionId, kind: 'intent', action: msg.action });
    else if (msg.type === 'mp:result' && !resultSent.current) {
      resultSent.current = true;
      onResult(msg.winnerId ?? (typeof msg.winnerSeat === 'number' ? table.players[msg.winnerSeat]?.id ?? null : null));
    } else if (msg.type === 'wallet:get') {
      viewRef.current?.reply({ balance: 0 });
    }
  };

  const boardWidth = width - 16;
  const frameHeight = Math.round(Math.min(boardWidth + compact.extra, height * 0.58));
  const html = GAME_HTML[gameId];

  return (
    <View style={[styles.wrap, minimized && styles.hidden]} pointerEvents={minimized ? 'none' : 'auto'}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          {info.emoji} {info.name} · {myIndex >= 0 ? 'juegas' : 'viendo'}
          {table.entry ? ` · bote ${potPrize(table.entry, table.players.length).toLocaleString()} 🪙` : ''}
        </Text>
        <Pressable onPress={onMinimize} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Minimizar juego">
          <Ionicons name="chevron-down" size={16} color={colors.text} />
        </Pressable>
        <Pressable onPress={onExit} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Cerrar la vista del juego">
          <Ionicons name="close" size={16} color={colors.text} />
        </Pressable>
      </View>
      <View style={[styles.frame, { height: frameHeight }]}>
        {html ? <GameWebView ref={viewRef} html={html} query={query} extraCss={compact.css} onMessage={handleMessage} /> : null}
        {!ready ? (
          <View pointerEvents="none" style={styles.loading}>
            <ActivityIndicator color={colors.gold} />
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 8, marginTop: 4 },
  hidden: { height: 0, opacity: 0, overflow: 'hidden', marginTop: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingBottom: 2 },
  title: { flex: 1, color: colors.gold, fontWeight: '900', fontSize: 13 },
  iconBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: 'transparent' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
