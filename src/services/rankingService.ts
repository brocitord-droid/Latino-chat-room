import { appStore } from '@/store/appStore';
import type { PublicUser } from '@/types';

import { MOCK_USERS } from './mockData';
import { supabase } from './supabase';

/** riqueza = quien más monedas regala · carisma = quien más regalos recibe. */
export type RankingKind = 'riqueza' | 'carisma';
export type RankingPeriod = 'dia' | 'semana' | 'mes';

export interface RankingEntry {
  rank: number;
  user: PublicUser;
  score: number;
}

const seeded = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
};

const PERIOD_SCALE: Record<RankingPeriod, number> = { dia: 1, semana: 6, mes: 24 };

/** Ranking global. Con Supabase usa la RPC `ranking` (supabase/schema.sql); sin ella, datos simulados estables. */
export const fetchRanking = async (kind: RankingKind, period: RankingPeriod): Promise<RankingEntry[]> => {
  const { hiddenIds, blockedIds } = appStore.getState();
  const visible = (e: RankingEntry) => !hiddenIds.includes(e.user.id) && !blockedIds.includes(e.user.id);

  if (supabase) {
    const { data, error } = await supabase.rpc('ranking', { p_kind: kind, p_period: period, p_limit: 50 });
    if (error) throw error;
    type Row = { user_id: string; display_name: string; avatar_url: string; level: number; vip_tier: PublicUser['vipTier']; frame_id: PublicUser['frameId']; country: string; score: number };
    return (data as Row[])
      .map((r, i) => ({
        rank: i + 1,
        score: Number(r.score),
        user: { id: r.user_id, displayName: r.display_name, avatarUrl: r.avatar_url, level: r.level, vipTier: r.vip_tier, frameId: r.frame_id, country: r.country },
      }))
      .filter(visible)
      .map((e, i) => ({ ...e, rank: i + 1 }));
  }

  const rand = seeded(`${kind}-${period}-${new Date().toDateString()}`);
  return MOCK_USERS.map((user) => ({ user, score: Math.round((500 + rand() * 60_000) * PERIOD_SCALE[period] * (kind === 'carisma' ? 0.8 : 1)) }))
    .sort((a, b) => b.score - a.score)
    .map((e, i) => ({ ...e, rank: i + 1 }))
    .filter(visible)
    .map((e, i) => ({ ...e, rank: i + 1 }));
};
