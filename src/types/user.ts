export type Gender = 'male' | 'female' | 'other';

export type VipTier = 'none' | 'vip1' | 'vip2' | 'vip3' | 'svip1' | 'svip2' | 'svip3';

export type FrameId = 'none' | 'gold' | 'purple' | 'crown' | 'diamond' | 'flame';

export type EntranceEffectId = 'none' | 'golden-car' | 'purple-dragon' | 'royal-carpet' | 'fireworks';

/** Rol en el equipo oficial de la app (no confundir con el rol dentro de una sala). */
export type TeamRole = 'owner' | 'admin' | 'moderator';

export interface UserProfile {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  bio: string;
  country: string;
  language: string;
  gender: Gender;
  level: number;
  vipTier: VipTier;
  frameId: FrameId;
  /** Marco del recuadro de cámara (multi-cámara). */
  cameraFrameId?: string | null;
  entranceEffectId: EntranceEffectId;
  followers: number;
  following: number;
  coupleUserId: string | null;
  familyId: string | null;
  agencyId: string | null;
  isOnline: boolean;
  createdAt: string;
  /** Equipo oficial: dueño, administración o moderación. null = usuario normal. */
  teamRole?: TeamRole | null;
  /** Insignia "Atención al cliente" (la asigna el dueño). */
  supportBadge?: boolean;
  /** Burbuja de chat equipada (tienda). */
  bubbleId?: string | null;
  /** Insignia que pone el equipo: Oficial, Agencia o CS. */
  officialBadge?: 'oficial' | 'agencia' | 'cs' | null;
  agencyName?: string | null;
  /** Hasta 3 fotos de portada del perfil. */
  coverUrls?: string[];
  /** ID personalizado comprado (4–10 letras o números). */
  displayId?: string | null;
}

export interface PublicUser {
  id: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  vipTier: VipTier;
  frameId: FrameId;
  /** Marco del recuadro de cámara (multi-cámara). */
  cameraFrameId?: string | null;
  country: string;
}

export interface SocialConnection {
  user: PublicUser;
  type: 'follower' | 'following' | 'friend';
  since: string;
}

export interface CoupleRequest {
  id: string;
  from: PublicUser;
  to: PublicUser;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface CoupleInfo {
  partner: PublicUser;
  since: string;
  intimacy: number;
  level: number;
}

export type ReportReason =
  | 'adult_content'
  | 'harassment'
  | 'spam'
  | 'impersonation'
  | 'scam'
  | 'other';

export interface ReportPayload {
  reportedUserId: string;
  reason: ReportReason;
  detail: string;
  roomId?: string;
  messageId?: string;
}

export interface AppSettings {
  autoTranslate: boolean;
  translateTarget: string;
  showGiftEffects: boolean;
  notificationsEnabled: boolean;
  allowDirectMessages: 'everyone' | 'friends' | 'nobody';
  hideOnlineStatus: boolean;
  lowDataMode: boolean;
  /** Filtro de belleza de la cámara: 0 apagado, 1 suave, 2 medio, 3 fuerte. */
  beautyLevel?: number;
}
