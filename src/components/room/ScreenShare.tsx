import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { Button, GlassView } from '@/components/ui';
import { rtcService } from '@/services/rtcService';
import { colors, radius } from '@/theme/dark';
import type { ScreenShareState } from '@/types';

interface ScreenSharePanelProps {
  state: ScreenShareState;
  meId: string;
  isHost: boolean;
  onApprove: () => void;
  onDeny: () => void;
  onStop: () => void;
}

/**
 * Pantalla compartida con permiso del anfitrión.
 * - `requested`: el anfitrión ve la solicitud y aprueba/rechaza.
 * - `active`: se muestra el panel; con Agora/ZEGO el vídeo de pantalla llega por el canal RTC.
 */
export const ScreenSharePanel = ({ state, meId, isHost, onApprove, onDeny, onStop }: ScreenSharePanelProps) => {
  if (state.status === 'idle') return null;

  if (state.status === 'requested') {
    if (!isHost && state.userId !== meId) return null;
    return (
      <GlassView padded variant="gold" style={styles.request}>
        <Text style={styles.text}>
          {isHost ? `🖥️ ${state.userName} quiere compartir su pantalla` : '⏳ Esperando permiso del anfitrión para compartir pantalla…'}
        </Text>
        {isHost ? (
          <View style={styles.row}>
            <Button title="Rechazar" variant="ghost" small onPress={onDeny} />
            <Button title="Permitir" small onPress={onApprove} />
          </View>
        ) : null}
      </GlassView>
    );
  }

  // La pantalla activa se muestra en ScreenShareStage (pantalla grande + asientos al lado).
  if (state.status === 'active') return null;
  const mine = state.userId === meId;
  return (
    <View style={styles.panel}>
      <LinearGradient colors={['#1e1b4b', '#312e81', '#0f172a']} style={StyleSheet.absoluteFill} />
      <Ionicons name="desktop-outline" size={42} color={colors.goldLight} />
      <Text style={styles.title}>{mine ? 'Estás compartiendo tu pantalla' : `Pantalla de ${state.userName}`}</Text>
      <Text style={styles.sub}>
        {rtcService.provider === 'mock' ? 'Modo mock: conecta Agora o ZEGOCLOUD para ver la pantalla real.' : 'Transmitiendo por el canal RTC'}
      </Text>
      {mine || isHost ? <Button title="Detener" variant="danger" small icon="stop-circle" onPress={onStop} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  request: { marginHorizontal: 10, marginTop: 6, gap: 8 },
  text: { color: colors.text, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  panel: {
    marginHorizontal: 10,
    marginTop: 6,
    height: 170,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.glassGoldBorder,
  },
  title: { color: colors.text, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingHorizontal: 20 },
});
