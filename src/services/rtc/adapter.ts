import type { RtcEventMap, RtcJoinOptions, RtcProvider, RtcRole } from '@/types';
import type { TypedEmitter } from '@/utils/emitter';

/**
 * Contrato común que implementa cada proveedor de audio/vídeo (mock, Agora, ZEGOCLOUD).
 * El resto de la app SOLO habla con `rtcService`, nunca con un SDK directamente.
 */
export interface RtcAdapter {
  readonly provider: RtcProvider;
  init(events: TypedEmitter<RtcEventMap>): Promise<void>;
  join(options: RtcJoinOptions): Promise<void>;
  leave(): Promise<void>;
  setRole(role: RtcRole): Promise<void>;
  enableMic(enabled: boolean): Promise<void>;
  enableCamera(enabled: boolean): Promise<void>;
  switchCamera(): Promise<void>;
  /** Filtro de belleza de la cámara: 0 = apagado, 1 suave, 2 medio, 3 fuerte (piel limpia, más luz). */
  setBeauty(level: number): Promise<void>;
  muteRemoteAudio(uid: string, muted: boolean): Promise<void>;
  startScreenShare(): Promise<void>;
  stopScreenShare(): Promise<void>;
  /** Conecta el audio/vídeo con la sala rival durante un PK. */
  startPkRelay(opponentChannelId: string, opponentHostUid: string): Promise<void>;
  stopPkRelay(): Promise<void>;
  /** Recibir vídeo aunque la sala sea solo de voz (p. ej. la cámara del rival en un PK). */
  setReceiveVideo?(on: boolean): Promise<void>;
  /** PK: conectarse también al canal de la sala rival para verla y oírla (sin reenvío entre canales). */
  joinPkWatch?(opponentChannelId: string): Promise<void>;
  leavePkWatch?(): Promise<void>;
  setPkAudio?(on: boolean): Promise<void>;
  /** uid numérico propio (para dibujar el vídeo de la sala rival). */
  getLocalNumericUid?(): number;
  playMusic(url: string, durationSec: number): Promise<void>;
  pauseMusic(): Promise<void>;
  resumeMusic(): Promise<void>;
  stopMusic(): Promise<void>;
  setMusicVolume(volume: number): Promise<void>;
  destroy(): Promise<void>;
  /** Solo en mock: qué usuarios remotos están "hablando" para simular volumen. */
  setSimulatedSpeakers?(uids: string[]): void;
}

/** Convierte el uid numérico del SDK de vuelta al id de usuario de la app. */
export type UidResolver = (numericUid: number) => string;
