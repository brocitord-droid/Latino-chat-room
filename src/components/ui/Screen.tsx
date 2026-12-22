import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type RefreshControlProps, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { TEXTURES } from '@/constants/textures';
import { colors, gradients, spacing, typography, THEME_MODE } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  title?: string;
  back?: boolean;
  right?: ReactNode;
  left?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

/** Contenedor de pantalla con fondo degradado oscuro, cabecera opcional y safe area. */
/** Ancho máximo del contenido en pantallas grandes (tablets). */
export const MAX_CONTENT = 720;

export const Screen = ({ children, title, back, right, left, scroll, edges = ['top'], contentStyle, refreshControl }: ScreenProps) => (
  <View style={styles.root}>
    <LinearGradient colors={gradients.background} style={StyleSheet.absoluteFill} />
    <Image source={THEME_MODE === 'light' ? TEXTURES.appBackgroundLight : TEXTURES.appBackgroundDark} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory" />
    <View style={styles.orbPurple} />
    <View style={styles.orbGold} />
    <SafeAreaView edges={edges} style={styles.flex}>
      {title || back || right || left ? <Header title={title} back={back} right={right} left={left} /> : null}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, contentStyle]}
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.capped, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  </View>
);

export const Header = ({ title, back, right, left }: { title?: string; back?: boolean; right?: ReactNode; left?: ReactNode }) => (
  <View style={styles.header}>
    <View style={styles.headerSide}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={10}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
      ) : null}
      {left}
    </View>
    <Text style={styles.headerTitle} numberOfLines={1}>
      {title}
    </Text>
    <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, overflow: 'hidden' },
  flex: { flex: 1 },
  // En tablets el contenido se centra con un ancho máximo (en teléfonos ocupa todo el ancho).
  scrollContent: { padding: spacing.lg, paddingBottom: 120, gap: spacing.md, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  capped: { width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: 52, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  headerSide: { minWidth: 72, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end', gap: 8 },
  headerTitle: { ...typography.h3, flex: 1, textAlign: 'center' },
  orbPurple: {
    position: 'absolute',
    top: -120,
    left: -80,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(139,92,246,0.12)',
  },
  orbGold: {
    position: 'absolute',
    bottom: -140,
    right: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(245,197,66,0.06)',
  },
});
