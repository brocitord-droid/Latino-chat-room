import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CameraGrid } from '@/components/room/CameraGrid';
import { SeatGrid } from '@/components/room/SeatGrid';
import type { CameraDesign } from '@/constants/cameraLayouts';
import type { SeatLayout, SeatShape } from '@/constants/seatLayouts';
import { emptySeat } from '@/services/roomService';
import { colors } from '@/theme/dark';
import type { PublicUser, RoomMode, Seat } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

const noop = () => undefined;

/**
 * Vista previa en tiempo real de la pre-sala. Dibuja la sala con los MISMOS componentes que la sala real
 * (asientos o cámaras, cabecera, chat y barra) a tamaño de pantalla y la encoge, así se ve exactamente igual.
 */
export const RoomPreview = ({
  mode,
  count,
  layout,
  shape,
  cameraDesign,
  title,
  announcement,
  host,
  backgroundUri,
  isPrivate,
  scale = 0.46,
}: {
  mode: RoomMode;
  count: number;
  layout: SeatLayout;
  shape: SeatShape;
  cameraDesign: CameraDesign;
  title: string;
  announcement: string;
  host: PublicUser | null;
  backgroundUri?: string | null;
  isPrivate: boolean;
  scale?: number;
}) => {
  const { width: W, height: H } = useWindowDimensions();
  const seats: Seat[] = useMemo(
    () => Array.from({ length: mode === 'vertical_live' ? 1 : count }, (_, i) => (i === 0 && host ? { ...emptySeat(0), user: host, micOn: true } : emptySeat(i))),
    [count, host, mode],
  );

  return (
    <View pointerEvents="none" style={[styles.frame, { width: W * scale + 4, height: H * scale + 4 }]}>
      <View style={[styles.screen, { width: W, height: H, transform: [{ scale }], transformOrigin: 'top left' }]}>
        {backgroundUri ? <Image source={{ uri: backgroundUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        {mode === 'vertical_live' && host?.avatarUrl ? <Image source={{ uri: host.avatarUrl }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} contentFit="cover" blurRadius={6} /> : null}
        <LinearGradient
          colors={backgroundUri ? ['rgba(5,2,12,0.45)', 'rgba(5,2,12,0.15)', 'rgba(5,2,12,0.75)'] : ['rgba(42,16,80,1)', 'rgba(17,8,32,1)', '#05020C']}
          style={StyleSheet.absoluteFill}
        />

        {/* Cabecera como en la sala */}
        <View style={styles.header}>
          <View style={styles.headPill}>
            <View style={styles.headAvatar}>{host?.avatarUrl ? <Image source={{ uri: host.avatarUrl }} style={StyleSheet.absoluteFill} /> : null}</View>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.headTitle} numberOfLines={1}>
                  {title}
                </Text>
                {isPrivate ? <Ionicons name="lock-closed" size={16} color={colors.goldLight} /> : null}
              </View>
              <Text style={styles.headId}>ID ······</Text>
            </View>
          </View>
          <View style={{ flex: 1 }} />
          <Ionicons name="trophy" size={26} color={colors.gold} />
          <View style={styles.round}>
            <Ionicons name="close" size={24} color="#fff" />
          </View>
        </View>

        {mode === 'multi_audio' ? (
          <SeatGrid seats={seats} volumes={{}} hostId={host?.id ?? ''} moderatorIds={[]} interactions={[]} onSeatPress={noop} layout={layout} shape={shape} maxHeight={H * 0.44} />
        ) : mode === 'multi_camera' ? (
          <CameraGrid roomId="preview" seats={seats} meId={host?.id ?? ''} volumes={{}} hostId={host?.id ?? ''} onSeatPress={noop} design={cameraDesign} maxHeight={H * 0.46} />
        ) : (
          <View style={styles.vertical}>
            <Ionicons name="videocam" size={64} color="rgba(255,255,255,0.5)" />
            <Text style={styles.verticalText}>Tu cámara a pantalla completa</Text>
          </View>
        )}

        <View style={{ flex: 1 }} />
        {/* Chat de ejemplo */}
        <View style={styles.chat}>
          <View style={[styles.bubble, { backgroundColor: 'rgba(120,60,200,0.5)' }]}>
            <Text style={styles.bubbleText} numberOfLines={2}>
              <Glyph e="📢" /> {announcement || 'Bienvenidos'}
            </Text>
          </View>
          <View style={[styles.bubble, { backgroundColor: 'rgba(245,197,66,0.2)' }]}>
            <Text style={[styles.bubbleText, { color: colors.goldLight }]}><Glyph e="👋" /> {host?.displayName ?? 'Tú'} entró a la sala</Text>
          </View>
        </View>
        {/* Barra de controles */}
        <View style={styles.bar}>
          <View style={styles.input}>
            <Text style={styles.inputText}>Di algo…</Text>
          </View>
          {['mic-off', 'logo-youtube', 'happy'].map((n) => (
            <View key={n} style={styles.round}>
              <Ionicons name={n as 'mic-off'} size={24} color="#fff" />
            </View>
          ))}
          <View style={[styles.round, { backgroundColor: '#C026D3' }]}>
            <Ionicons name="gift" size={24} color="#fff" />
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { alignSelf: 'center', borderRadius: 18, borderWidth: 2, borderColor: colors.gold, overflow: 'hidden', backgroundColor: '#05020C' },
  screen: { position: 'absolute', left: 0, top: 0, paddingTop: 44, paddingBottom: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, marginBottom: 8 },
  headPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 14, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
  headAvatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1.5, borderColor: colors.gold },
  headTitle: { color: '#fff', fontWeight: '900', fontSize: 18, maxWidth: 200 },
  headId: { color: colors.textMuted, fontSize: 13 },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  vertical: { height: 300, alignItems: 'center', justifyContent: 'center', gap: 10 },
  verticalText: { color: 'rgba(255,255,255,0.75)', fontSize: 18, fontWeight: '700' },
  chat: { paddingHorizontal: 12, gap: 8, marginBottom: 10 },
  bubble: { alignSelf: 'flex-start', maxWidth: '85%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  bubbleText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  input: { flex: 1, height: 46, borderRadius: 23, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  inputText: { color: colors.textMuted, fontSize: 15 },
});
