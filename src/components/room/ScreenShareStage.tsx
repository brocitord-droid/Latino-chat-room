import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, Platform } from 'react-native';

import { Avatar } from '@/components/ui';
import { rtcService } from '@/services/rtcService';
import { useApp } from '@/store/appStore';
import { colors } from '@/theme/dark';
import type { Seat, ScreenShareState } from '@/types';
import { HIDDEN_AVATAR } from '@/utils';

/** Video de la pantalla compartida (Agora). Si soy yo, muestro mi captura; si no, el video de quien comparte. */
const ScreenVideo = ({ sharerId, mine }: { sharerId: string; mine: boolean }) => {
  let RtcSurfaceView: any = null;
  if (rtcService.provider === 'agora') {
    try {
      // Android: TextureView (se dibuja dentro de la app, así los dados y la ruleta quedan por encima).
      // iOS no tiene TextureView: usa SurfaceView.
      const agora = require('react-native-agora');
      RtcSurfaceView = Platform.OS === 'android' && agora.RtcTextureView ? agora.RtcTextureView : agora.RtcSurfaceView;
    } catch {
      RtcSurfaceView = null;
    }
  }
  if (!RtcSurfaceView) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
        <LinearGradient colors={['#1e1b4b', '#312e81', '#0f172a']} style={StyleSheet.absoluteFill} />
        <Ionicons name="phone-portrait-outline" size={40} color={colors.goldLight} />
        <Text style={styles.phText}>{mine ? 'Compartiendo tu pantalla' : 'Pantalla compartida'}</Text>
      </View>
    );
  }
  return (
    <RtcSurfaceView
      style={StyleSheet.absoluteFill}
      // sourceType 2 = captura de pantalla local; renderMode 2 = ajustar sin recortar.
      canvas={mine ? { uid: 0, sourceType: 2, renderMode: 2 } : { uid: rtcService.numericUidFor(sharerId), renderMode: 2 }}
      zOrderMediaOverlay={Platform.OS !== 'android'}
    />
  );
};

/**
 * Pantalla compartida: la pantalla grande a la izquierda y los asientos en dos columnas a la derecha.
 */
export const ScreenShareStage = ({
  state,
  meId,
  isHost,
  seats,
  volumes,
  hostId,
  onSeatPress,
  onSeatLongPress,
  onStop,
}: {
  state: ScreenShareState;
  meId: string;
  isHost: boolean;
  seats: Seat[];
  volumes: Record<string, number>;
  hostId: string;
  onSeatPress: (seat: Seat) => void;
  onSeatLongPress?: (seat: Seat) => void;
  onStop: () => void;
}) => {
  const { width } = useWindowDimensions();
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);
  const w = Math.min(width, 720);
  const leftW = Math.round(w * 0.64);
  const rightW = w - leftW;
  const tile = Math.floor(rightW / 2);
  const stageH = Math.round(leftW * 1.5);
  const mine = state.userId === meId;
  const sharer = state.userId ?? '';

  return (
    <View style={[styles.stage, { width: w, height: stageH }]}>
      <View style={[styles.screen, { width: leftW, height: stageH }]}>
        <ScreenVideo sharerId={sharer} mine={mine} />
        <View style={styles.badge} pointerEvents="none">
          <View style={styles.dot} />
          <Text style={styles.badgeText} numberOfLines={1}>
            {mine ? 'Tu pantalla' : state.userName ?? 'Pantalla'}
          </Text>
        </View>
        {mine || isHost ? (
          <Pressable onPress={onStop} style={styles.stop} accessibilityRole="button" accessibilityLabel="Dejar de compartir pantalla">
            <Ionicons name="stop" size={16} color="#fff" />
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={{ width: rightW }} contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
        {seats.map((seat) => {
          const u = seat.user;
          const hidden = !!u && (hiddenIds.includes(u.id) || blockedIds.includes(u.id));
          const speaking = !!u && seat.micOn && !seat.isMuted && (volumes[u.id] ?? 0) > 0.12;
          return (
            <Pressable
              key={seat.index}
              onPress={() => onSeatPress(seat)}
              onLongPress={onSeatLongPress ? () => onSeatLongPress(seat) : undefined}
              delayLongPress={450}
              style={[styles.tile, { width: tile, height: tile }, speaking && styles.speaking, u?.id === hostId && styles.hostTile]}
              accessibilityRole="button"
              accessibilityLabel={u ? `Asiento de ${hidden ? 'usuario oculto' : u.displayName}` : `Asiento ${seat.index + 1} libre`}
            >
              <Text style={styles.num}>{u?.id === hostId ? 'Host' : seat.index}</Text>
              {u ? (
                <>
                  <Avatar uri={hidden ? HIDDEN_AVATAR : u.avatarUrl} size={tile - 50} frameId={hidden ? 'none' : u.frameId} />
                  <Text style={styles.name} numberOfLines={1}>
                    {hidden ? 'Oculto' : u.displayName}
                  </Text>
                  {seat.isMuted || !seat.micOn ? <Ionicons name="mic-off" size={12} color={colors.danger} style={styles.micOff} /> : null}
                </>
              ) : (
                <View style={styles.plus}>
                  <Ionicons name={seat.isLocked ? 'lock-closed' : 'add'} size={20} color={colors.goldLight} />
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignSelf: 'center', marginTop: 6 },
  screen: { backgroundColor: '#000', overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  phText: { color: colors.text, fontWeight: '800' },
  badge: { position: 'absolute', top: 6, left: 6, maxWidth: '80%', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  stop: { position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(239,68,68,0.85)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.04)' },
  hostTile: { borderColor: '#7DD3FC', borderWidth: 1 },
  speaking: { borderColor: colors.gold, borderWidth: 1.5 },
  num: { position: 'absolute', top: 3, left: 5, color: '#fff', fontSize: 11, fontWeight: '900' },
  name: { color: '#fff', fontSize: 10.5, fontWeight: '700', maxWidth: '92%', marginTop: 2 },
  micOff: { position: 'absolute', top: 4, right: 4 },
  plus: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,197,66,0.12)', borderWidth: 1, borderColor: colors.glassGoldBorder },
});
