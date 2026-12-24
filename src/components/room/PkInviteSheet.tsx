import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Sheet, showToast } from '@/components/ui';
import { PK_DURATIONS } from '@/constants/catalog';
import { invitePk, listPkRooms } from '@/services/pkService';
import { colors, radius } from '@/theme/dark';
import type { RoomSummary } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

/** El anfitrión elige una sala abierta y le envía la invitación de PK (el otro anfitrión acepta o rechaza). */
export const PkInviteSheet = ({ visible, onClose, roomId, onSent, onCustomize }: { visible: boolean; onClose: () => void; roomId: string; onSent: () => void; onCustomize?: () => void }) => {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [duration, setDuration] = useState<number>(PK_DURATIONS[1]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setRooms(null);
    void listPkRooms(roomId).then(setRooms);
  }, [visible, roomId]);

  const invite = async (r: RoomSummary) => {
    setBusy(r.id);
    const err = await invitePk(roomId, r.id, duration);
    setBusy(null);
    if (err) return showToast(err, 'error');
    showToast(`Invitación enviada a ${r.title}. Esperando respuesta…`, 'success');
    onSent();
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Retar a un PK" scroll maxHeight="85%">
      <Text style={styles.info}>Elige una sala abierta. Su anfitrión tiene que aceptar. Los regalos que reciba cada sala suman puntos.</Text>
      <View style={styles.row}>
        {PK_DURATIONS.map((d) => (
          <Chip key={d} label={`${d / 60} min`} active={duration === d} onPress={() => setDuration(d)} />
        ))}
      </View>
      {onCustomize ? (
        <Pressable onPress={onCustomize} style={styles.custom} accessibilityRole="button">
          <Text style={styles.customText}><Glyph e="🎡" /> Personalizar ruleta de castigo</Text>
        </Pressable>
      ) : null}
      {rooms === null ? <ActivityIndicator color={colors.gold} style={{ marginVertical: 20 }} /> : null}
      {rooms && rooms.length === 0 ? <Text style={styles.info}>No hay otras salas abiertas ahora mismo.</Text> : null}
      {rooms?.map((r) => (
        <View key={r.id} style={styles.item}>
          <Image source={{ uri: r.coverUrl }} style={styles.cover} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {r.title}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {r.host.displayName} · <Glyph e="👥" /> {r.viewerCount}
              {r.pkStreak ? ` · ${r.pkStreak} seguidos` : ''}
            </Text>
          </View>
          <Pressable disabled={busy !== null} onPress={() => void invite(r)} style={styles.btn} accessibilityRole="button" accessibilityLabel={`Retar a ${r.title}`}>
            {busy === r.id ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}><Glyph e="⚔" /> Retar</Text>}
          </Pressable>
        </View>
      ))}
      <Button title="Cerrar" variant="ghost" onPress={onClose} style={{ marginTop: 10 }} />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  custom: { alignSelf: 'center', paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', borderWidth: 1, borderColor: colors.gold, marginBottom: 10 },
  customText: { color: colors.goldLight, fontWeight: '800', fontSize: 13 },
  info: { color: colors.textSecondary, lineHeight: 19, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  cover: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.surface },
  title: { color: colors.text, fontWeight: '800' },
  sub: { color: colors.textSecondary, fontSize: 12 },
  btn: { minWidth: 82, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E11D48' },
  btnText: { color: '#fff', fontWeight: '900' },
});
