import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { computeLayout, layoutFits, type SeatLayout, type SeatShape } from '@/constants/seatLayouts';
import { colors } from '@/theme';
import type { RoomMode } from '@/types';

/**
 * Vista previa de la sala antes de abrirla (pre-sala): fondo, título, privacidad y cómo
 * quedarán los asientos con el diseño elegido. No es interactiva.
 */
export const RoomPreview = ({
  mode,
  count,
  layout,
  shape,
  title,
  hostName,
  hostAvatar,
  backgroundUri,
  isPrivate,
}: {
  mode: RoomMode;
  count: number;
  layout: SeatLayout;
  shape: SeatShape;
  title: string;
  hostName: string;
  hostAvatar?: string | null;
  backgroundUri?: string | null;
  isPrivate: boolean;
}) => {
  const [w, setW] = useState(220);
  const inner = w - 16;
  const useLay = mode === 'multi_audio' && layout !== 'grid' && layoutFits(layout, count);
  const lay = useLay ? computeLayout(layout, count, inner, 9) : null;

  // Cuadrícula clásica: 5 por fila (multi-audio) o la cuadrícula de cámaras.
  const perRow = mode === 'multi_camera' ? (count <= 4 ? 2 : 3) : 5;
  const cell = inner / perRow;
  const gridSize = mode === 'multi_camera' ? cell - 6 : Math.min(30, cell - 10);

  const seat = (i: number, size: number) => {
    if (i === 0) {
      return hostAvatar ? (
        <Image source={{ uri: hostAvatar }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: colors.gold }} />
      ) : (
        <View style={[styles.hostFallback, { width: size, height: size, borderRadius: size / 2 }]}>
          <Text style={styles.hostLetter}>{hostName.slice(0, 1).toUpperCase()}</Text>
        </View>
      );
    }
    if (shape === 'heart' && mode === 'multi_audio') {
      return (
        <View style={{ width: size + 4, height: size + 4, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="heart" size={size + 4} color="rgba(236,72,153,0.32)" style={StyleSheet.absoluteFill} />
          <Ionicons name="heart-outline" size={size + 4} color="#F9A8D4" style={StyleSheet.absoluteFill} />
          <Text style={[styles.num, { fontSize: Math.max(7, size * 0.3), marginTop: -size * 0.1 }]}>{i + 1}</Text>
        </View>
      );
    }
    return (
      <View style={[styles.emptySeat, { width: size, height: size, borderRadius: mode === 'multi_camera' ? 6 : size / 2 }]}>
        <Ionicons name={mode === 'multi_camera' ? 'videocam' : 'mic'} size={size * 0.42} color={colors.goldLight} />
      </View>
    );
  };

  return (
    <View style={styles.phone} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {backgroundUri ? <Image source={{ uri: backgroundUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <LinearGradient
        colors={backgroundUri ? ['rgba(5,2,12,0.35)', 'rgba(5,2,12,0.15)', 'rgba(5,2,12,0.8)'] : ['#2A1050', '#150826', '#07030D']}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.header}>
        <View style={styles.headAvatar}>
          {hostAvatar ? <Image source={{ uri: hostAvatar }} style={StyleSheet.absoluteFill} /> : null}
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {isPrivate ? <Ionicons name="lock-closed" size={11} color={colors.goldLight} /> : null}
      </View>

      {mode === 'vertical_live' ? (
        <View style={styles.vertical}>
          <Ionicons name="phone-portrait-outline" size={44} color="rgba(255,255,255,0.35)" />
          <Text style={styles.verticalText}>Tu cámara a pantalla completa</Text>
        </View>
      ) : lay ? (
        <View style={{ height: lay.height, marginHorizontal: 8 }}>
          {lay.points.slice(0, count).map((p, i) => {
            const size = i === 0 ? lay.hostSize : lay.size;
            return (
              <View key={i} style={{ position: 'absolute', left: p.x - size / 2 - 2, top: p.y - size / 2 }}>
                {seat(i, size)}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[styles.grid, { marginHorizontal: 8 }]}>
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={{ width: cell, alignItems: 'center', marginBottom: 6 }}>
              {seat(i, gridSize)}
            </View>
          ))}
        </View>
      )}

      <View style={{ flex: 1 }} />
      <View style={styles.chatLine}>
        <Text style={styles.chatText} numberOfLines={1}>
          💛 {hostName} abrió la sala
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={styles.input} />
        {[0, 1, 2].map((k) => (
          <View key={k} style={styles.dot} />
        ))}
        <View style={[styles.dot, { backgroundColor: '#D946EF' }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  phone: {
    alignSelf: 'center',
    width: '62%',
    aspectRatio: 9 / 17,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: '#0B0614',
    paddingBottom: 8,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8 },
  headAvatar: { width: 18, height: 18, borderRadius: 9, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)' },
  title: { flex: 1, color: '#fff', fontWeight: '900', fontSize: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  emptySeat: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(60,30,110,0.85)', borderWidth: 1, borderColor: 'rgba(245,197,66,0.55)' },
  hostFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C', borderWidth: 1.5, borderColor: colors.gold },
  hostLetter: { color: '#fff', fontWeight: '900' },
  num: { color: '#fff', fontWeight: '900' },
  vertical: { flex: 1, minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: 6 },
  verticalText: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  chatLine: { marginHorizontal: 8, marginBottom: 6, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(245,197,66,0.18)' },
  chatText: { color: colors.goldLight, fontSize: 8, fontWeight: '800' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: 8 },
  input: { flex: 1, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.12)' },
  dot: { width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.15)' },
});
