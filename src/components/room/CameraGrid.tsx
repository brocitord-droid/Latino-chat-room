import { cameraLayout, cameraRects, type CameraDesign } from '@/constants/cameraLayouts';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { activeSeatTheme } from '@/constants/seatImages';
import { useApp } from '@/store/appStore';
import { GiftCountPill } from '@/components/room/GiftCounter';
import { colors, radius } from '@/theme/dark';
import { SEAT_STICKERS } from '@/constants/catalog';
import { SeatAnchor } from './dice/SeatAnchor';
import { AnimatedSticker } from './AnimatedSticker';
import { cameraFrameImage } from '@/constants/cameraFrames';
import { HIDDEN_AVATAR } from '@/utils';
import type { Seat, SeatThemeState } from '@/types';

import { AvatarTile, RtcVideoView } from './RtcVideoView';

interface CameraGridProps {
  roomId: string;
  seats: Seat[];
  meId: string;
  volumes: Record<string, number>;
  hostId: string;
  onSeatPress: (seat: Seat) => void;
  onSeatLongPress?: (seat: Seat) => void;
  /** Girar la cámara (botón en tu propio recuadro). */
  onFlipCamera?: () => void;
  /** Modo compacto (hay un juego abierto): una sola fila de 4 cámaras. */
  compact?: boolean;
  /** Tema de asientos de la sala (comprado por el anfitrión). */
  seatTheme?: SeatThemeState;
  /** Diseño: cuadrícula, protagonista o mosaico. */
  design?: CameraDesign;
  /** Alto máximo (para no tapar el chat). */
  maxHeight?: number;
}

/** Cuadrícula multi-cámara: 1×4, 2×4, 3×4 o 3×5 (filas × columnas). */
export const CameraGrid = ({ roomId, seats: allSeats, meId, volumes, hostId, onSeatPress, onSeatLongPress, onFlipCamera, compact, seatTheme, design = 'grid', maxHeight }: CameraGridProps) => {
  const theme = activeSeatTheme(seatTheme);
  const seats = compact ? allSeats.slice(0, 4) : allSeats;
  const { width, height: winH } = useWindowDimensions();
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);
  const layout = cameraLayout(allSeats.length);
  const columns = compact ? 4 : layout.cols;
  const gap = layout.cols >= 5 ? 4 : 6;
  const tileWidth = Math.floor((width - 16 - gap * (columns - 1)) / columns) - 1;
  // Más filas → mosaicos un poco más bajos para que quepa el chat.
  const tileHeight = compact ? tileWidth * 1.15 : tileWidth * (layout.rows === 1 ? 1.45 : layout.rows === 2 ? 1.25 : 1.12);

  const special = design !== 'grid' && !compact ? cameraRects(design, allSeats.length, width, maxHeight ?? winH * 0.46) : null;

  return (
    <View style={special ? { height: special.height + 6, paddingTop: 6 } : [styles.grid, { gap }]}>
      {seats.map((seat, i) => {
        const rect = special?.rects[i];
        if (special && !rect) return null;
        const w = rect ? rect.w : tileWidth;
        const h = rect ? rect.h : tileHeight;
        const user = seat.user;
        const hidden = !!user && (hiddenIds.includes(user.id) || blockedIds.includes(user.id));
        const speaking = !!user && seat.micOn && !seat.isMuted && (volumes[user.id] ?? 0) > 0.12;
        return (
          <SeatAnchor key={seat.index} index={seat.index} style={rect ? { position: 'absolute', left: rect.x, top: rect.y + 6 } : undefined}>
          <Pressable
            onPress={() => onSeatPress(seat)}
            onLongPress={onSeatLongPress ? () => onSeatLongPress(seat) : undefined}
            delayLongPress={450}
            style={[styles.tile, { width: w, height: h }, speaking && styles.speaking, rect && i === 0 && styles.hostTile]}
            accessibilityRole="button"
            accessibilityLabel={user ? `Cámara de ${user.displayName}` : `Espacio ${seat.index + 1} libre`}
          >
            {user && !hidden ? (
              <RtcVideoView roomId={roomId} user={user} isLocal={user.id === meId} cameraOn={seat.cameraOn} />
            ) : user && hidden ? (
              <AvatarTile user={{ ...user, avatarUrl: HIDDEN_AVATAR }} />
            ) : (
              <View style={styles.emptyTile}>
                <Image source={seat.isLocked ? theme.locked : theme.open} style={{ width: Math.min(64, w * 0.5, h * 0.5), height: Math.min(64, w * 0.5, h * 0.5) }} resizeMode="contain" />
                <Text style={styles.emptyText}>{seat.isLocked ? 'Bloqueado' : 'Unirse'}</Text>
              </View>
            )}
            {user && !hidden && cameraFrameImage(user.cameraFrameId) ? (
              <Image source={cameraFrameImage(user.cameraFrameId)!} style={styles.camFrame} resizeMode="stretch" pointerEvents="none" />
            ) : null}
            {user && user.id === meId && seat.cameraOn && onFlipCamera ? (
              <Pressable onPress={onFlipCamera} hitSlop={8} style={styles.flip} accessibilityRole="button" accessibilityLabel="Girar la cámara">
                <Ionicons name="camera-reverse" size={17} color="#fff" />
              </Pressable>
            ) : null}
            {user && seat.stickerId ? (() => {
              const st = SEAT_STICKERS.find((x) => x.id === seat.stickerId);
              return st ? <AnimatedSticker key={`${seat.stickerExpiresAt}`} sticker={st} size={w} frame={{ w, h }} /> : null;
            })() : null}
            {user ? <GiftCountPill userId={user.id} style={[styles.giftPill, user.id === meId && seat.cameraOn && onFlipCamera ? { right: 40, top: 13 } : null]} /> : null}
            {user ? (
              <View style={styles.label}>
                {seat.isMuted || !seat.micOn ? <Ionicons name="mic-off" size={11} color={colors.danger} /> : <Ionicons name="mic" size={11} color={colors.gold} />}
                <Text style={styles.labelText} numberOfLines={1}>
                  {hidden ? 'Usuario oculto' : user.displayName}
                </Text>
              </View>
            ) : null}
          </Pressable>
          </SeatAnchor>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingTop: 6 },
  tile: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder },
  hostTile: { borderColor: colors.gold, borderWidth: 1.5 },
  speaking: { borderColor: colors.gold, borderWidth: 2 },
  camFrame: { position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, width: undefined, height: undefined, zIndex: 20 },
  flip: { position: 'absolute', top: 5, right: 5, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', zIndex: 40 },
  emptyTile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.05)' },
  emptyText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  giftPill: { position: 'absolute', top: 5, right: 5, zIndex: 31 },
  label: {
    zIndex: 30,
    position: 'absolute',
    left: 4,
    bottom: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  labelText: { color: '#fff', fontSize: 11, fontWeight: '700', flex: 1 },
});
