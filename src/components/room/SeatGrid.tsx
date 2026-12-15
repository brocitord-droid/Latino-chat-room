import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Avatar, PressableScale } from '@/components/ui';
import { SEAT_STICKERS } from '@/constants/catalog';
import { AnimatedSticker } from './AnimatedSticker';
import { SeatAnchor } from './dice/SeatAnchor';
import { activeSeatTheme, type SeatTheme } from '@/constants/seatImages';
import type { SeatInteraction } from '@/hooks/roomReducer';
import { useApp } from '@/store/appStore';
import { colors } from '@/theme';
import { HIDDEN_AVATAR } from '@/utils';
import type { Seat, SeatThemeState } from '@/types';

interface SeatGridProps {
  seats: Seat[];
  volumes: Record<string, number>;
  hostId: string;
  moderatorIds: string[];
  interactions: SeatInteraction[];
  onSeatPress: (seat: Seat) => void;
  /** Mantener presionado (moderadores: bloquear o invitar en asientos vacíos). */
  onSeatLongPress?: (seat: Seat) => void;
  /** Modo compacto (hay un juego abierto): anfitrión + una fila de 5 asientos. */
  compact?: boolean;
  /** Hay un video arriba: todos los asientos, más pequeños. */
  dense?: boolean;
  /** Tema de asientos de la sala (comprado por el anfitrión). */
  seatTheme?: SeatThemeState;
}

type Point = { x: number; y: number };

/** Cuadrícula multi-audio (5/10/15/20 asientos) con anillos de voz, pegatinas, reacciones e interacciones. */
export const SeatGrid = ({ seats: allSeats, volumes, hostId, moderatorIds, interactions, onSeatPress, onSeatLongPress, compact, dense, seatTheme }: SeatGridProps) => {
  const theme = activeSeatTheme(seatTheme);
  // En modo compacto (juego abierto) se muestra una sola fila de 5 asientos, anfitrión incluido.
  const seats = compact ? allSeats.slice(0, 5) : allSeats;
  const { width } = useWindowDimensions();
  const positions = useRef<Record<number, Point>>({});
  const gridY = useRef(0);
  const [, force] = useState(0);
  // 5 asientos por fila siempre. Se usa un porcentaje (no píxeles calculados) porque en
  // Android el redondeo hacía que el 5.º asiento saltara de fila y quedaran 4 + un hueco.
  const seatWidth = '20%' as const;
  const cell = (width - 24) / 5;
  // El anfitrión ocupa un asiento más de la cuadrícula, con el mismo tamaño que los demás.
  const avatarSize = Math.min(compact ? 42 : dense ? 38 : seats.length > 15 ? 40 : seats.length > 10 ? 44 : 50, Math.floor(cell - 22));

  const register = (index: number) => (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    positions.current[index] = { x: x + w / 2, y: y + h / 2 };
    force((n) => n + 1);
  };

  return (
    <View style={styles.container}>
      <View
        style={styles.grid}
        onLayout={(e) => {
          gridY.current = e.nativeEvent.layout.y;
          force((n) => n + 1);
        }}
      >
        {seats.map((seat) => (
          <SeatAnchor key={seat.index} index={seat.index} style={{ width: seatWidth, alignItems: 'center', zIndex: seat.stickerId ? 20 : 0, elevation: seat.stickerId ? 20 : 0 }} onLayout={register(seat.index)}>
            <SeatItem
              seat={seat}
              volume={seat.user ? volumes[seat.user.id] ?? 0 : 0}
              size={avatarSize}
              isHost={seat.user?.id === hostId}
              isModerator={!!seat.user && moderatorIds.includes(seat.user.id)}
              theme={theme}
              onPress={() => onSeatPress(seat)}
              onLongPress={onSeatLongPress ? () => onSeatLongPress(seat) : undefined}
            />
          </SeatAnchor>
        ))}
      </View>
      {compact && allSeats.length > 5 ? (
        <Text style={styles.more}>
          +{allSeats.slice(5).filter((s) => s.user).length} en otros asientos · cierra el juego para verlos
        </Text>
      ) : null}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {interactions.map((interaction) => {
          const resolve = (index: number): Point | undefined => {
            const p = positions.current[index];
            if (!p) return undefined;
            return { x: p.x + 12, y: p.y + gridY.current };
          };
          const from = resolve(interaction.fromIndex);
          const to = resolve(interaction.toIndex);
          if (!from || !to) return null;
          return <FlyingEmoji key={interaction.id} from={from} to={to} emoji={interaction.emoji} />;
        })}
      </View>
    </View>
  );
};

interface SeatItemProps {
  seat: Seat;
  volume: number;
  size: number;
  isHost: boolean;
  isModerator: boolean;
  theme: SeatTheme;
  onPress: () => void;
  onLongPress?: () => void;
}

const SeatItem = ({ seat, volume, size, isHost, isModerator, theme, onPress, onLongPress }: SeatItemProps) => {
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);
  const user = seat.user;
  const hidden = !!user && (hiddenIds.includes(user.id) || blockedIds.includes(user.id));
  const sticker = seat.stickerId ? SEAT_STICKERS.find((s) => s.id === seat.stickerId) : null;

  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={450}
      scaleTo={0.9}
      haptic="select"
      style={styles.seat}
      accessibilityRole="button"
      accessibilityLabel={
        user ? `Asiento de ${hidden ? 'usuario oculto' : user.displayName}${seat.isMuted ? ', silenciado' : ''}` : `Asiento ${seat.index + 1} ${seat.isLocked ? 'cerrado' : 'libre'}`
      }
    >
      <View style={sticker ? styles.stickerOn : undefined}>
        {user ? (
          <Avatar
            uri={hidden ? HIDDEN_AVATAR : user.avatarUrl}
            size={size}
            frameId={hidden ? 'none' : user.frameId}
            speakingVolume={seat.micOn && !seat.isMuted ? volume : 0}
            showCrown={isHost}
            dimmed={hidden}
          />
        ) : (
          <Image
            source={seat.isLocked ? theme.locked : theme.open}
            style={{ width: size + 14, height: size + 14, opacity: seat.isLocked ? 0.92 : 1 }}
            resizeMode="contain"
          />
        )}
        {user && (seat.isMuted || !seat.micOn) ? (
          <View style={[styles.micBadge, seat.isMuted && { backgroundColor: colors.danger }]}>
            <Ionicons name="mic-off" size={10} color="#fff" />
          </View>
        ) : null}
        {sticker ? <AnimatedSticker sticker={sticker} size={size} key={`${seat.stickerExpiresAt}`} /> : null}
        {seat.reaction ? <ReactionFloat emoji={seat.reaction} key={`${seat.reactionExpiresAt}`} /> : null}
      </View>
      <Text style={[styles.name, isHost && { color: colors.gold }]} numberOfLines={1}>
        {user ? (hidden ? 'Usuario oculto' : `${isModerator ? '🛡️' : ''}${user.displayName}`) : `${seat.index + 1}`}
      </Text>
    </PressableScale>
  );
};

const ReactionFloat = ({ emoji }: { emoji: string }) => {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 2200, useNativeDriver: true }).start();
  }, [progress]);
  return (
    <Animated.Text
      style={[
        styles.reaction,
        {
          opacity: progress.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) }],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
  );
};

const FlyingEmoji = ({ from, to, emoji }: { from: Point; to: Point; emoji: string }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1100, useNativeDriver: true }).start();
  }, [t]);
  return (
    <Animated.Text
      style={[
        styles.flying,
        {
          left: from.x - 14,
          top: from.y - 14,
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.x - from.x] }) },
            { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, (to.y - from.y) / 2 - 40, to.y - from.y] }) },
            { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.8, 1.5, 1.1] }) },
          ],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
  );
};

const styles = StyleSheet.create({
  container: { paddingHorizontal: 12, paddingTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  seat: { alignItems: 'center', width: '100%' },
  stickerOn: { zIndex: 30, elevation: 30 },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(245,197,66,0.45)',
  },
  micBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: { color: colors.textMuted, fontSize: 10, textAlign: 'center', marginTop: 2 },
  name: { color: colors.textSecondary, fontSize: 11, fontWeight: '600', marginTop: 2, maxWidth: 70 },
  sticker: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
  reaction: { position: 'absolute', top: -6, right: -4, fontSize: 20 },
  flying: { position: 'absolute', fontSize: 28 },
});
