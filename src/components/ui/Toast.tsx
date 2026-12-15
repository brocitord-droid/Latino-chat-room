import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createStore, useStore } from '@/store/createStore';
import { colors, radius } from '@/theme';

interface ToastState {
  message: string | null;
  kind: 'info' | 'success' | 'error';
  key: number;
}

const toastStore = createStore<ToastState>({ message: null, kind: 'info', key: 0 });

/** Muestra un aviso breve en la parte superior (errores, confirmaciones). */
export const showToast = (message: string, kind: ToastState['kind'] = 'info'): void => {
  if (Platform.OS !== 'web' && kind !== 'info') {
    void Haptics.notificationAsync(kind === 'error' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }
  toastStore.setState((s) => ({ message, kind, key: s.key + 1 }));
};

export const ToastHost = () => {
  const { message, kind, key } = useStore(toastStore, (s) => s);
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return undefined;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => toastStore.setState({ message: null }));
    }, 2600);
    return () => clearTimeout(timer);
  }, [key, message, anim]);

  if (!message) return null;
  const bg = kind === 'error' ? colors.danger : kind === 'success' ? colors.success : colors.purpleDark;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[
        styles.toast,
        {
          top: insets.top + 8,
          backgroundColor: bg,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }],
        },
      ]}
    >
      <Ionicons name={kind === 'error' ? 'alert-circle' : kind === 'success' ? 'checkmark-circle' : 'information-circle'} size={20} color="#fff" />
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 20,
  },
  text: { color: '#fff', fontWeight: '700', flexShrink: 1 },
});
