import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type IconMenuAction = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Solo para lectores de pantalla (no se muestra texto). */
  label: string;
  danger?: boolean;
  onPress: () => void;
};

/** Botones redondos de vidrio, solo icono, arriba a la derecha (sin caja ni letras). Tocar fuera cierra. */
export const IconMenu = ({ visible, onClose, actions }: { visible: boolean; onClose: () => void; actions: IconMenuAction[] }) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cancelar">
        <View style={[styles.row, { top: insets.top + 62 }]}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                onClose();
                a.onPress();
              }}
              style={({ pressed }) => [styles.btn, a.danger && styles.danger, pressed && { transform: [{ scale: 0.92 }] }]}
              accessibilityRole="button"
              accessibilityLabel={a.label}
            >
              <LinearGradient colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0.04)']} style={styles.gloss} pointerEvents="none" />
              <Ionicons name={a.icon} size={24} color="#fff" />
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,2,12,0.45)' },
  row: { position: 'absolute', right: 12, flexDirection: 'row', gap: 12 },
  btn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  danger: { backgroundColor: 'rgba(239,68,68,0.45)', borderColor: 'rgba(255,170,170,0.7)' },
  gloss: { position: 'absolute', left: 0, right: 0, top: 0, height: 26 },
});
