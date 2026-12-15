/* eslint-disable @typescript-eslint/no-explicit-any */
import { env } from '@/config/env';
import type { RtcEventMap, RtcJoinOptions, RtcRole } from '@/types';
import type { TypedEmitter } from '@/utils/emitter';

import type { RtcAdapter } from './adapter';
import { fetchRtcToken } from './tokenService';

/**
 * Adaptador para ZEGOCLOUD Express Engine (zego-express-engine-reactnative).
 * Instalación: `npm i zego-express-engine-reactnative` + development build.
 * Convención de streams: `${roomId}_${userId}_main` (cámara/micro) y `${roomId}_${userId}_screen`.
 */

const SCENARIO_HIGH_QUALITY_CHATROOM = 7;

const loadSdk = (): any => {
  try {
    return require('zego-express-engine-reactnative');
  } catch {
    return {};
  }
};

export const isZegoAvailable = (): boolean => {
  const sdk = loadSdk();
  const Engine = sdk?.default ?? sdk?.ZegoExpressEngine;
  return typeof Engine?.createEngineWithProfile === 'function' && env.zegoAppId > 0;
};

export const zegoStreamId = (roomId: string, userId: string, kind: 'main' | 'screen' = 'main'): string =>
  `${roomId}_${userId}_${kind}`.replace(/[^A-Za-z0-9_-]/g, '');

export class ZegoRtcAdapter implements RtcAdapter {
  readonly provider = 'zego' as const;

  private engine: any = null;
  private mediaPlayer: any = null;
  private events: TypedEmitter<RtcEventMap> | null = null;
  private options: RtcJoinOptions | null = null;
  private publishing = false;
  private pkStreamId: string | null = null;
  private frontCamera = true;
  private remoteStreams = new Set<string>();

  constructor(private readonly getAccessToken: () => string | null) {}

  getEngine(): any {
    return this.engine;
  }

  async init(events: TypedEmitter<RtcEventMap>): Promise<void> {
    const sdk = loadSdk();
    const Engine = sdk.default ?? sdk.ZegoExpressEngine;
    this.events = events;
    this.engine = await Engine.createEngineWithProfile({
      appID: env.zegoAppId,
      appSign: env.zegoAppSign,
      scenario: SCENARIO_HIGH_QUALITY_CHATROOM,
    });

    this.engine.on('roomStateChanged', (_roomID: string, reason: number) => {
      // 0 logining, 1 logined, 2 login failed, 3 reconnecting, 4 reconnected, 5 reconnect failed, 6 kickout, 7 logout
      const map: Record<number, RtcEventMap['connectionState']> = {
        0: 'connecting', 1: 'connected', 2: 'failed', 3: 'reconnecting', 4: 'connected', 5: 'failed', 6: 'disconnected', 7: 'disconnected',
      };
      events.emit('connectionState', map[reason] ?? 'connecting');
    });

    this.engine.on('roomStreamUpdate', (_roomID: string, updateType: number, streamList: { streamID: string; user: { userID: string } }[]) => {
      streamList.forEach((stream) => {
        if (updateType === 0) {
          this.remoteStreams.add(stream.streamID);
          this.engine.startPlayingStream(stream.streamID);
          events.emit('remoteJoined', stream.user.userID);
        } else {
          this.remoteStreams.delete(stream.streamID);
          this.engine.stopPlayingStream(stream.streamID);
          events.emit('remoteLeft', stream.user.userID);
        }
      });
    });

    let localLevel = 0;
    this.engine.on('capturedSoundLevelUpdate', (soundLevel: number) => {
      localLevel = soundLevel;
    });
    this.engine.on('remoteSoundLevelUpdate', (soundLevels: Record<string, number>) => {
      const list = Object.entries(soundLevels).map(([streamID, level]) => ({
        uid: streamID.split('_').slice(1, -1).join('_'),
        volume: Math.min(1, level / 100),
      }));
      if (this.options) list.push({ uid: this.options.uid, volume: this.publishing ? Math.min(1, localLevel / 100) : 0 });
      events.emit('volumes', list);
    });

    this.engine.on('publisherQualityUpdate', (_streamID: string, quality: any) => {
      const levels: RtcEventMap['networkStats']['quality'][] = ['excellent', 'good', 'poor', 'bad', 'unknown'];
      events.emit('networkStats', {
        rttMs: quality?.rtt ?? 0,
        uplinkLossRate: quality?.packetLostRate ?? 0,
        downlinkLossRate: 0,
        quality: levels[quality?.level ?? 4] ?? 'unknown',
        sendKbps: Math.round((quality?.videoKBPS ?? 0) + (quality?.audioKBPS ?? 0)),
        recvKbps: 0,
      });
    });

    this.engine.on('roomStateUpdate', (_roomID: string, _state: number, errorCode: number) => {
      if (errorCode !== 0) events.emit('error', `ZEGO error ${errorCode}`);
    });

    this.engine.startSoundLevelMonitor({ millisecond: 250 });
  }

  async join(options: RtcJoinOptions): Promise<void> {
    if (!this.engine) throw new Error('ZEGO no inicializado');
    this.options = options;
    const token =
      options.token ??
      (await fetchRtcToken(
        env.zegoTokenUrl,
        { channel: options.channelId, uid: options.uid, role: options.role === 'broadcaster' ? 'publisher' : 'subscriber' },
        this.getAccessToken(),
      ));
    this.events?.emit('connectionState', 'connecting');
    await this.engine.loginRoom(
      options.channelId,
      { userID: options.uid, userName: options.uid },
      { isUserStatusNotify: true, ...(token ? { token } : {}) },
    );
    this.engine.muteMicrophone(true);
    this.engine.enableCamera(false);
    if (options.role === 'broadcaster') this.startPublishing();
  }

  async leave(): Promise<void> {
    if (!this.engine || !this.options) return;
    this.stopPublishing();
    this.remoteStreams.forEach((id) => this.engine.stopPlayingStream(id));
    this.remoteStreams.clear();
    await this.engine.logoutRoom(this.options.channelId);
    this.options = null;
  }

  async setRole(role: RtcRole): Promise<void> {
    if (role === 'broadcaster') this.startPublishing();
    else this.stopPublishing();
  }

  async enableMic(enabled: boolean): Promise<void> {
    this.engine?.muteMicrophone(!enabled);
  }

  async enableCamera(enabled: boolean): Promise<void> {
    this.engine?.enableCamera(enabled);
  }

  async setBeauty(_level: number): Promise<void> {
    // ZEGO: el filtro de belleza requiere su módulo Effects (no incluido).
  }

  async switchCamera(): Promise<void> {
    this.frontCamera = !this.frontCamera;
    this.engine?.useFrontCamera(this.frontCamera);
  }

  async muteRemoteAudio(uid: string, muted: boolean): Promise<void> {
    if (!this.options) return;
    this.engine?.mutePlayStreamAudio(zegoStreamId(this.options.channelId, uid), muted);
  }

  async startScreenShare(): Promise<void> {
    if (!this.engine || !this.options) return;
    const source = await this.engine.createScreenCaptureSource?.();
    if (!source) {
      this.events?.emit('error', 'Esta versión de ZEGO no soporta captura de pantalla.');
      return;
    }
    await source.startCapture?.();
    this.engine.setVideoSource?.(3, 0, 1); // ZegoVideoSourceType.ScreenCapture en canal auxiliar
    this.engine.startPublishingStream(zegoStreamId(this.options.channelId, this.options.uid, 'screen'), { roomID: this.options.channelId }, 1);
  }

  async stopScreenShare(): Promise<void> {
    this.engine?.stopPublishingStream(1);
  }

  async startPkRelay(opponentChannelId: string, opponentHostUid: string): Promise<void> {
    // En ZEGO el PK se hace reproduciendo el stream del anfitrión rival entre salas.
    this.pkStreamId = zegoStreamId(opponentChannelId, opponentHostUid);
    this.engine?.startPlayingStream(this.pkStreamId);
  }

  async stopPkRelay(): Promise<void> {
    if (this.pkStreamId) this.engine?.stopPlayingStream(this.pkStreamId);
    this.pkStreamId = null;
  }

  async playMusic(url: string): Promise<void> {
    if (!this.engine) return;
    this.mediaPlayer ??= await this.engine.createMediaPlayer();
    this.mediaPlayer.on?.('mediaPlayerPlayingProgress', (_player: unknown, millisecond: number) =>
      this.events?.emit('musicProgress', { positionSec: millisecond / 1000, durationSec: (this.mediaPlayer.getTotalDuration?.() ?? 0) / 1000 }),
    );
    this.mediaPlayer.on?.('mediaPlayerStateUpdate', (_player: unknown, state: number) => {
      if (state === 3) this.events?.emit('musicEnded', undefined); // PlayEnded
    });
    this.mediaPlayer.enableAux(true);
    await this.mediaPlayer.loadResource(url);
    this.mediaPlayer.start();
  }

  async pauseMusic(): Promise<void> {
    this.mediaPlayer?.pause();
  }

  async resumeMusic(): Promise<void> {
    this.mediaPlayer?.resume();
  }

  async stopMusic(): Promise<void> {
    this.mediaPlayer?.stop();
  }

  async setMusicVolume(volume: number): Promise<void> {
    this.mediaPlayer?.setVolume(Math.round(volume * 100));
  }

  async destroy(): Promise<void> {
    await this.leave();
    if (this.mediaPlayer) this.engine?.destroyMediaPlayer(this.mediaPlayer);
    const sdk = loadSdk();
    const Engine = sdk.default ?? sdk.ZegoExpressEngine;
    await Engine?.destroyEngine?.();
    this.engine = null;
  }

  private startPublishing(): void {
    if (!this.options || this.publishing) return;
    this.engine?.startPublishingStream(zegoStreamId(this.options.channelId, this.options.uid));
    this.publishing = true;
  }

  private stopPublishing(): void {
    if (!this.publishing) return;
    this.engine?.stopPublishingStream();
    this.publishing = false;
  }
}
