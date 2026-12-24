import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarTile, RtcVideoView } from '@/components/room/RtcVideoView';
import { Avatar, showToast } from '@/components/ui';
import { callChannel, endCall, fetchCall, subscribeCall, tickCall, type VideoCall } from '@/services/callService';
import { rtcService } from '@/services/rtcService';
import { fetchPublicUser } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors } from '@/theme/dark';
import type { PublicUser } from '@/types';

const END_TEXT: Record<string, string> = {
  declined: 'Llamada rechazada',
  cancelled: 'Llamada cancelada',
  missed: 'No contestó',
  ended: 'Llamada terminada',
};

const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

/** Pantalla de videollamada privada de pago (quien llama paga por minuto). */
export default function CallScreen() {
  const { id, peer: peerParam } = useLocalSearchParams<{ id: string; peer: string }>();
  const callId = String(id);
  const peerId = String(peerParam);
  const insets = useSafeAreaInsets();
  const me = useApp((s) => s.user);
  const coins = useApp((s) => s.wallet.coins);
  const [call, setCall] = useState<VideoCall | null>(null);
  const [peer, setPeer] = useState<PublicUser | null>(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [joined, setJoined] = useState(false);
  const [now, setNow] = useState(Date.now());
  const closed = useRef(false);
  const callRef = useRef<VideoCall | null>(null);
  callRef.current = call;

  const finish = (status?: string) => {
    if (closed.current) return;
    closed.current = true;
    if (status && END_TEXT[status]) showToast(END_TEXT[status], status === 'ended' ? 'success' : 'info');
    void rtcService.leaveRoom().catch(() => undefined);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const apply = (c: VideoCall | null) => {
    if (!c) return;
    setCall(c);
    if (c.status !== 'ringing' && c.status !== 'active') finish(c.status);
  };

  // Datos de la llamada, del otro usuario y cambios en tiempo real.
  useEffect(() => {
    void fetchCall(callId).then(apply);
    void fetchPublicUser(peerId).then(setPeer);
    return subscribeCall(callId, apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, peerId]);

  // Conexión de audio y vídeo al canal privado de la llamada.
  useEffect(() => {
    if (!me) return undefined;
    let cancelled = false;
    rtcService.registerUsers([peerId, me.id]);
    void (async () => {
      try {
        await rtcService.joinRoom({ roomId: callChannel(callId), userId: me.id, mode: 'multi_camera', asBroadcaster: true });
        if (cancelled) return;
        await rtcService.setMic(true);
        await rtcService.setCamera(true);
        setJoined(true);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'No se pudo conectar la llamada', 'error');
      }
    })();
    return () => {
      cancelled = true;
      const c = callRef.current;
      if (c && (c.status === 'ringing' || c.status === 'active')) void endCall(callId);
      void rtcService.leaveRoom().catch(() => undefined);
    };
  }, [callId, me?.id, peerId]);

  // Reloj, cobro por minuto y comprobación del estado (por si se pierde un aviso en tiempo real).
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const tick = setInterval(() => {
      void tickCall(callId).then(apply).catch(() => undefined);
    }, 15000);
    return () => {
      clearInterval(clock);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  const active = call?.status === 'active';
  const isCaller = call ? call.callerId === me?.id : true;
  const elapsed = active && call?.startedAt ? Math.max(0, Math.floor((now - call.startedAt) / 1000)) : 0;
  const spent = call ? call.minutesBilled * call.pricePerMin : 0;
  const earned = call ? Math.floor(call.minutesBilled * call.pricePerMin * call.calleeShare) : 0;
  const lowCoins = isCaller && active && call && coins < call.pricePerMin;

  const toggleMic = () => {
    const next = !mic;
    setMic(next);
    void rtcService.setMic(next);
  };
  const toggleCam = () => {
    const next = !cam;
    setCam(next);
    void rtcService.setCamera(next);
  };
  const hangUp = () => {
    void endCall(callId).then((c) => finish(c?.status ?? 'ended'));
  };

  return (
    <View style={styles.root}>
      {/* El otro usuario en grande; mientras suena se ve su foto. */}
      {peer && active ? (
        <RtcVideoView user={peer} roomId={callChannel(callId)} isLocal={false} cameraOn style={StyleSheet.absoluteFill} />
      ) : peer ? (
        <AvatarTile user={peer} style={StyleSheet.absoluteFill} />
      ) : null}

      {/* Mi cámara en pequeño. */}
      {me && joined ? (
        <View style={[styles.pip, { top: insets.top + 70 }]}>
          {cam ? <RtcVideoView user={me} roomId={callChannel(callId)} isLocal cameraOn style={StyleSheet.absoluteFill} /> : <AvatarTile user={me} style={StyleSheet.absoluteFill} />}
        </View>
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <BlurView intensity={40} tint="dark" style={styles.topCard}>
          {peer ? <Avatar uri={peer.avatarUrl} size={40} frameId={peer.frameId} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{peer?.displayName ?? '...'}</Text>
            <Text style={styles.sub}>
              {active ? `${fmt(elapsed)}` : isCaller ? 'Llamando…' : 'Conectando…'}
              {call ? ` · ${call.pricePerMin} monedas/min` : ''}
            </Text>
          </View>
          {call && active ? (
            <View style={styles.costPill}>
              <Text style={styles.costText}>{isCaller ? `-${spent} monedas` : `+${earned} diamantes`}</Text>
            </View>
          ) : null}
        </BlurView>
      </View>

      {!active ? (
        <View style={styles.center} pointerEvents="none">
          {peer ? <Avatar uri={peer.avatarUrl} size={110} frameId={peer.frameId} /> : null}
          <Text style={styles.ringing}>{isCaller ? 'Llamando…' : 'Conectando…'}</Text>
          {isCaller && call ? <Text style={styles.hint}>El primer minuto se cobra cuando conteste ({call.pricePerMin} monedas por minuto).</Text> : null}
        </View>
      ) : null}

      {lowCoins ? (
        <View style={styles.warn}>
          <Text style={styles.warnText}>Te quedan pocas monedas: la llamada terminará al acabar este minuto.</Text>
        </View>
      ) : null}

      <View style={[styles.controls, { paddingBottom: insets.bottom + 24 }]}>
        <CtrlButton icon={mic ? 'mic' : 'mic-off'} label={mic ? 'Micrófono' : 'Silenciado'} onPress={toggleMic} off={!mic} />
        <CtrlButton icon={cam ? 'videocam' : 'videocam-off'} label="Cámara" onPress={toggleCam} off={!cam} />
        <CtrlButton icon="camera-reverse" label="Girar" onPress={() => void rtcService.switchCamera()} />
        <Pressable onPress={hangUp} style={styles.hang} accessibilityLabel="Colgar">
          <Ionicons name="call" size={28} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
        </Pressable>
      </View>
    </View>
  );
}

const CtrlButton = ({ icon, label, onPress, off }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; off?: boolean }) => (
  <Pressable onPress={onPress} style={styles.ctrlWrap} accessibilityLabel={label}>
    <BlurView intensity={40} tint="dark" style={[styles.ctrl, off && styles.ctrlOff]}>
      <Ionicons name={icon} size={24} color={off ? '#1a1a1a' : '#fff'} />
    </BlurView>
    <Text style={styles.ctrlLabel}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07040F' },
  pip: { position: 'absolute', right: 14, width: 110, height: 160, borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', backgroundColor: '#111' },
  top: { position: 'absolute', left: 12, right: 12, top: 0 },
  topCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(20,12,40,0.35)' },
  name: { color: '#fff', fontSize: 16, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },
  costPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,200,60,0.2)', borderWidth: 1, borderColor: 'rgba(255,200,60,0.5)' },
  costText: { color: colors.gold, fontWeight: '800', fontSize: 13 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 40, backgroundColor: 'rgba(7,4,15,0.55)' },
  ringing: { color: '#fff', fontSize: 20, fontWeight: '800' },
  hint: { color: 'rgba(255,255,255,0.75)', fontSize: 13, textAlign: 'center' },
  warn: { position: 'absolute', left: 20, right: 20, bottom: 150, padding: 10, borderRadius: 14, backgroundColor: 'rgba(239,68,68,0.25)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.6)' },
  warnText: { color: '#fff', fontSize: 12, textAlign: 'center', fontWeight: '600' },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start', paddingTop: 14 },
  ctrlWrap: { alignItems: 'center', gap: 6 },
  ctrl: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.08)' },
  ctrlOff: { backgroundColor: 'rgba(255,255,255,0.85)' },
  ctrlLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
  hang: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EF4444', shadowColor: '#EF4444', shadowOpacity: 0.6, shadowRadius: 12, elevation: 8 },
});
