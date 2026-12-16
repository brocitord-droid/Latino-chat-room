import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/theme';

import { GlassView } from './Glass';

export type DialogAction = {
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  tone?: 'gold' | 'danger' | 'plain';
  onPress: () => void;
};

/** Diálogo glassy (reemplaza las alertas del sistema). */
export const ConfirmDialog = ({
  visible,
  title,
  message,
  icon,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  actions: DialogAction[];
  onClose: () => void;
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar">
      <Pressable onPress={() => undefined} style={styles.cardWrap}>
        <GlassView intensity={60} variant="purple" style={styles.card}>
          {icon ? (
            <View style={styles.iconCircle}>
              <Ionicons name={icon} size={26} color={colors.goldLight} />
            </View>
          ) : null}
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.actions}>
            {actions.map((a) => (
              <Pressable
                key={a.label}
                onPress={() => {
                  onClose();
                  a.onPress();
                }}
                style={({ pressed }) => [styles.btnWrap, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
              >
                {a.tone === 'gold' ? (
                  <LinearGradient colors={['#FFE08A', '#F5C542', '#C8901E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btn}>
                    {a.icon ? <Ionicons name={a.icon} size={18} color="#2A1A00" /> : null}
                    <Text style={[styles.btnText, { color: '#2A1A00' }]}>{a.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={[styles.btn, a.tone === 'danger' ? styles.danger : styles.plain]}>
                    {a.icon ? <Ionicons name={a.icon} size={18} color={a.tone === 'danger' ? '#fff' : colors.text} /> : null}
                    <Text style={[styles.btnText, { color: a.tone === 'danger' ? '#fff' : colors.text }]}>{a.label}</Text>
                  </View>
                )}
              </Pressable>
            ))}
            <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </GlassView>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,2,12,0.6)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  cardWrap: { width: '100%', maxWidth: 380 },
  card: { borderRadius: radius.xl, padding: 20, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.glassGoldBorder },
  iconCircle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,197,66,0.14)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  title: { color: colors.text, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  message: { color: colors.textSecondary, fontSize: 14.5, textAlign: 'center', lineHeight: 20 },
  actions: { width: '100%', gap: 10, marginTop: 10 },
  btnWrap: { borderRadius: 24, overflow: 'hidden' },
  btn: { height: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: colors.glassBorder },
  danger: { backgroundColor: 'rgba(239,68,68,0.85)' },
  btnText: { fontWeight: '900', fontSize: 15.5 },
  cancel: { height: 40, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.textMuted, fontWeight: '800', fontSize: 15 },
});

/** Aviso pequeño: una línea de texto y dos botones lado a lado (no ocupa casi pantalla). */
export const CompactConfirm = ({
  visible,
  title,
  confirmLabel,
  confirmIcon,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  confirmLabel: string;
  confirmIcon?: React.ComponentProps<typeof Ionicons>['name'];
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <Pressable style={compact.backdrop} onPress={onClose} accessibilityLabel="Cerrar">
      <Pressable onPress={() => undefined}>
        <GlassView intensity={60} variant="purple" style={compact.card}>
          <Text style={compact.title}>{title}</Text>
          <View style={compact.row}>
            <Pressable onPress={onClose} style={({ pressed }) => [compact.btn, compact.plain, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={compact.plainText}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onClose();
                onConfirm();
              }}
              style={({ pressed }) => [compact.btnWrap, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
            >
              <LinearGradient colors={['#FFE08A', '#F5C542', '#C8901E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={compact.btn}>
                {confirmIcon ? <Ionicons name={confirmIcon} size={16} color="#2A1A00" /> : null}
                <Text style={compact.goldText}>{confirmLabel}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </GlassView>
      </Pressable>
    </Pressable>
  </Modal>
);

const compact = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,2,12,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: 260, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 14, gap: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.glassGoldBorder },
  title: { color: colors.text, fontSize: 15.5, fontWeight: '900', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  btnWrap: { flex: 1, borderRadius: 19, overflow: 'hidden' },
  btn: { flex: 1, height: 38, borderRadius: 19, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: colors.glassBorder },
  plainText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  goldText: { color: '#2A1A00', fontWeight: '900', fontSize: 14 },
});
