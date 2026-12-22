import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Sheet, showToast } from '@/components/ui';
import { PK_PUNISHMENTS } from '@/constants/catalog';
import { colors } from '@/theme/dark';

export const MIN_PUNISHMENTS = 2;
export const MAX_PUNISHMENTS = 10;
export const MAX_PUNISHMENT_CHARS = 40;

/** El anfitrión escribe sus propios castigos para la ruleta del PK (de 2 a 10). */
export const PunishmentEditorSheet = ({
  visible,
  onClose,
  current,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  current: string[] | null | undefined;
  onSave: (list: string[] | null) => Promise<{ ok: boolean; error: string | null }>;
}) => {
  const [items, setItems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) setItems([...(current && current.length >= MIN_PUNISHMENTS ? current : PK_PUNISHMENTS)]);
  }, [visible, current]);

  const save = async (list: string[] | null) => {
    setSaving(true);
    const r = await onSave(list);
    setSaving(false);
    if (r.ok) {
      showToast(list ? '🎡 Ruleta guardada' : 'Ruleta normal restablecida', 'success');
      onClose();
    } else showToast(r.error ?? 'No se pudo guardar', 'error');
  };

  const clean = items.map((t) => t.trim()).filter(Boolean);

  return (
    <Sheet visible={visible} onClose={onClose} title="Personalizar ruleta" scroll maxHeight="85%">
      <Text style={styles.info}>
        Escribe los castigos de tu ruleta (de {MIN_PUNISHMENTS} a {MAX_PUNISHMENTS}). Pon un emoji al final y saldrá en la ruleta.
      </Text>
      {items.map((t, i) => (
        <View key={i} style={styles.row}>
          <Text style={styles.num}>{i + 1}</Text>
          <TextInput
            style={styles.input}
            value={t}
            onChangeText={(v) => setItems((prev) => prev.map((x, j) => (j === i ? v.slice(0, MAX_PUNISHMENT_CHARS) : x)))}
            placeholder="Ej.: Canta una canción 🎤"
            placeholderTextColor={colors.textMuted}
            maxLength={MAX_PUNISHMENT_CHARS}
          />
          <Pressable
            onPress={() => setItems((prev) => prev.filter((_, j) => j !== i))}
            disabled={items.length <= MIN_PUNISHMENTS}
            hitSlop={8}
            style={[styles.del, items.length <= MIN_PUNISHMENTS && { opacity: 0.3 }]}
            accessibilityLabel={`Quitar castigo ${i + 1}`}
          >
            <Ionicons name="close" size={16} color="#fff" />
          </Pressable>
        </View>
      ))}
      {items.length < MAX_PUNISHMENTS ? (
        <Pressable onPress={() => setItems((prev) => [...prev, ''])} style={styles.add} accessibilityRole="button">
          <Ionicons name="add" size={18} color={colors.gold} />
          <Text style={styles.addText}>Agregar castigo</Text>
        </Pressable>
      ) : null}
      <View style={{ gap: 10, marginTop: 12, marginBottom: 8 }}>
        <Button
          title="Guardar ruleta"
          icon="checkmark"
          loading={saving}
          onPress={() => {
            if (clean.length < MIN_PUNISHMENTS) {
              showToast(`Escribe al menos ${MIN_PUNISHMENTS} castigos`, 'error');
              return;
            }
            void save(clean);
          }}
        />
        <Button title="Usar la ruleta normal" variant="ghost" onPress={() => void save(null)} />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  info: { color: colors.textSecondary, fontSize: 13, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  num: { color: colors.goldLight, fontWeight: '900', width: 18, textAlign: 'center' },
  input: { flex: 1, height: 40, borderRadius: 12, paddingHorizontal: 12, color: '#fff', backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  del: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(239,68,68,0.6)' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.gold },
  addText: { color: colors.gold, fontWeight: '800' },
});
