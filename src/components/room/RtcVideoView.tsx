/* eslint-disable @typescript-eslint/no-explicit-any */
import { CameraView } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, type StyleProp, type ViewStyle, Platform } from 'react-native';

import { env } from '@/config/env';
import { rtcService } from '@/services/rtcService';
import { zegoStreamId } from '@/services/rtc/zegoAdapter';
import { colors, gradients } from '@/theme/dark';
import type { PublicUser } from '@/types';

interface RtcVideoViewProps {
  user: PublicUser;
  roomId: string;
  isLocal: boolean;
  cameraOn: boolean;
  style?: StyleProp<ViewStyle>;
  facing?: 'front' | 'back';
  /** Recuadro pequeño encima de otro vídeo (invitados del live vertical). */
  overlay?: boolean;
  /** Vídeo que llega por la conexión al canal de la sala rival (PK). */
  exChannelId?: string | null;
}

/**
 * Vista de vídeo independiente del proveedor:
 * - Agora: RtcSurfaceView (react-native-agora).
 * - ZEGOCLOUD: ZegoTextureView + startPreview/startPlayingStream.
 * - Mock: cámara local real con expo-camera y "vídeo" animado para remotos.
 */
export const RtcVideoView = ({ user, roomId, isLocal, cameraOn, style, facing = 'front', overlay = false, exChannelId = null }: RtcVideoViewProps) => {
  if (!cameraOn) return <AvatarTile user={user} style={style} />;

  if (rtcService.provider === 'agora') return <AgoraVideo user={user} isLocal={isLocal} style={style} overlay={overlay} exChannelId={exChannelId} />;
  if (rtcService.provider === 'zego') return <ZegoVideo user={user} roomId={roomId} isLocal={isLocal} style={style} />;

  if (isLocal && !env.webPreview) {
    return (
      <View style={[styles.fill, style]}>
        <CameraView style={StyleSheet.absoluteFill} facing={facing} mirror={facing === 'front'} />
      </View>
    );
  }
  return <MockRemoteVideo user={user} style={style} />;
};

const AgoraVideo = ({ user, isLocal, style, overlay, exChannelId }: { user: PublicUser; isLocal: boolean; style?: StyleProp<ViewStyle>; overlay?: boolean; exChannelId?: string | null }) => {
  let RtcSurfaceView: any = null;
  try {
    // SurfaceView en Android e iOS (el TextureView cerraba la app en algunos teléfonos al encender la cámara).
    RtcSurfaceView = require('react-native-agora').RtcSurfaceView;
  } catch {
    RtcSurfaceView = null;
  }
  // Se monta un instante después: al cambiar de asiento, el recuadro viejo termina de soltar el vídeo
  // antes de que el nuevo lo tome (si no, el vídeo quedaba negro o atrasado).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 250);
    return () => clearTimeout(t);
  }, []);
  if (!RtcSurfaceView) return <AvatarTile user={user} style={style} />;
  if (!ready) return <View style={[styles.fill, style, { backgroundColor: '#000' }]} />;
  return (
    <RtcSurfaceView
      key={`${user.id}-${isLocal ? 'l' : 'r'}-${exChannelId ?? ''}`}
      style={[styles.fill, style]}
      canvas={{ uid: isLocal ? 0 : rtcService.numericUidFor(user.id), renderMode: 1 }}
      zOrderMediaOverlay={overlay || (Platform.OS !== 'android' && !isLocal)}
      {...(exChannelId && !isLocal ? { connection: { channelId: exChannelId, localUid: rtcService.localNumericUid() } } : {})}
    />
  );
};

const ZegoVideo = ({ user, roomId, isLocal, style }: { user: PublicUser; roomId: string; isLocal: boolean; style?: StyleProp<ViewStyle> }) => {
  const ref = useRef<any>(null);
  let ZegoTextureView: any = null;
  try {
    ZegoTextureView = require('zego-express-engine-reactnative').ZegoTextureView;
  } catch {
    ZegoTextureView = null;
  }

  useEffect(() => {
    const engine = rtcService.getNativeEngine() as any;
    if (!engine || !ref.current) return undefined;
    const { findNodeHandle } = require('react-native') as { findNodeHandle?: (r: unknown) => number | null };
    const reactTag = findNodeHandle ? findNodeHandle(ref.current) : ref.current;
    const view = { reactTag, viewMode: 1, backgroundColor: 0 };
    const streamId = zegoStreamId(roomId, user.id);
    if (isLocal) engine.startPreview(view);
    else engine.startPlayingStream(streamId, view);
    return () => {
      if (isLocal) engine.stopPreview();
    };
  }, [isLocal, roomId, user.id]);

  if (!ZegoTextureView) return <AvatarTile user={user} style={style} />;
  return <ZegoTextureView ref={ref} style={[styles.fill, style]} />;
};

/** Simula vídeo remoto con un degradado animado (modo mock). */
const MockRemoteVideo = ({ user, style }: { user: PublicUser; style?: StyleProp<ViewStyle> }) => {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 3000, useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 3000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  return (
    <View style={[styles.fill, styles.center, style]}>
      <Image source={{ uri: user.avatarUrl }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} blurRadius={2} />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: 0.45, transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] },
        ]}
      >
        <LinearGradient colors={['rgba(139,92,246,0.6)', 'transparent', 'rgba(245,197,66,0.4)']} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View style={styles.liveDot}>
        <Text style={styles.liveText}>● CAM</Text>
      </View>
    </View>
  );
};

export const AvatarTile = ({ user, style }: { user: PublicUser; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.fill, styles.center, style]}>
    <LinearGradient colors={gradients.card} style={StyleSheet.absoluteFill} />
    <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
  </View>
);

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden', backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: colors.gold },
  liveDot: { position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  liveText: { color: colors.danger, fontSize: 9, fontWeight: '800' },
});
