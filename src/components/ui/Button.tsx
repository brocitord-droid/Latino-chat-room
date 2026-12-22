import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, gradients, radius, usePalette } from '@/theme';

import { PressableScale } from './Motion';

export type IconName = ComponentProps<typeof Ionicons>['name'];

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: 'gold' | 'purple' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Button = ({ title, onPress, variant = 'gold', icon, loading, disabled, small, style }: ButtonProps) => {
  const isDisabled = disabled || loading;
  const pal = usePalette();
  const textColor = variant === 'gold' ? '#2A1A00' : variant === 'ghost' ? pal.text : '#fff';
  const content = (
    <View style={[styles.inner, small && styles.innerSmall]}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 15 : 18} color={textColor} /> : null}
          <Text style={[styles.text, small && styles.textSmall, { color: textColor }]}>{title}</Text>
        </>
      )}
    </View>
  );

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      disabled={isDisabled}
      haptic={variant === 'danger' ? 'medium' : 'light'}
      style={[styles.base, style]}
    >
      {variant === 'ghost' ? (
        <View style={[styles.ghost, { borderColor: pal.glassBorder, backgroundColor: pal.glass }]}>{content}</View>
      ) : (
        <LinearGradient
          colors={variant === 'gold' ? gradients.gold : variant === 'purple' ? gradients.purple : (['#F87171', '#DC2626'] as const)}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {content}
        </LinearGradient>
      )}
    </PressableScale>
  );
};

interface IconButtonProps {
  icon: IconName;
  onPress?: () => void;
  size?: number;
  color?: string;
  active?: boolean;
  badge?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

/** Botón circular glass con icono (controles de sala, cabeceras). */
export const IconButton = ({ icon, onPress, size = 40, color = colors.text, active, badge, label, style, disabled }: IconButtonProps) => (
  <PressableScale
    accessibilityRole="button"
    accessibilityLabel={label ?? String(icon)}
    accessibilityState={{ disabled, selected: active }}
    onPress={onPress}
    disabled={disabled}
    hitSlop={8}
    scaleTo={0.88}
    haptic="select"
    style={[styles.iconBtn, { width: size, height: size, borderRadius: size / 2 }, active && styles.iconBtnActive, style]}
  >
    <Ionicons name={icon} size={size * 0.5} color={active ? '#2A1A00' : color} />
    {badge ? (
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
      </View>
    ) : null}
  </PressableScale>
);

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, overflow: 'hidden' },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 20 },
  innerSmall: { paddingVertical: 8, paddingHorizontal: 14, gap: 6 },
  text: { fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  textSmall: { fontSize: 13 },
  ghost: { borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, borderRadius: radius.pill },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  iconBtnActive: { backgroundColor: colors.gold, borderColor: colors.goldLight },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
});
