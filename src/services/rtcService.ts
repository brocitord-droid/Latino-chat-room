import { env } from '@/config/env';
import type {
  ConnectionState,
  RoomMode,
  RtcEventMap,
  RtcEventName,
  RtcNetworkStats,
  RtcProvider,
  RtcRole,
} from '@/types';
import { toNumericUid } from '@/utils';
import { TypedEmitter } from '@/utils/emitter';

import type { RtcAdapter } from './rtc/adapter';
import { AgoraRtcAdapter, isAgoraAvailable } from './rtc/agoraAdapter';
import { MockRtcAdapter } from './rtc/mockAdapter';
import { isZegoAvailable, ZegoRtcAdapter } from './rtc/zegoAdapter';
import { supabase } from './supabase';

export interface RtcLocalState {
  provider: RtcProvider;
  joinedChannel: string | null;
  role: RtcRole;
  micOn: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  connectionState: ConnectionState;
  stats: RtcNetworkStats | null;
  fallbackReason: string | null;
}

/**
 * Servicio único de audio/vídeo en tiempo real.
 * - Elige el proveedor según EXPO_PUBLIC_RTC_PROVIDER (mock | agora | zego).
 * - Si el SDK no está instalado o faltan claves, cae a mock y lo indica en `fallbackReason`.
 * - Toda la UI usa este servicio; cambiar de proveedor no requiere tocar pantallas.
 */
class RtcService {
  private adapter: RtcAdapter;
  private events = new TypedEmitter<RtcEventMap>();
  private stateListeners = new Set<(state: RtcLocalState) => void>();
  private uidMap = new Map<number, string>();
  private initialized = false;
  private currentUserId: string | null = null;

  private state: RtcLocalState;

  constructor() {
    const { adapter, fallbackReason } = this.createAdapter(env.rtcProvider);
    this.adapter = adapter;
    this.state = {
      provider: adapter.provider,
      joinedChannel: null,
      role: 'audience',
      micOn: false,
      cameraOn: false,
      screenSharing: false,
      connectionState: 'disconnected',
      stats: null,
      fallbackReason,
    };
    this.events.on('connectionState', (connectionState) => this.patch({ connectionState }));
    this.events.on('networkStats', (stats) => this.patch({ stats }));
  }

  // ---------- Estado ----------

  getState(): RtcLocalState {
    return this.state;
  }

  subscribeState(listener: (state: RtcLocalState) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  on<K extends RtcEventName>(event: K, listener: (payload: RtcEventMap[K]) => void): () => void {
    return this.events.on(event, listener);
  }

  get provider(): RtcProvider {
    return this.adapter.provider;
  }

  /** Motor nativo subyacente (solo Agora/ZEGO) para las vistas de vídeo. */
  getNativeEngine(): unknown {
    if (this.adapter instanceof AgoraRtcAdapter || this.adapter instanceof ZegoRtcAdapter) {
      return this.adapter.getEngine();
    }
    return null;
  }

  numericUidFor(userId: string): number {
    const numeric = toNumericUid(userId);
    this.uidMap.set(numeric, userId);
    return numeric;
  }

  /** Registra usuarios conocidos para traducir uid numérico → id de app. */
  registerUsers(userIds: string[]): void {
    userIds.forEach((id) => this.numericUidFor(id));
  }

  // ---------- Ciclo de vida ----------

  async joinRoom(params: { roomId: string; userId: string; mode: RoomMode; asBroadcaster: boolean }): Promise<void> {
    await this.ensureInit();
    if (this.state.joinedChannel && this.state.joinedChannel !== params.roomId) {
      await this.leaveRoom();
    }
    this.currentUserId = params.userId;
    const role: RtcRole = params.asBroadcaster ? 'broadcaster' : 'audience';
    try {
      await this.adapter.join({
        channelId: params.roomId,
        uid: params.userId,
        numericUid: this.numericUidFor(params.userId),
        role,
        mode: params.mode,
      });
      this.patch({ joinedChannel: params.roomId, role });
    } catch (error) {
      this.patch({ connectionState: 'failed' });
      this.events.emit('error', error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  async leaveRoom(): Promise<void> {
    if (!this.state.joinedChannel) return;
    await this.adapter.leave();
    this.patch({ joinedChannel: null, micOn: false, cameraOn: false, screenSharing: false, role: 'audience', connectionState: 'disconnected' });
  }

  async setBroadcaster(isBroadcaster: boolean): Promise<void> {
    const role: RtcRole = isBroadcaster ? 'broadcaster' : 'audience';
    await this.adapter.setRole(role);
    if (!isBroadcaster) {
      await this.adapter.enableMic(false);
      await this.adapter.enableCamera(false);
      this.patch({ role, micOn: false, cameraOn: false });
    } else {
      this.patch({ role });
    }
  }

  async setMic(enabled: boolean): Promise<void> {
    if (enabled && this.state.role !== 'broadcaster') await this.setBroadcaster(true);
    await this.adapter.enableMic(enabled);
    this.patch({ micOn: enabled });
  }

  async setCamera(enabled: boolean): Promise<void> {
    if (enabled && this.state.role !== 'broadcaster') await this.setBroadcaster(true);
    await this.adapter.enableCamera(enabled);
    // Al encender la cámara se aplica el filtro de belleza elegido (por defecto, piel limpia "medio").
    if (enabled) await this.adapter.setBeauty(this.beautyLevel).catch(() => undefined);
    this.patch({ cameraOn: enabled });
  }

  private beautyLevel = 2;
  /** Filtro de belleza (0–3). Se guarda y se vuelve a aplicar al encender la cámara. */
  async setBeauty(level: number): Promise<void> {
    this.beautyLevel = level;
    await this.adapter.setBeauty(level);
  }
  getBeauty(): number {
    return this.beautyLevel;
  }

  async switchCamera(): Promise<void> {
    await this.adapter.switchCamera();
  }

  async muteRemote(userId: string, muted: boolean): Promise<void> {
    const uid = this.adapter.provider === 'agora' ? String(this.numericUidFor(userId)) : userId;
    await this.adapter.muteRemoteAudio(uid, muted);
  }

  async startScreenShare(): Promise<void> {
    await this.adapter.startScreenShare();
    this.patch({ screenSharing: true });
  }

  async stopScreenShare(): Promise<void> {
    await this.adapter.stopScreenShare();
    this.patch({ screenSharing: false });
  }

  async startPk(opponentRoomId: string, opponentHostId: string): Promise<void> {
    await this.adapter.startPkRelay(opponentRoomId, opponentHostId);
  }

  async joinPkWatch(opponentRoomId: string): Promise<void> {
    await this.adapter.joinPkWatch?.(opponentRoomId);
  }

  async leavePkWatch(): Promise<void> {
    await this.adapter.leavePkWatch?.();
  }

  async setPkAudio(on: boolean): Promise<void> {
    await this.adapter.setPkAudio?.(on);
  }

  localNumericUid(): number {
    return this.adapter.getLocalNumericUid?.() ?? 0;
  }

  async setReceiveVideo(on: boolean): Promise<void> {
    await this.adapter.setReceiveVideo?.(on);
  }

  async stopPk(): Promise<void> {
    await this.adapter.stopPkRelay();
  }

  // ---------- Música / DJ ----------

  playMusic(url: string, durationSec: number): Promise<void> {
    return this.adapter.playMusic(url, durationSec);
  }

  pauseMusic(): Promise<void> {
    return this.adapter.pauseMusic();
  }

  resumeMusic(): Promise<void> {
    return this.adapter.resumeMusic();
  }

  stopMusic(): Promise<void> {
    return this.adapter.stopMusic();
  }

  setMusicVolume(volume: number): Promise<void> {
    return this.adapter.setMusicVolume(volume);
  }

  // ---------- Solo mock ----------

  setSimulatedSpeakers(userIds: string[]): void {
    this.adapter.setSimulatedSpeakers?.(userIds.filter((id) => id !== this.currentUserId));
  }

  async simulateReconnect(): Promise<void> {
    if (this.adapter instanceof MockRtcAdapter) {
      await this.adapter.simulateReconnect();
    }
  }

  // ---------- Internos ----------

  private async ensureInit(): Promise<void> {
    if (this.initialized) return;
    try {
      await this.adapter.init(this.events);
    } catch (error) {
      console.warn('[rtc] fallo al iniciar el proveedor real, usando mock', error);
      this.adapter = new MockRtcAdapter();
      await this.adapter.init(this.events);
      this.patch({ provider: 'mock', fallbackReason: 'El SDK real falló al iniciar; se activó el modo mock.' });
    }
    this.initialized = true;
  }

  private createAdapter(requested: RtcProvider): { adapter: RtcAdapter; fallbackReason: string | null } {
    supabase?.auth.onAuthStateChange((_event, session) => {
      cachedAccessToken = session?.access_token ?? null;
    });
    const getAccessToken = (): string | null => cachedAccessToken;
    if (requested === 'agora') {
      if (isAgoraAvailable()) {
        return { adapter: new AgoraRtcAdapter((n) => this.uidMap.get(n) ?? String(n), getAccessToken), fallbackReason: null };
      }
      return { adapter: new MockRtcAdapter(), fallbackReason: 'Agora no está instalado o falta EXPO_PUBLIC_AGORA_APP_ID.' };
    }
    if (requested === 'zego') {
      if (isZegoAvailable()) {
        return { adapter: new ZegoRtcAdapter(getAccessToken), fallbackReason: null };
      }
      return { adapter: new MockRtcAdapter(), fallbackReason: 'ZEGOCLOUD no está instalado o faltan EXPO_PUBLIC_ZEGO_APP_ID / APP_SIGN.' };
    }
    return { adapter: new MockRtcAdapter(), fallbackReason: null };
  }

  private patch(partial: Partial<RtcLocalState>): void {
    this.state = { ...this.state, ...partial };
    this.stateListeners.forEach((listener) => listener(this.state));
  }
}

let cachedAccessToken: string | null = null;

export const rtcService = new RtcService();
