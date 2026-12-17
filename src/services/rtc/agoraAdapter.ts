/* eslint-disable @typescript-eslint/no-explicit-any */
import { env } from '@/config/env';
import type { ConnectionState, RtcEventMap, RtcJoinOptions, RtcRole } from '@/types';
import type { TypedEmitter } from '@/utils/emitter';

import type { RtcAdapter, UidResolver } from './adapter';
import { fetchRtcToken } from './tokenService';

/**
 * Adaptador para Agora RTC (react-native-agora v4.x).
 * Instalación: `npx expo install react-native-agora` + development build (no funciona en Expo Go).
 * Si el paquete no está instalado, metro.config.js lo resuelve como módulo vacío
 * y `isAgoraAvailable()` devuelve false → rtcService cae a modo mock.
 */

// Constantes numéricas del SDK (evita depender de los enums cuando el paquete no existe).
const CHANNEL_PROFILE_LIVE_BROADCASTING = 1;
const CLIENT_ROLE_BROADCASTER = 1;
const CLIENT_ROLE_AUDIENCE = 2;
const AUDIO_SCENARIO_CHATROOM = 5;

const CONNECTION_STATES: Record<number, ConnectionState> = {
  1: 'disconnected',
  2: 'connecting',
  3: 'connected',
  4: 'reconnecting',
  5: 'failed',
};

const QUALITY: Record<number, RtcEventMap['networkStats']['quality']> = {
  0: 'unknown',
  1: 'excellent',
  2: 'good',
  3: 'poor',
  4: 'poor',
  5: 'bad',
  6: 'bad',
};

const loadSdk = (): any => {
  try {
    return require('react-native-agora');
  } catch {
    return {};
  }
};

export const isAgoraAvailable = (): boolean => {
  const sdk = loadSdk();
  return typeof sdk?.createAgoraRtcEngine === 'function' && env.agoraAppId.length > 0;
};

export class AgoraRtcAdapter implements RtcAdapter {
  readonly provider = 'agora' as const;

  private engine: any = null;
  private events: TypedEmitter<RtcEventMap> | null = null;
  private options: RtcJoinOptions | null = null;
  private localUidNumeric = 0;
  private lastStats: RtcEventMap['networkStats'] = {
    rttMs: 0, uplinkLossRate: 0, downlinkLossRate: 0, quality: 'unknown', sendKbps: 0, recvKbps: 0,
  };

  constructor(private readonly resolveUid: UidResolver, private readonly getAccessToken: () => string | null) {}

  /** Expone el motor para RtcVideoView (RtcSurfaceView usa el motor global). */
  getEngine(): any {
    return this.engine;
  }

  async init(events: TypedEmitter<RtcEventMap>): Promise<void> {
    const sdk = loadSdk();
    this.events = events;
    this.engine = sdk.createAgoraRtcEngine();
    this.engine.initialize({
      appId: env.agoraAppId,
      channelProfile: CHANNEL_PROFILE_LIVE_BROADCASTING,
      audioScenario: AUDIO_SCENARIO_CHATROOM,
    });
    this.engine.registerEventHandler({
      onJoinChannelSuccess: () => events.emit('connectionState', 'connected'),
      onConnectionStateChanged: (_c: unknown, state: number) =>
        events.emit('connectionState', CONNECTION_STATES[state] ?? 'connecting'),
      onUserJoined: (_c: unknown, remoteUid: number) => events.emit('remoteJoined', this.resolveUid(remoteUid)),
      onUserOffline: (_c: unknown, remoteUid: number) => events.emit('remoteLeft', this.resolveUid(remoteUid)),
      onAudioVolumeIndication: (_c: unknown, speakers: { uid: number; volume: number }[]) => {
        events.emit(
          'volumes',
          speakers.map((s) => ({
            uid: s.uid === 0 ? (this.options?.uid ?? '') : this.resolveUid(s.uid),
            volume: Math.min(1, (s.volume ?? 0) / 255),
          })),
        );
      },
      onRtcStats: (_c: unknown, stats: any) => {
        this.lastStats = {
          ...this.lastStats,
          rttMs: stats?.lastmileDelay ?? stats?.gatewayRtt ?? 0,
          sendKbps: stats?.txKBitRate ?? 0,
          recvKbps: stats?.rxKBitRate ?? 0,
          uplinkLossRate: (stats?.txPacketLossRate ?? 0) / 100,
          downlinkLossRate: (stats?.rxPacketLossRate ?? 0) / 100,
        };
        events.emit('networkStats', this.lastStats);
      },
      onNetworkQuality: (_c: unknown, remoteUid: number, txQuality: number) => {
        if (remoteUid === 0) {
          this.lastStats = { ...this.lastStats, quality: QUALITY[txQuality] ?? 'unknown' };
        }
      },
      onAudioMixingPositionChanged: (positionMs: number) =>
        events.emit('musicProgress', { positionSec: positionMs / 1000, durationSec: this.engine?.getAudioMixingDuration?.() / 1000 || 0 }),
      onAudioMixingFinished: () => events.emit('musicEnded', undefined),
      onError: (err: number, msg: string) => events.emit('error', `Agora ${err}: ${msg}`),
    });
    this.engine.enableAudio();
    this.engine.enableAudioVolumeIndication(250, 3, true);
  }

  async join(options: RtcJoinOptions): Promise<void> {
    if (!this.engine) throw new Error('Agora no inicializado');
    this.options = options;
    this.localUidNumeric = options.numericUid;
    if (options.mode !== 'multi_audio') {
      this.engine.enableVideo();
    }
    const token =
      options.token ??
      (await fetchRtcToken(
        env.agoraTokenUrl,
        { channel: options.channelId, uid: options.numericUid, role: options.role === 'broadcaster' ? 'publisher' : 'subscriber' },
        this.getAccessToken(),
      )) ??
      '';
    this.events?.emit('connectionState', 'connecting');
    this.engine.joinChannel(token, options.channelId, options.numericUid, {
      clientRoleType: options.role === 'broadcaster' ? CLIENT_ROLE_BROADCASTER : CLIENT_ROLE_AUDIENCE,
      publishMicrophoneTrack: false,
      publishCameraTrack: false,
      autoSubscribeAudio: true,
      autoSubscribeVideo: options.mode !== 'multi_audio',
    });
  }

  async leave(): Promise<void> {
    this.engine?.leaveChannel();
    this.engine?.stopPreview?.();
    this.options = null;
  }

  async setRole(role: RtcRole): Promise<void> {
    if (!this.engine) return;
    // Al subir a un asiento se pide un token de emisor: así la cámara y el micrófono de los invitados
    // también se publican cuando el proyecto de Agora exige permisos de emisión.
    // El cambio de rol es inmediato (antes se esperaba el token y la cámara tardaba en salir).
    this.engine.setClientRole(role === 'broadcaster' ? CLIENT_ROLE_BROADCASTER : CLIENT_ROLE_AUDIENCE);
    if (role === 'broadcaster' && this.options && !this.options.token && this.options.role !== 'broadcaster') {
      const opts = this.options;
      this.options = { ...opts, role: 'broadcaster' };
      void fetchRtcToken(env.agoraTokenUrl, { channel: opts.channelId, uid: opts.numericUid, role: 'publisher' }, this.getAccessToken())
        .then((token) => {
          if (token && this.engine) this.engine.renewToken(token);
        })
        .catch(() => undefined);
    }
  }

  async enableMic(enabled: boolean): Promise<void> {
    this.engine?.enableLocalAudio(enabled);
    this.engine?.muteLocalAudioStream(!enabled);
    this.engine?.updateChannelMediaOptions({ publishMicrophoneTrack: enabled });
  }

  async enableCamera(enabled: boolean): Promise<void> {
    if (!this.engine) return;
    if (enabled) {
      this.engine.enableVideo();
      this.engine.startPreview();
    } else {
      this.engine.stopPreview();
    }
    this.engine.enableLocalVideo(enabled);
    this.engine.updateChannelMediaOptions({ publishCameraTrack: enabled, autoSubscribeVideo: true });
  }

  async switchCamera(): Promise<void> {
    this.engine?.switchCamera();
  }

  /** Belleza nativa de Agora: suaviza la piel, aclara un poco y mejora la luz baja. */
  async setBeauty(level: number): Promise<void> {
    if (!this.engine) return;
    const on = level > 0;
    const k = Math.min(3, Math.max(0, level)) / 3;
    try {
      this.engine.setBeautyEffectOptions?.(on, {
        lighteningContrastLevel: 1,
        lighteningLevel: 0.25 + 0.35 * k,
        smoothnessLevel: 0.35 + 0.55 * k,
        rednessLevel: 0.05 + 0.15 * k,
        sharpnessLevel: 0.25,
      });
      this.engine.setLowlightEnhanceOptions?.(on, { mode: 0, level: 0 });
      this.engine.setVideoDenoiserOptions?.(on, { mode: 0, level: 0 });
    } catch {
      // Si el teléfono no admite la extensión de belleza, la cámara sigue normal.
    }
  }

  async muteRemoteAudio(uid: string, muted: boolean): Promise<void> {
    const numeric = Number(uid);
    if (Number.isFinite(numeric)) this.engine?.muteRemoteAudioStream(numeric, muted);
  }

  async startScreenShare(): Promise<void> {
    if (!this.engine) return;
    this.engine.startScreenCapture({ captureAudio: true, captureVideo: true });
    this.engine.updateChannelMediaOptions({ publishScreenCaptureVideo: true, publishScreenCaptureAudio: true, publishCameraTrack: false });
  }

  async stopScreenShare(): Promise<void> {
    this.engine?.stopScreenCapture();
    this.engine?.updateChannelMediaOptions({ publishScreenCaptureVideo: false, publishScreenCaptureAudio: false });
  }

  async startPkRelay(opponentChannelId: string, _opponentHostUid: string): Promise<void> {
    if (!this.engine || !this.options) return;
    const access = this.getAccessToken();
    const [destToken, srcToken] = await Promise.all([
      fetchRtcToken(env.agoraTokenUrl, { channel: opponentChannelId, uid: this.localUidNumeric, role: 'publisher' }, access),
      // Agora pide que el canal de origen use un token creado con uid 0 (no el token propio del anfitrión).
      fetchRtcToken(env.agoraTokenUrl, { channel: this.options.channelId, uid: 0, role: 'publisher' }, access),
    ]);
    if (!this.engine || !this.options) return;
    this.engine.startOrUpdateChannelMediaRelay({
      srcInfo: { channelName: this.options.channelId, uid: 0, token: srcToken ?? '' },
      destInfos: [{ channelName: opponentChannelId, uid: this.localUidNumeric, token: destToken ?? '' }],
      destCount: 1,
    });
  }

  private pkConn: { channelId: string; localUid: number } | null = null;

  getLocalNumericUid(): number {
    return this.localUidNumeric;
  }

  async joinPkWatch(opponentChannelId: string): Promise<void> {
    if (!this.engine || !this.options) return;
    if (this.pkConn?.channelId === opponentChannelId) return;
    if (this.pkConn) await this.leavePkWatch();
    const conn = { channelId: opponentChannelId, localUid: this.localUidNumeric };
    this.pkConn = conn;
    const token = await fetchRtcToken(env.agoraTokenUrl, { channel: opponentChannelId, uid: this.localUidNumeric, role: 'subscriber' }, this.getAccessToken());
    if (!this.engine || this.pkConn !== conn) return;
    this.engine.enableVideo();
    this.engine.joinChannelEx(token ?? '', conn, {
      clientRoleType: CLIENT_ROLE_AUDIENCE,
      channelProfile: CHANNEL_PROFILE_LIVE_BROADCASTING,
      autoSubscribeAudio: true,
      autoSubscribeVideo: true,
      publishMicrophoneTrack: false,
      publishCameraTrack: false,
    });
    // La voz del rival empieza apagada; se enciende cuando los dos anfitriones aceptan hablar.
    this.engine.muteAllRemoteAudioStreamsEx(true, conn);
  }

  async setPkAudio(on: boolean): Promise<void> {
    if (!this.engine || !this.pkConn) return;
    this.engine.muteAllRemoteAudioStreamsEx(!on, this.pkConn);
  }

  async leavePkWatch(): Promise<void> {
    const conn = this.pkConn;
    this.pkConn = null;
    if (this.engine && conn) this.engine.leaveChannelEx(conn);
  }

  async setReceiveVideo(on: boolean): Promise<void> {
    if (!this.engine) return;
    if (on) this.engine.enableVideo();
    this.engine.updateChannelMediaOptions({ autoSubscribeVideo: on || this.options?.mode !== 'multi_audio' });
  }

  async stopPkRelay(): Promise<void> {
    this.engine?.stopChannelMediaRelay();
  }

  async playMusic(url: string): Promise<void> {
    this.engine?.startAudioMixing(url, false, 1, 0);
  }

  async pauseMusic(): Promise<void> {
    this.engine?.pauseAudioMixing();
  }

  async resumeMusic(): Promise<void> {
    this.engine?.resumeAudioMixing();
  }

  async stopMusic(): Promise<void> {
    this.engine?.stopAudioMixing();
  }

  async setMusicVolume(volume: number): Promise<void> {
    this.engine?.adjustAudioMixingVolume(Math.round(volume * 100));
  }

  async destroy(): Promise<void> {
    await this.leave();
    this.engine?.unregisterEventHandler?.({});
    this.engine?.release();
    this.engine = null;
  }
}
