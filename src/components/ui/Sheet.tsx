import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography, usePalette } from '@/theme';

import { GlassView } from './Glass';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  maxHeight?: `${number}%` | number;
  /** Envuelve el contenido en un ScrollView (formularios largos). No usar si el contenido ya es una lista. */
  scroll?: boolean;
  /** Sin fondo ni relleno: el contenido dibuja su propia tarjeta (lo de arriba queda 100% transparente). */
  bare?: boolean;
  /** Cristal gris en vez de morado. */
  gray?: boolean;
  /** Cristal transparente con desenfoque: se ve la sala detrás. */
  glass?: boolean;
}

/** Hoja inferior modal con efecto glass (tienda de regalos, acciones de asiento, etc.). */
export const Sheet = ({ visible, onClose, title, children, maxHeight = '75%', scroll, bare, gray, glass }: SheetProps) => {
  const insets = useSafeAreaInsets();
  const pal = usePalette();
  // Ancho explícito: en web el Modal se ajusta al contenido y un texto largo lo ensanchaba.
  const { width, height } = useWindowDimensions();
  // Alto máximo en píxeles (los porcentajes no limitan bien dentro del Modal en web).
  const sheetMax = typeof maxHeight === 'string' ? (height * parseFloat(maxHeight)) / 100 : maxHeight;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { width, height }]}>
        <Pressable style={[styles.backdrop, { backgroundColor: pal.overlay }, glass && styles.backdropGlass]} onPress={onClose} accessibilityLabel="Cerrar" />
        {bare ? (
          <View style={{ width: '100%', maxHeight: sheetMax }}>{children}</View>
        ) : (
        <GlassView intensity={glass ? 40 : 60} blur={glass} variant={gray ? 'gray' : 'purple'} style={[styles.sheet, glass && styles.sheetGlass, { maxHeight: sheetMax, paddingBottom: insets.bottom + spacing.md }]}>
          <View style={[styles.handle, { backgroundColor: pal.textMuted }]} />
          {title ? <Text style={[styles.title, { color: pal.text }]}>{title}</Text> : null}
          {scroll ? (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </GlassView>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdropGlass: { backgroundColor: 'rgba(0,0,0,0.18)' },
  sheetGlass: { borderColor: 'rgba(255,255,255,0.28)' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  sheet: {
    width: '100%',
    alignSelf: 'stretch',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', marginBottom: spacing.sm },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  scrollContent: { paddingBottom: spacing.md },
  title: { ...typography.h3, textAlign: 'center', marginBottom: spacing.md },
});
