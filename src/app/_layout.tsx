import { DarkTheme, SplashScreen, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthScreen } from '@/components/auth/AuthScreen';
import { SuperChatBanner } from '@/components/SuperChatBanner';
import { MiniRoomBubble } from '@/components/MiniRoomBubble';
import { loadRemoteCatalog } from '@/services/remoteCatalog';
import { installJsCrashHandler, reportPendingCrash } from '@/services/crashReporter';

installJsCrashHandler();
import { IncomingCallHost } from '@/components/call/IncomingCallHost';
import { AppAlertHost, Button, ToastHost } from '@/components/ui';
import * as Linking from 'expo-linking';

import { showToast } from '@/components/ui';
import { completeOAuthFromUrl, ensureSession, isOAuthCallbackUrl } from '@/services/authService';
import { listenNotificationTaps, setupNotifications } from '@/services/deviceService';
import { hydrateAppStore, useApp } from '@/store/appStore';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.gold,
    background: colors.background,
    card: colors.backgroundAlt,
    text: colors.text,
    border: colors.glassBorder,
    notification: colors.magenta,
  },
};

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = useApp((s) => s.user);

  const boot = async () => {
    setError(null);
    try {
      await hydrateAppStore();
      await ensureSession();
      void setupNotifications();
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  };

  useEffect(() => {
    void boot();
  }, []);

  // Catálogo agregado desde el panel web (regalos, marcos, asientos…).
  useEffect(() => {
    if (ready && user) void loadRemoteCatalog().catch(() => undefined);
    // Si la app se cerró por un error la vez pasada, se envía el informe para poder arreglarlo.
    if (ready && user) void reportPendingCrash();
  }, [ready, user?.id]);

  // Vuelta del inicio con Google (Android a veces abre la app con el enlace en vez de devolverlo al navegador).
  useEffect(() => {
    if (!ready) return undefined;
    const handle = (url: string | null) => {
      if (!isOAuthCallbackUrl(url)) return;
      void completeOAuthFromUrl(url).then((r) => {
        if (r.ok) showToast(`¡Bienvenido, ${r.profile.displayName}! 💛`, 'success');
        else if (!r.info) showToast(r.error, 'error');
      });
    };
    void Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, [ready]);

  // Notificaciones push (p. ej. nuevo reporte para el equipo) → abrir su pantalla.
  useEffect(() => (ready ? listenNotificationTaps((url) => router.push(url as never)) : undefined), [ready]);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        {ready && !user ? (
          <AuthScreen />
        ) : ready ? (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="room/[id]" options={{ animation: 'fade_from_bottom', gestureEnabled: false }} />
            <Stack.Screen name="moments/create" options={{ presentation: 'modal' }} />
            <Stack.Screen name="call/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
          </Stack>
        ) : (
          <View style={styles.boot}>
            <Text style={styles.logo}>LATINO</Text>
            <Text style={styles.logoSub}>CHAT ROOM</Text>
            {error ? (
              <>
                <Text style={styles.error}>{error}</Text>
                <Button title="Reintentar" onPress={() => void boot()} />
              </>
            ) : (
              <ActivityIndicator color={colors.gold} />
            )}
          </View>
        )}
        {ready && user ? <SuperChatBanner /> : null}
        {ready && user ? <MiniRoomBubble /> : null}
        {ready && user ? <IncomingCallHost /> : null}
        <ToastHost />
        <AppAlertHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  logo: { color: colors.gold, fontSize: 40, fontWeight: '900', letterSpacing: 6 },
  logoSub: { color: colors.purpleLight, fontSize: 16, fontWeight: '800', letterSpacing: 8, marginBottom: 20 },
  error: { color: colors.danger, textAlign: 'center', marginBottom: 12 },
});
