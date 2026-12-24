import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CoinAmount, showToast } from '@/components/ui';
import { GAME_COMPACT, gameInfo } from '@/constants/games';
import { GAME_HTML } from '@/games/generated';
import { buildGameQuery, GameWalletBridge, type GameMessage, type MatchFinished } from '@/services/gameService';
import { appStore, useApp } from '@/store/appStore';
import { colors, radius } from '@/theme/dark';
import type { GameId } from '@/types';

import { GameWebView, type GameWebViewHandle } from './GameWebView';
import { Glyph } from '@/components/ui/Glyph';

interface GamePanelProps {
  roomId: string;
  gameId: GameId;
  entries: number[];
  /** Minimizado: el juego sigue cargado (no se pierde la partida) pero no ocupa espacio. */
  minimized: boolean;
  /** El anfitrión cerró o cambió el juego: se devuelve la entrada en curso y se cierra. */
  closedByHost: boolean;
  onMinimize: () => void;
  onExit: () => void;
  onFinished: (gameId: GameId, match: MatchFinished) => void;
}

/**
 * Juego incrustado en la sala, entre los asientos y el chat (como en Bigo Live / Yalla).
 * Usa el modo compacto del juego para que el tablero ocupe todo el ancho.
 */
export const GamePanel = ({ roomId, gameId, entries, minimized, closedByHost, onMinimize, onExit, onFinished }: GamePanelProps) => {
  const { width, height } = useWindowDimensions();
  const coins = useApp((s) => s.wallet.coins);
  const viewRef = useRef<GameWebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const handlingHostClose = useRef(false);

  const info = gameInfo(gameId);
  const compact = GAME_COMPACT[gameId];
  const entriesKey = entries.join(',');

  // Puente de monedero y configuración fijados al montar (una partida = un panel).
  const bridge = useMemo(
    () => new GameWalletBridge(gameId, roomId, entries.filter((e) => e > 0), (m) => finishedRef.current(gameId, m)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameId, roomId, entriesKey],
  );
  const query = useMemo(
    () => buildGameQuery(entries, gameId, appStore.getState().wallet.coins),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameId, entriesKey],
  );

  // Alto: tablero cuadrado a todo el ancho + controles del juego, sin pasar del 58% de la pantalla.
  const boardWidth = width - 16;
  const frameHeight = Math.round(Math.min(boardWidth + compact.extra, height * 0.58));

  useEffect(() => {
    viewRef.current?.setBalance(coins);
  }, [coins]);

  useEffect(() => {
    if (!closedByHost || handlingHostClose.current) return;
    handlingHostClose.current = true;
    void bridge.refundOpenEntry().then((refund) => {
      showToast(refund > 0 ? `El anfitrión cerró o cambió el juego. Te devolvimos ${refund} monedas` : 'El anfitrión cerró o cambió el juego', 'info');
      exitRef.current();
    });
  }, [closedByHost, bridge]);

  const handleMessage = async (msg: GameMessage) => {
    if (!ready) setReady(true);
    const reply = await bridge.handle(msg);
    if (reply) viewRef.current?.reply(reply);
  };

  const html = GAME_HTML[gameId];

  return (
    <View style={[styles.wrap, minimized && styles.hidden]} pointerEvents={minimized ? 'none' : 'auto'}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          <Glyph e={info.emoji} size={16} /> {info.name}
        </Text>
        <CoinAmount amount={coins.toLocaleString()} size={12} />
        <Pressable onPress={onMinimize} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Minimizar juego">
          <Ionicons name="chevron-down" size={16} color={colors.text} />
        </Pressable>
        <Pressable onPress={onExit} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Salir del juego">
          <Ionicons name="close" size={16} color={colors.text} />
        </Pressable>
      </View>
      <View style={[styles.frame, { height: frameHeight }]}>
        {html ? (
          <GameWebView ref={viewRef} html={html} query={query} extraCss={compact.css} onMessage={(m) => void handleMessage(m)} />
        ) : (
          <Text style={styles.missing}>No se encontró el juego. Ejecuta npm run build:games.</Text>
        )}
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
  missing: { color: colors.danger, textAlign: 'center', marginTop: 40 },
});
