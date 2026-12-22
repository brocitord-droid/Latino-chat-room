import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, usePalette } from '@/theme';

import { GlassView } from './Glass';

export type DialogAction = {
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** gold/accept = verde (aceptar), danger/reject = rojo (no aceptar), plain = cristal. */
  tone?: 'gold' | 'accept' | 'danger' | 'reject' | 'plain';
  onPress: () => void;
};

const GREEN = ['#4ADE80', '#22C55E', '#15803D'] as const;
const RED = ['#F87171', '#EF4444', '#B91C1C'] as const;

const ActionButton = ({ a, onDone, compact }: { a: DialogAction; onDone: () => void; compact?: boolean }) => {
  const isGreen = a.tone === 'gold' || a.tone === 'accept' || a.tone === undefined;
  const isRed = a.tone === 'danger' || a.tone === 'reject';
  const h = compact ? 40 : 48;
  return (
    <Pressable
      onPress={() => {
        onDone();
        a.onPress();
      }}
      style={({ pressed }) => [styles.btnWrap, compact && { flex: 1 }, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
    >
      {isGreen || isRed ? (
        <LinearGradient colors={isGreen ? GREEN : RED} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.btn, { height: h, borderRadius: h / 2 }]}>
          <LinearGradient colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} style={styles.sheen} pointerEvents="none" />
          {a.icon ? <Ionicons name={a.icon} size={compact ? 16 : 18} color="#fff" /> : null}
          <Text style={[styles.btnText, compact && { fontSize: 14 }]}>{a.label}</Text>
        </LinearGradient>
      ) : (
        <View style={[styles.btn, styles.plain, { height: h, borderRadius: h / 2 }]}>
          {a.icon ? <Ionicons name={a.icon} size={18} color={colors.text} /> : null}
          <Text style={[styles.btnText, compact && { fontSize: 14 }]}>{a.label}</Text>
        </View>
      )}
    </Pressable>
  );
};

/** Diálogo glassy (reemplaza las alertas del sistema). Verde = aceptar, rojo = no aceptar. */
export const ConfirmDialog = ({
  visible,
  title,
  message,
  icon,
  actions,
  onClose,
  cancelLabel = 'Cancelar',
  hideCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  actions: DialogAction[];
  onClose: () => void;
  cancelLabel?: string;
  /** Sin botón Cancelar (cuando las acciones ya incluyen uno rojo para no aceptar). */
  hideCancel?: boolean;
}) => {
  const pal = usePalette();
  const hasReject = actions.some((a) => a.tone === 'danger' || a.tone === 'reject');
  const all: DialogAction[] = hideCancel || hasReject ? actions : [{ label: cancelLabel, tone: 'reject', onPress: () => undefined }, ...actions];
  const sideBySide = all.length === 2;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar">
        <Pressable onPress={() => undefined} style={styles.cardWrap}>
          <GlassView intensity={45} variant="purple" translucent blur style={styles.card}>
            <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} style={styles.cardSheen} pointerEvents="none" />
            {icon ? (
              <View style={styles.iconCircle}>
                <Ionicons name={icon} size={26} color={colors.goldLight} />
              </View>
            ) : null}
            <Text style={[styles.title, { color: pal.text }]}>{title}</Text>
            {message ? <Text style={[styles.message, { color: pal.textSecondary }]}>{message}</Text> : null}
            <View style={[styles.actions, sideBySide && styles.row]}>
              {all.map((a) => (
                <ActionButton key={a.label} a={a} onDone={onClose} compact={sideBySide} />
              ))}
            </View>
          </GlassView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,2,12,0.45)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  cardWrap: { width: '100%', maxWidth: 360 },
  card: { borderRadius: radius.xl, padding: 20, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  cardSheen: { position: 'absolute', left: 0, right: 0, top: 0, height: 70 },
  iconCircle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,197,66,0.14)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  title: { color: colors.text, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  message: { color: colors.textSecondary, fontSize: 14.5, textAlign: 'center', lineHeight: 20 },
  actions: { width: '100%', gap: 10, marginTop: 10 },
  row: { flexDirection: 'row' },
  btnWrap: { borderRadius: 24, overflow: 'hidden' },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '55%' },
  plain: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: colors.glassBorder },
  btnText: { fontWeight: '900', fontSize: 15.5, color: '#fff' },
});

/** Aviso pequeño: una línea de texto y dos botones lado a lado (rojo no / verde sí). */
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
        <GlassView intensity={45} variant="purple" translucent blur style={compact.card}>
          <Text style={compact.title}>{title}</Text>
          <View style={compact.row}>
            <ActionButton a={{ label: 'Cancelar', tone: 'reject', onPress: () => undefined }} onDone={onClose} compact />
            <ActionButton a={{ label: confirmLabel, icon: confirmIcon, tone: 'accept', onPress: onConfirm }} onDone={onClose} compact />
          </View>
        </GlassView>
      </Pressable>
    </Pressable>
  </Modal>
);

const compact = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,2,12,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: 270, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 14, gap: 12, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  title: { color: colors.text, fontSize: 15.5, fontWeight: '900', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
});
