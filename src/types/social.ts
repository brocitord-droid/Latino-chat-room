import type { PublicUser } from './user';

export interface Moment {
  id: string;
  author: PublicUser;
  text: string;
  imageUrl: string | null;
  likes: number;
  likedByMe: boolean;
  comments: MomentComment[];
  createdAt: string;
}

export interface MomentComment {
  id: string;
  author: PublicUser;
  text: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  peer: PublicUser;
  lastMessage: string;
  lastMessageAt: string;
  unread: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export interface Family {
  id: string;
  name: string;
  badge: string;
  description: string;
  leader: PublicUser;
  memberCount: number;
  maxMembers: number;
  level: number;
  weeklyContribution: number;
  /** Foto de la familia (null = se muestra la insignia emoji). */
  photoUrl: string | null;
  /** Veces que se ha cambiado el nombre. El primer cambio es gratis; los siguientes se pagan. */
  nameChanges: number;
}

export interface Agency {
  id: string;
  name: string;
  logo: string;
  country: string;
  hostCount: number;
  commissionRate: number;
  description: string;
}

export type NotificationKind = 'follow' | 'gift' | 'like' | 'comment' | 'system' | 'invite' | 'couple' | 'report';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  actor?: PublicUser;
  link?: string;
}
