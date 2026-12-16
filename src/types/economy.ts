import type { PublicUser, VipTier } from './user';

export type GiftCategory = 'popular' | 'comida' | 'navidad' | 'lujo' | 'pais' | 'vip' | 'pk';

/** Animación del regalo en la sala. */
export type GiftAnimation = 'float' | 'burst' | 'fullscreen' | 'sleigh' | 'rain' | 'spin' | 'bounce' | 'heartbeat';

export interface Gift {
  id: string;
  name: string;
  emoji: string;
  price: number; // en monedas
  category: GiftCategory;
  animation: GiftAnimation;
  /** true si el regalo tiene imagen propia en assets/gifts (ver src/constants/giftImages.ts). */
  hasImage?: boolean;
  vipOnly?: VipTier;
}

export interface GiftEvent {
  id: string;
  roomId: string;
  gift: Gift;
  count: number;
  sender: PublicUser;
  receiverId: string;
  receiverName: string;
  createdAt: number;
}

export interface Wallet {
  coins: number;
  diamonds: number;
  totalRecharged: number;
}

export type TransactionType = 'recharge' | 'gift_sent' | 'gift_received' | 'vip' | 'mission' | 'exchange' | 'store' | 'global_chat';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: 'coins' | 'diamonds';
  description: string;
  createdAt: string;
}

export interface RechargePackage {
  id: string;
  coins: number;
  bonus: number;
  priceUsd: number;
  productId: string;
  popular?: boolean;
}

export interface VipPlan {
  tier: VipTier;
  name: string;
  priceCoins: number;
  durationDays: number;
  color: string;
  perks: string[];
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  reward: number;
  claimed: boolean;
  type: 'daily' | 'weekly';
}

export interface DailyChestState {
  streak: number; // días consecutivos (0..7)
  lastClaimDate: string | null; // YYYY-MM-DD
  rewards: number[]; // monedas por día 1..7
}

export interface StoreItem {
  id: string;
  name: string;
  kind: 'frame' | 'entrance' | 'bubble' | 'seat_theme';
  refId: string;
  priceCoins: number;
  durationDays: number;
  emoji: string;
  /** Artículos que agrega el equipo desde el panel web. */
  imageUrl?: string;
  color?: string;
}
