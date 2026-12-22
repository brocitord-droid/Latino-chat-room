import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale, Sheet } from '@/components/ui';
import { colors, radius } from '@/theme/dark';
import type { ChatMessage } from '@/types';

type Action = { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; danger?: boolean; onPress: () => void };

/** Menú al mantener pulsado un mensaje del chat: Responder, Traducir, Ver usuario, Reportar. */
export const MessageActionSheet = ({
  message,
  meId,
  onClose,
  onReply,
  onTranslate,
  onViewUser,
  onReport,
}: {
  message: ChatMessage | null;
  meId: string;
  onClose: () => void;
  onReply: (m: ChatMessage) => void;
  onTranslate: (m: ChatMessage) => void;
  onViewUser: (m: ChatMessage) => void;
  onReport: (m: ChatMessage) => void;
}) => {
  const m = message;
  const isOther = !!m?.user && m.user.id !== meId;
  const actions: Action[] = m
    ? [
        ...(m.kind === 'text' || m.kind === 'gift' || m.kind === 'image' ? [{ icon: 'arrow-undo' as const, label: 'Responder', onPress: () => onReply(m) }] : []),
        ...(m.kind === 'text' ? [{ icon: 'language' as const, label: 'Traducir', onPress: () => onTranslate(m) }] : []),
        ...(isOther ? [{ icon: 'person' as const, label: 'Ver usuario', onPress: () => onViewUser(m) }] : []),
        ...(isOther ? [{ icon: 'flag' as const, label: 'Reportar', danger: true, onPress: () => onReport(m) }] : []),
      ]
    : [];

  return (
    <Sheet visible={!!m} onClose={onClose}>
      {m ? (
        <View style={styles.preview}>
          <Text style={styles.previewName}>{m.user?.displayName ?? 'Sistema'}</Text>
          <Text style={styles.previewText} numberOfLines={3}>
            {m.text}
          </Text>
        </View>
      ) : null}
      <View style={styles.list}>
        {actions.map((a) => (
          <PressableScale
            key={a.label}
            style={styles.row}
            onPress={() => {
              onClose();
              a.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : colors.gold} />
            <Text style={[styles.label, a.danger && { color: colors.danger }]}>{a.label}</Text>
          </PressableScale>
        ))}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  preview: { padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)', borderLeftWidth: 3, borderLeftColor: colors.gold, marginBottom: 10 },
  previewName: { color: colors.goldLight, fontWeight: '800', fontSize: 13, marginBottom: 2 },
  previewText: { color: colors.text, fontSize: 14 },
  list: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)' },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
