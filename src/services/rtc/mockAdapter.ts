import type { RtcEventMap, RtcJoinOptions, RtcRole } from '@/types';
import type { TypedEmitter } from '@/utils/emitter';

import type { RtcAdapter } from './adapter';

/**
 * Motor RTC simulado: no envía audio real, pero emite exactamente los mismos eventos
 * que los SDKs reales (estado de conexión, volúmenes, estadísticas, música),
 * para probar asientos, anillos de voz, micrófono, cámara y PK sin claves.
 */
export class MockRtcAdapter implements RtcAdapter {
  readonly provider = 'mock' as const;

  private events: TypedEmitter<RtcEventMap> | null = null;
  private options: RtcJoinOptions | null = null;
  private micOn = false;
  private role: RtcRole = 'audience';
  private speakers: string[] = [];
  private volumeTimer: ReturnType<typeof setInterval> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicPosition = 0;
  private musicDuration = 0;
  private musicPlaying = false;
  private talkState = new Map<string, number>();

  async init(events: TypedEmitter<RtcEventMap>): Promise<void> {
    this.events = events;
  }

  async join(options: RtcJoinOptions): Promise<void> {
    this.options = options;
    this.role = options.role;
    this.events?.emit('connectionState', 'connecting');
    await wait(450);
    this.events?.emit('connectionState', 'connected');
    this.startLoops();
  }

  async leave(): Promise<void> {
    this.stopLoops();
    await this.stopMusic();
    this.options = null;
    this.micOn = false;
    this.events?.emit('connectionState', 'disconnected');
  }

  async setRole(role: RtcRole): Promise<void> {
    this.role = role;
    if (role === 'audience') this.micOn = false;
  }

  async enableMic(enabled: boolean): Promise<void> {
    this.micOn = enabled && this.role === 'broadcaster';
  }

  async enableCamera(_enabled: boolean): Promise<void> {
    // La vista local real se muestra con expo-camera en RtcVideoView.
  }

  async switchCamera(): Promise<void> {}

  async setBeauty(_level: number): Promise<void> {}

  async muteRemoteAudio(_uid: string, _muted: boolean): Promise<void> {}

  async startScreenShare(): Promise<void> {
    await wait(200);
  }

  async stopScreenShare(): Promise<void> {}

  async startPkRelay(_opponentChannelId: string, _opponentHostUid: string): Promise<void> {
    await wait(300);
  }

  async stopPkRelay(): Promise<void> {}

  async playMusic(_url: string, durationSec: number): Promise<void> {
    this.musicPosition = 0;
    this.musicDuration = durationSec;
    this.musicPlaying = true;
    this.startMusicTimer();
  }

  async pauseMusic(): Promise<void> {
    this.musicPlaying = false;
  }

  async resumeMusic(): Promise<void> {
    this.musicPlaying = true;
    if (!this.musicTimer) this.startMusicTimer();
  }

  async stopMusic(): Promise<void> {
    this.musicPlaying = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  async setMusicVolume(_volume: number): Promise<void> {}

  async destroy(): Promise<void> {
    await this.leave();
    this.events = null;
  }

  setSimulatedSpeakers(uids: string[]): void {
    this.speakers = uids;
  }

  /** Simula una caída de red y reconexión (usado desde Diagnóstico). */
  async simulateReconnect(): Promise<void> {
    this.events?.emit('connectionState', 'reconnecting');
    await wait(1800);
    this.events?.emit('connectionState', this.options ? 'connected' : 'disconnected');
  }

  private startLoops(): void {
    this.stopLoops();
    this.volumeTimer = setInterval(() => {
      if (!this.events || !this.options) return;
      const volumes = this.speakers.map((uid) => {
        // Cada usuario remoto alterna turnos de habla de forma natural.
        let remaining = this.talkState.get(uid) ?? 0;
        if (remaining <= 0 && Math.random() < 0.08) remaining = 6 + Math.floor(Math.random() * 14);
        if (remaining > 0) remaining -= 1;
        this.talkState.set(uid, remaining);
        return { uid, volume: remaining > 0 ? 0.35 + Math.random() * 0.65 : 0 };
      });
      if (this.options) {
        volumes.push({ uid: this.options.uid, volume: this.micOn ? 0.25 + Math.random() * 0.75 * (Math.random() > 0.3 ? 1 : 0) : 0 });
      }
      this.events.emit('volumes', volumes);
    }, 250);

    this.statsTimer = setInterval(() => {
      const rttMs = 35 + Math.round(Math.random() * 90);
      const loss = Math.random() * 0.03;
      this.events?.emit('networkStats', {
        rttMs,
        uplinkLossRate: loss,
        downlinkLossRate: loss / 2,
        quality: rttMs < 60 ? 'excellent' : rttMs < 100 ? 'good' : 'poor',
        sendKbps: this.micOn ? 48 + Math.round(Math.random() * 20) : 2,
        recvKbps: 60 + Math.round(Math.random() * 200),
      });
    }, 2000);
  }

  private stopLoops(): void {
    if (this.volumeTimer) clearInterval(this.volumeTimer);
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.volumeTimer = null;
    this.statsTimer = null;
    this.talkState.clear();
  }

  private startMusicTimer(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = setInterval(() => {
      if (!this.musicPlaying) return;
      this.musicPosition += 1;
      this.events?.emit('musicProgress', { positionSec: this.musicPosition, durationSec: this.musicDuration });
      if (this.musicPosition >= this.musicDuration) {
        this.musicPlaying = false;
        if (this.musicTimer) clearInterval(this.musicTimer);
        this.musicTimer = null;
        this.events?.emit('musicEnded', undefined);
      }
    }, 1000);
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
