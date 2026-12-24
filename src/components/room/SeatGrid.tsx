import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Avatar, PressableScale } from '@/components/ui';
import { SEAT_STICKERS } from '@/constants/catalog';
import { AnimatedSticker } from './AnimatedSticker';
import { SeatAnchor } from './dice/SeatAnchor';
import { activeSeatTheme, type SeatTheme } from '@/constants/seatImages';
import { computeLayout, fitLayout, layoutFits, type SeatLayout, type SeatShape } from '@/constants/seatLayouts';
import type { SeatInteraction } from '@/hooks/roomReducer';
import { useApp } from '@/store/appStore';
import { GiftCountPill } from '@/components/room/GiftCounter';
import { colors } from '@/theme/dark';
import { HIDDEN_AVATAR } from '@/utils';
import type { Seat, SeatThemeState } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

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
  /** Diseño de asientos (solo multi-audio). */
  layout?: SeatLayout;
  /** Forma de los asientos vacíos. */
  shape?: SeatShape;
  /** Alto máximo para los diseños especiales (así nunca tapan el chat). */
  maxHeight?: number;
}

type Point = { x: number; y: number };

/** Cuadrícula multi-audio (5/10/15/20 asientos) con anillos de voz, pegatinas, reacciones e interacciones. */
export const SeatGrid = ({ seats: allSeats, volumes, hostId, moderatorIds, interactions, onSeatPress, onSeatLongPress, compact, dense, seatTheme, layout = 'grid', shape = 'circle', maxHeight }: SeatGridProps) => {
  const theme = activeSeatTheme(seatTheme);
  // En modo compacto (juego abierto) se muestra una sola fila de 5 asientos, anfitrión incluido.
  const seats = compact ? allSeats.slice(0, 5) : allSeats;
  const { width, height: winH } = useWindowDimensions();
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

  const [boxW, setBoxW] = useState(width - 24);
  const useLayout = layout !== 'grid' && !compact && !dense && layoutFits(layout, allSeats.length);
  const lay = useLayout ? fitLayout(computeLayout(layout, allSeats.length, boxW), boxW, maxHeight ?? winH * 0.44) : null;

  const item = (seat: Seat, sz: number) => (
    <SeatItem
      seat={seat}
      volume={seat.user ? volumes[seat.user.id] ?? 0 : 0}
      size={sz}
      isHost={seat.user?.id === hostId}
      isModerator={!!seat.user && moderatorIds.includes(seat.user.id)}
      theme={theme}
      shape={shape}
      onPress={() => onSeatPress(seat)}
      onLongPress={onSeatLongPress ? () => onSeatLongPress(seat) : undefined}
    />
  );

  return (
    <View style={styles.container}>
      {lay ? (
        // Diseños especiales: cada asiento se coloca en su punto (círculo, pirámide, escenario o arco).
        <View
          style={{ height: lay.height }}
          onLayout={(e) => {
            gridY.current = e.nativeEvent.layout.y;
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - boxW) > 2) setBoxW(w);
          }}
        >
          {seats.map((seat, i) => {
            const p = lay.points[i];
            if (!p) return null;
            const sz = i === 0 ? lay.hostSize : lay.size;
            const boxWidth = i === 0 ? sz + 30 : Math.min(sz + 30, lay.slot ?? sz + 30);
            return (
              <SeatAnchor
                key={seat.index}
                index={seat.index}
                style={{ position: 'absolute', left: p.x - boxWidth / 2, top: p.y - sz / 2 - 7, width: boxWidth, alignItems: 'center', zIndex: seat.stickerId ? 20 : i === 0 ? 2 : 1, elevation: seat.stickerId ? 20 : 0 }}
                onLayout={register(seat.index)}
              >
                {i === 0 ? <View pointerEvents="none" style={[styles.hostGlow, { width: sz + 26, height: sz + 26, borderRadius: (sz + 26) / 2, top: -6 }]} /> : null}
                {item(seat, sz)}
              </SeatAnchor>
            );
          })}
        </View>
      ) : (
      <View
        style={styles.grid}
        onLayout={(e) => {
          gridY.current = e.nativeEvent.layout.y;
          force((n) => n + 1);
        }}
      >
        {seats.map((seat) => (
          <SeatAnchor key={seat.index} index={seat.index} style={{ width: seatWidth, alignItems: 'center', zIndex: seat.stickerId ? 20 : 0, elevation: seat.stickerId ? 20 : 0 }} onLayout={register(seat.index)}>
            {item(seat, avatarSize)}
          </SeatAnchor>
        ))}
      </View>
      )}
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
  shape?: SeatShape;
  onPress: () => void;
  onLongPress?: () => void;
}

const SeatItem = ({ seat, volume, size, isHost, isModerator, theme, shape = 'circle', onPress, onLongPress }: SeatItemProps) => {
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
            showCrown={false}
            dimmed={hidden}
          />
        ) : shape === 'heart' ? (
          <HeartSeat size={size} locked={seat.isLocked} index={seat.index} />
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
        {user ? (
          <View pointerEvents="none" style={styles.giftPill}>
            <GiftCountPill userId={user.id} />
          </View>
        ) : null}
        {sticker ? <AnimatedSticker sticker={sticker} size={size} key={`${seat.stickerExpiresAt}`} /> : null}
        {seat.reaction ? <ReactionFloat emoji={seat.reaction} key={`${seat.reactionExpiresAt}`} /> : null}
      </View>
      {!user && shape === 'heart' ? null : (
        <Text style={[styles.name, isHost && { color: colors.gold }]} numberOfLines={1}>
          {user ? (hidden ? 'Usuario oculto' : <>{isModerator ? <><Glyph e="🛡" size={11} /> </> : null}{user.displayName}</>) : `${seat.index + 1}`}
        </Text>
      )}
    </PressableScale>
  );
};

/** Asiento vacío en forma de corazón de cristal, con el número y un "+". */
const HeartSeat = ({ size, locked, index }: { size: number; locked: boolean; index: number }) => {
  const s = size + 14;
  return (
    <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="heart" size={s} color={locked ? 'rgba(120,110,140,0.45)' : 'rgba(236,72,153,0.30)'} style={StyleSheet.absoluteFill} />
      <Ionicons name="heart-outline" size={s} color={locked ? 'rgba(200,190,220,0.7)' : '#F9A8D4'} style={StyleSheet.absoluteFill} />
      {locked ? (
        <Ionicons name="lock-closed" size={size * 0.34} color="#fff" style={{ marginTop: -s * 0.06 }} />
      ) : (
        <Text style={[styles.heartNum, { fontSize: size * 0.3, marginTop: -s * 0.08 }]}>{index + 1}{'\n'}<Text style={{ fontSize: size * 0.26 }}>+</Text></Text>
      )}
    </View>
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
      <Glyph e={emoji} size={20} />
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
      <Glyph e={emoji} size={28} />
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
  hostGlow: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(245,197,66,0.18)', borderWidth: 1.5, borderColor: 'rgba(245,197,66,0.65)', shadowColor: '#F5C542', shadowOpacity: 0.8, shadowRadius: 12, elevation: 0 },
  heartNum: { color: '#fff', fontWeight: '900', textAlign: 'center', lineHeight: undefined, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  more: { color: colors.textMuted, fontSize: 10, textAlign: 'center', marginTop: 2 },
  giftPill: { position: 'absolute', left: -14, right: -14, bottom: -7, alignItems: 'center', zIndex: 5 },
  name: { color: colors.textSecondary, fontSize: 11, fontWeight: '600', marginTop: 2, maxWidth: 70 },
  sticker: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
  reaction: { position: 'absolute', top: -6, right: -4, fontSize: 20 },
  flying: { position: 'absolute', fontSize: 28 },
});
