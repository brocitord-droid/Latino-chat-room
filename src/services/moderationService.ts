import { blockUser, hideUser, unblockUser } from '@/store/appStore';
import type { ReportPayload } from '@/types';

import { recordMockUserReport } from './helpReportService';
import { MOCK_USERS } from './mockData';
import { supabase } from './supabase';

export type ReportResult = { ok: true } | { ok: false; error: string };

/**
 * Envía un reporte. Tras reportar, el usuario denunciado queda OCULTO para quien denunció
 * (chat, asientos, momentos y mensajes), aunque no se haya bloqueado.
 */
export const reportUser = async (payload: ReportPayload): Promise<ReportResult> => {
  if (payload.reason === 'other' && payload.detail.trim().length < 10) {
    return { ok: false, error: 'Describe el problema con al menos 10 caracteres.' };
  }
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from('reports').insert({
      reporter_id: data.user?.id,
      reported_id: payload.reportedUserId,
      reason: payload.reason,
      detail: payload.detail.trim(),
      room_id: payload.roomId ?? null,
      message_id: payload.messageId ?? null,
    });
    if (error) return { ok: false, error: error.message };
  } else {
    const reported = MOCK_USERS.find((u) => u.id === payload.reportedUserId);
    if (reported) recordMockUserReport({ reported, reason: payload.reason, detail: payload.detail.trim(), roomId: payload.roomId ?? null });
  }
  hideUser(payload.reportedUserId);
  return { ok: true };
};

export const block = async (userId: string): Promise<void> => {
  blockUser(userId);
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.from('blocks').upsert({ blocker_id: data.user.id, blocked_id: userId }, { onConflict: 'blocker_id,blocked_id' });
    }
  }
};

export const unblock = async (userId: string): Promise<void> => {
  unblockUser(userId);
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.from('blocks').delete().eq('blocker_id', data.user.id).eq('blocked_id', userId);
    }
  }
};
