import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, showToast } from '@/components/ui';
import { answerCall, subscribeCall, subscribeIncomingCalls, type VideoCall } from '@/services/callService';
import { leaveMinimizedRoomFor } from '@/services/roomNavigation';
import { fetchPublicUser } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import type { PublicUser } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

/** Aviso de videollamada entrante (en cualquier pantalla): verde para contestar, rojo para rechazar. */
export const IncomingCallHost = () => {
  const me = useApp((s) => s.user);
  const blocked = useApp((s) => s.blockedIds);
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<VideoCall | null>(null);
  const [caller, setCaller] = useState<PublicUser | null>(null);
  const [busy, setBusy] = useState(false);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;

  useEffect(() => {
    if (!me) return undefined;
    return subscribeIncomingCalls(me.id, (c) => {
      if (blockedRef.current.includes(c.callerId)) {
        void answerCall(c.id, false).catch(() => undefined);
        return;
      }
      setCall(c);
      void fetchPublicUser(c.callerId).then(setCaller);
    });
  }, [me?.id]);

  // Suena (vibra) mientras está sonando; se quita si quien llama cuelga o pasa un minuto.
  useEffect(() => {
    if (!call) return undefined;
    Vibration.vibrate([0, 700, 900], true);
    const unsub = subscribeCall(call.id, (c) => {
      if (c.status !== 'ringing') close();
    });
    const timeout = setTimeout(() => close(), 60000);
    return () => {
      Vibration.cancel();
      unsub();
      clearTimeout(timeout);
    };
  }, [call?.id]);

  const close = () => {
    Vibration.cancel();
    setCall(null);
    setCaller(null);
    setBusy(false);
  };

  const respond = async (accept: boolean) => {
    if (!call || busy) return;
    setBusy(true);
    const current = call;
    try {
      if (accept && !(await leaveMinimizedRoomFor(null))) {
        setBusy(false);
        return;
      }
      const c = await answerCall(current.id, accept);
      close();
      if (accept && c.status === 'active') router.push({ pathname: '/call/[id]', params: { id: c.id, peer: c.callerId } });
      else if (accept) showToast('La llamada ya terminó', 'info');
    } catch (e) {
      close();
      showToast(e instanceof Error ? e.message : 'No se pudo contestar', 'error');
    }
  };

  if (!call) return null;
  return (
    <View style={[styles.wrap, { top: insets.top + 8 }]}>
      <BlurView intensity={50} tint="dark" style={styles.card}>
        <Avatar uri={caller?.avatarUrl ?? ''} size={52} frameId={caller?.frameId} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{caller?.displayName ?? 'Alguien'}</Text>
          <Text style={styles.sub}><Glyph e="📹" /> Videollamada entrante · ganas <Glyph e="💎" /></Text>
        </View>
        <Pressable onPress={() => void respond(false)} style={styles.btn} accessibilityLabel="Rechazar">
          <LinearGradient colors={['#F87171', '#DC2626']} style={styles.btnFill}>
            <Ionicons name="call" size={22} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
          </LinearGradient>
        </Pressable>
        <Pressable onPress={() => void respond(true)} style={styles.btn} accessibilityLabel="Contestar">
          <LinearGradient colors={['#4ADE80', '#16A34A']} style={styles.btnFill}>
            <Ionicons name="videocam" size={22} color="#fff" />
          </LinearGradient>
        </Pressable>
      </BlurView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, zIndex: 999, elevation: 30 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(25,14,48,0.55)' },
  name: { color: '#fff', fontWeight: '800', fontSize: 15 },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },
  btn: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden' },
  btnFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
