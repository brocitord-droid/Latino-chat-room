import type { ConnectionState, RoomMode } from './room';

export type RtcProvider = 'mock' | 'agora' | 'zego';

export type RtcRole = 'broadcaster' | 'audience';

export interface RtcJoinOptions {
  channelId: string;
  uid: string;
  numericUid: number;
  role: RtcRole;
  mode: RoomMode;
  token?: string | null;
}

export interface RtcVolumeInfo {
  uid: string;
  volume: number; // 0..1
}

export interface RtcNetworkStats {
  rttMs: number;
  uplinkLossRate: number;
  downlinkLossRate: number;
  quality: 'excellent' | 'good' | 'poor' | 'bad' | 'unknown';
  sendKbps: number;
  recvKbps: number;
}

export interface RtcEventMap {
  connectionState: ConnectionState;
  volumes: RtcVolumeInfo[];
  remoteJoined: string;
  remoteLeft: string;
  networkStats: RtcNetworkStats;
  error: string;
  musicProgress: { positionSec: number; durationSec: number };
  musicEnded: undefined;
}

export type RtcEventName = keyof RtcEventMap;
