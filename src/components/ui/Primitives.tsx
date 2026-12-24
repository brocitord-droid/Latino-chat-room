import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { colors, radius, spacing, typography, usePalette } from '@/theme';

import type { IconName } from './Button';
import { GlassView } from './Glass';
import { PressableScale } from './Motion';
import { Glyph } from './Glyph';

export const SectionTitle = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => {
  const pal = usePalette();
  return (
  <View style={styles.section}>
    <Text style={[typography.h3, { color: pal.text }]}>{title}</Text>
    {action ? (
      <Pressable onPress={onAction} hitSlop={8}>
        <Text style={styles.sectionAction}>{action}</Text>
      </Pressable>
    ) : null}
  </View>
  );
};

interface ListRowProps {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  danger?: boolean;
}

export const ListRow = ({ icon, iconColor = colors.gold, title, subtitle, value, onPress, right, danger }: ListRowProps) => {
  const pal = usePalette();
  return (
  <PressableScale
    accessibilityRole={onPress ? 'button' : undefined}
    accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
    onPress={onPress}
    disabled={!onPress}
    scaleTo={0.98}
    haptic={onPress ? 'select' : false}
    style={styles.row}
  >
    {icon ? (
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={danger ? colors.danger : iconColor} />
      </View>
    ) : null}
    <View style={styles.flex}>
      <Text style={[typography.bodyBold, { color: pal.text }, danger && { color: colors.danger }]}>{title}</Text>
      {subtitle ? <Text style={[typography.caption, { color: pal.textSecondary }]}>{subtitle}</Text> : null}
    </View>
    {value ? <Text style={styles.rowValue}>{value}</Text> : null}
    {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={pal.textMuted} /> : null)}
  </PressableScale>
  );
};

export const ToggleRow = ({ icon, title, subtitle, value, onChange }: { icon?: IconName; title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void }) => (
  <ListRow
    icon={icon}
    title={title}
    subtitle={subtitle}
    right={<Switch value={value} onValueChange={onChange} trackColor={{ true: colors.purple, false: '#3b3352' }} thumbColor={value ? colors.gold : '#ddd'} />}
  />
);

export const Card = ({ children, style, variant }: { children: ReactNode; style?: StyleProp<ViewStyle>; variant?: 'default' | 'gold' | 'purple' }) => (
  <GlassView padded variant={variant} style={style}>
    {children}
  </GlassView>
);

export const TextField = (props: TextInputProps & { label?: string }) => {
  const pal = usePalette();
  return (
  <View style={{ gap: 6 }}>
    {props.label ? <Text style={[typography.caption, { color: pal.textSecondary }]}>{props.label}</Text> : null}
    <TextInput placeholderTextColor={pal.textMuted} {...props} style={[styles.input, { color: pal.text, backgroundColor: pal.glass, borderColor: pal.glassBorder }, props.multiline && styles.inputMultiline, props.style]} />
  </View>
  );
};

export const Chip = ({ label, active, onPress, glyph }: { label: string; active?: boolean; onPress?: () => void; glyph?: string }) => {
  const pal = usePalette();
  return (
  <PressableScale onPress={onPress} scaleTo={0.92} haptic="select" style={[styles.chip, { backgroundColor: pal.glass, borderColor: pal.glassBorder }, active && styles.chipActive]} accessibilityRole="button" accessibilityState={{ selected: active }}>
    <Text style={[styles.chipText, { color: pal.textSecondary }, active && styles.chipTextActive]}>
      {glyph ? <><Glyph e={glyph} size={14} />{' '}</> : null}
      {label}
    </Text>
  </PressableScale>
  );
};

export const EmptyState = ({ icon = 'sparkles', title, subtitle }: { icon?: IconName; title: string; subtitle?: string }) => {
  const pal = usePalette();
  return (
  <View style={styles.empty}>
    <Ionicons name={icon} size={42} color={colors.purpleLight} />
    <Text style={[typography.h3, { color: pal.text }]}>{title}</Text>
    {subtitle ? <Text style={[typography.caption, { textAlign: 'center', color: pal.textSecondary }]}>{subtitle}</Text> : null}
  </View>
  );
};

export const CoinAmount = ({ amount, kind = 'coins', size = 15 }: { amount: number | string; kind?: 'coins' | 'diamonds'; size?: number }) => (
  <Text style={{ fontSize: size, fontWeight: '800', color: kind === 'coins' ? colors.gold : colors.info }}>
    <Glyph e={kind === 'coins' ? '🪙' : '💎'} size={size + 1} /> {amount}
  </Text>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  sectionAction: { color: colors.gold, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  rowValue: { ...typography.caption, marginRight: 4 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.goldLight },
  chipText: { color: colors.textSecondary, fontWeight: '700', fontSize: 13 },
  chipTextActive: { color: '#2A1A00' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: spacing.xxl },
});
