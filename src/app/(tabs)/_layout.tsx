import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, StyleSheet, View, useWindowDimensions, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PulseRing, tapFeedback, type IconName } from '@/components/ui';
import { useApp } from '@/store/appStore';
import { colors, gradients, shadows } from '@/theme';

/** Icono de pestaña: versión rellena + halo dorado cuando está activa. */
const icon =
  (name: IconName, activeName: IconName) =>
  ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <View style={styles.iconWrap}>
      {focused ? <View style={styles.activeGlow} /> : null}
      <Ionicons name={focused ? activeName : name} size={24} color={typeof color === 'string' ? color : undefined} />
    </View>
  );

/**
 * Fondo "glassy" de la barra de pestañas: cristal desenfocado (iOS y web), tinte morado/dorado,
 * brillo superior y borde translúcido. En Android, donde el desenfoque real necesita envolver
 * toda la pantalla, se usa un cristal translúcido equivalente.
 */
const GlassTabBackground = () => (
  <View style={styles.glass}>
    {Platform.OS !== 'android' ? <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} /> : null}
    <LinearGradient
      colors={Platform.OS === 'android' ? ['rgba(48,30,82,0.86)', 'rgba(20,11,38,0.9)'] : ['rgba(139,92,246,0.22)', 'rgba(11,6,20,0.35)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
    <LinearGradient
      colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 0.6 }}
      style={styles.sheen}
    />
    <LinearGradient
      colors={['rgba(245,197,66,0)', 'rgba(245,197,66,0.55)', 'rgba(245,197,66,0)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.topLine}
    />
  </View>
);

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const unread = useApp((s) => s.notifications.filter((n) => !n.read).length);

  return (
    <Tabs
      screenListeners={{ tabPress: () => tapFeedback('select') }}
      screenOptions={{
        animation: 'shift',
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarStyle: [styles.tabBar, { bottom: Math.max(insets.bottom, 10), height: 66 }, width > 760 ? { left: (width - 720) / 2, right: (width - 720) / 2 } : null],
        tabBarItemStyle: styles.tabItem,
        tabBarBackground: () => <GlassTabBackground />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Salas', tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="moments" options={{ title: 'Momentos', tabBarIcon: icon('aperture-outline', 'aperture') }} />
      <Tabs.Screen
        name="live"
        options={{
          title: 'LIVE',
          tabBarLabelStyle: { fontSize: 11, fontWeight: '900', color: colors.gold },
          tabBarIcon: () => (
            <View style={styles.liveWrap}>
              <PulseRing size={56} color={colors.magenta} />
              <LinearGradient colors={gradients.royal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.live}>
                <Ionicons name="radio" size={26} color="#fff" />
              </LinearGradient>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{ title: 'Mensajes', tabBarIcon: icon('chatbubbles-outline', 'chatbubbles'), tabBarBadge: unread > 0 ? unread : undefined }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: icon('person-outline', 'person') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 30,
    borderTopWidth: 0,
    backgroundColor: 'transparent',
    elevation: 0,
    paddingTop: 6,
    paddingBottom: 6,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  tabItem: { paddingTop: 2 },
  glass: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '55%' },
  topLine: { position: 'absolute', left: 24, right: 24, top: 0, height: 1 },
  iconWrap: { alignItems: 'center', justifyContent: 'center', width: 44, height: 30 },
  activeGlow: { position: 'absolute', width: 40, height: 28, borderRadius: 14, backgroundColor: 'rgba(245,197,66,0.16)' },
  liveWrap: { marginTop: -22, borderRadius: 30, ...shadows.goldGlow },
  live: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.goldLight },
});
