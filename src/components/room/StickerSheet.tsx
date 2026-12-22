import { appAlert } from '@/components/ui/AppAlert';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet, showToast } from '@/components/ui';
import { pickImage } from '@/services/deviceService';
import { MAX_STICKERS, addSticker, listMyStickers, removeSticker, type UserSticker } from '@/services/stickerService';
import { colors } from '@/theme/dark';

/** Mis stickers: hasta 15 imágenes propias para mandar en el chat de la sala. */
export const StickerSheet = ({ visible, userId, onClose, onSend }: { visible: boolean; userId: string; onClose: () => void; onSend: (url: string) => void }) => {
  const [items, setItems] = useState<UserSticker[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listMyStickers(userId));
    } catch {
      showToast('No se pudieron cargar tus stickers', 'error');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  const add = async () => {
    if (items.length >= MAX_STICKERS) {
      showToast(`Máximo ${MAX_STICKERS} stickers. Mantén presionado uno para borrarlo.`, 'info');
      return;
    }
    const uri = await pickImage();
    if (!uri) return;
    setAdding(true);
    const r = await addSticker(userId, uri);
    setAdding(false);
    if (r.sticker) setItems((prev) => [...prev, r.sticker!]);
    else showToast(r.error ?? 'No se pudo agregar', 'error');
  };

  const remove = (s: UserSticker) => {
    const go = async () => {
      if (await removeSticker(s.id)) setItems((prev) => prev.filter((x) => x.id !== s.id));
      else showToast('No se pudo borrar', 'error');
    };
    if (Platform.OS === 'web') return void go();
    appAlert('¿Borrar este sticker?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => void go() },
    ]);
  };

  return (
    <Sheet glass visible={visible} onClose={onClose} title={`Mis stickers ${items.length}/${MAX_STICKERS}`}>
      <Text style={styles.hint}>Toca para enviar · mantén presionado para borrar</Text>
      {loading ? (
        <ActivityIndicator color={colors.gold} style={{ marginVertical: 24 }} />
      ) : (
        <View style={styles.grid}>
          {items.length < MAX_STICKERS ? (
            <Pressable onPress={add} disabled={adding} style={[styles.cell, styles.add]} accessibilityRole="button" accessibilityLabel="Agregar sticker">
              {adding ? <ActivityIndicator color={colors.gold} /> : <Ionicons name="add" size={30} color={colors.gold} />}
              <Text style={styles.addText}>Agregar</Text>
            </Pressable>
          ) : null}
          {items.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => {
                onSend(s.url);
                onClose();
              }}
              onLongPress={() => remove(s)}
              delayLongPress={400}
              style={({ pressed }) => [styles.cell, pressed && { transform: [{ scale: 0.92 }] }]}
              accessibilityRole="button"
              accessibilityLabel="Enviar sticker"
            >
              <Image source={{ uri: s.url }} style={styles.img} contentFit="contain" cachePolicy="memory-disk" />
            </Pressable>
          ))}
        </View>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  hint: { color: colors.textMuted, fontSize: 12, marginBottom: 10, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-start', paddingBottom: 12 },
  cell: { width: '22%', aspectRatio: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  add: { borderStyle: 'dashed', borderColor: colors.gold, gap: 2 },
  addText: { color: colors.gold, fontSize: 11, fontWeight: '800' },
  img: { width: '86%', height: '86%' },
});
