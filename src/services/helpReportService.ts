import {
  HELP_CATEGORIES,
  HELP_DESCRIPTION_MAX,
  HELP_DESCRIPTION_MIN,
  HELP_RATE_LIMIT,
  HELP_REFERENCE_MAX,
  REPORTS_ROOM_ID,
  isTeam,
  type HelpCategory,
} from '@/constants/reports';
import { addNotification, appStore } from '@/store/appStore';
import type { PublicUser, ReportReason } from '@/types';
import { TypedEmitter } from '@/utils/emitter';

import { MOCK_USERS } from './mockData';
import { supabase } from './supabase';

export interface HelpReport {
  id: string;
  category: HelpCategory;
  description: string;
  reference: string;
  author: PublicUser;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface UserReport {
  id: string;
  reporter: PublicUser;
  reported: PublicUser;
  reason: ReportReason;
  detail: string;
  roomId: string | null;
  status: 'open' | 'reviewing' | 'actioned' | 'dismissed';
  createdAt: string;
}

export type Result = { ok: true } | { ok: false; error: string };

/** Avisa a las pantallas del equipo cuando cambian los reportes (contador, listas). */
export const reportsChanged = new TypedEmitter<{ changed: undefined }>();

// ---------------------------------------------------------------------
// Datos de demostración (modo sin Supabase)
// ---------------------------------------------------------------------
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const mockHelp: HelpReport[] = [
  {
    id: 'hr-1',
    category: 'audio_video',
    description: 'Intenté subir al asiento 3 en Karaoke Latino, el micrófono se ve encendido pero nadie me escucha. Pasó a las 21:40.',
    reference: 'Sala Karaoke Latino',
    author: MOCK_USERS[4],
    createdAt: minutesAgo(12),
    reviewedAt: null,
    reviewedBy: null,
  },
  {
    id: 'hr-2',
    category: 'payments',
    description: 'Recargué 1.000 monedas y la app me cobró pero no aparecen en la billetera. Fue hoy al mediodía.',
    reference: 'ID 4821937',
    author: MOCK_USERS[7],
    createdAt: minutesAgo(48),
    reviewedAt: null,
    reviewedBy: null,
  },
  {
    id: 'hr-3',
    category: 'app_crash',
    description: 'Al abrir Momentos y tocar una foto, la app se cierra sola. Me pasa siempre desde ayer.',
    reference: '',
    author: MOCK_USERS[10],
    createdAt: minutesAgo(190),
    reviewedAt: minutesAgo(120),
    reviewedBy: 'Equipo',
  },
];

const mockUserReports: UserReport[] = [
  {
    id: 'ur-1',
    reporter: MOCK_USERS[2],
    reported: MOCK_USERS[13],
    reason: 'scam',
    detail: 'Pide diamantes a cambio de "subir de nivel".',
    roomId: 'room-1',
    status: 'open',
    createdAt: minutesAgo(25),
  },
  {
    id: 'ur-2',
    reporter: MOCK_USERS[8],
    reported: MOCK_USERS[15],
    reason: 'harassment',
    detail: 'Insultos en el chat de la sala.',
    roomId: 'room-2',
    status: 'open',
    createdAt: minutesAgo(70),
  },
];

/** Suspensiones aplicadas en modo demo: userId → fecha ISO (null = para siempre). */
const mockSuspensions: Record<string, string | null> = {};

// Envíos recientes del usuario (límite local; el servidor también lo aplica).
const recentSubmits: number[] = [];

const me = () => appStore.getState().user;

const publicMe = (): PublicUser => {
  const u = me();
  return u
    ? { id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl, level: u.level, vipTier: u.vipTier, frameId: u.frameId, country: u.country }
    : MOCK_USERS[0];
};

// ---------------------------------------------------------------------
// Dejar un reporte (cualquier persona)
// ---------------------------------------------------------------------
export const validateHelpReport = (input: { category: HelpCategory | null; description: string; reference: string }): string | null => {
  if (!input.category || !HELP_CATEGORIES.some((c) => c.id === input.category)) return 'Elige una categoría.';
  const len = input.description.trim().length;
  if (len < HELP_DESCRIPTION_MIN) return `Cuéntanos un poco más (mínimo ${HELP_DESCRIPTION_MIN} letras).`;
  if (len > HELP_DESCRIPTION_MAX) return `Máximo ${HELP_DESCRIPTION_MAX} letras.`;
  if (input.reference.trim().length > HELP_REFERENCE_MAX) return `El dato opcional admite hasta ${HELP_REFERENCE_MAX} letras.`;
  return null;
};

export const submitHelpReport = async (input: { category: HelpCategory | null; description: string; reference: string }): Promise<Result> => {
  const invalid = validateHelpReport(input);
  if (invalid) return { ok: false, error: invalid };

  const now = Date.now();
  while (recentSubmits.length && now - recentSubmits[0] > HELP_RATE_LIMIT.windowMs) recentSubmits.shift();
  if (recentSubmits.length >= HELP_RATE_LIMIT.max) {
    return { ok: false, error: 'Ya enviaste 3 reportes. Espera 2 minutos para enviar otro.' };
  }

  const payload = { category: input.category!, description: input.description.trim(), reference: input.reference.trim() };

  if (supabase) {
    const { error } = await supabase.rpc('submit_help_report', {
      p_category: payload.category,
      p_description: payload.description,
      p_reference: payload.reference,
    });
    if (error) {
      if (error.message.includes('rate_limited')) return { ok: false, error: 'Ya enviaste 3 reportes. Espera 2 minutos para enviar otro.' };
      return { ok: false, error: 'No se pudo enviar el reporte. Inténtalo otra vez.' };
    }
  } else {
    mockHelp.unshift({
      id: `hr-${now}`,
      ...payload,
      author: publicMe(),
      createdAt: new Date(now).toISOString(),
      reviewedAt: null,
      reviewedBy: null,
    });
    // En producción el servidor avisa al equipo (trigger + push). En demo, si yo soy del equipo, me llega el aviso.
    if (isTeam(me()?.teamRole)) {
      const cat = HELP_CATEGORIES.find((c) => c.id === payload.category);
      addNotification({ kind: 'report', title: `Nuevo reporte: ${cat?.label ?? ''}`, body: payload.description.slice(0, 90), link: '/team?tab=reportes' });
    }
  }
  recentSubmits.push(now);
  reportsChanged.emit('changed', undefined);
  return { ok: true };
};

// ---------------------------------------------------------------------
// Panel del equipo
// ---------------------------------------------------------------------
type ProfileLite = { id: string; display_name: string; avatar_url: string; level: number; vip_tier: PublicUser['vipTier']; frame_id: PublicUser['frameId']; country: string };
const PROFILE_COLS = 'id, display_name, avatar_url, level, vip_tier, frame_id, country';
const toPublic = (p: ProfileLite | null): PublicUser =>
  p
    ? { id: p.id, displayName: p.display_name, avatarUrl: p.avatar_url, level: p.level, vipTier: p.vip_tier, frameId: p.frame_id, country: p.country }
    : { id: 'deleted', displayName: 'Cuenta eliminada', avatarUrl: '', level: 1, vipTier: 'none', frameId: 'none', country: 'MX' };

export const fetchHelpReports = async (): Promise<HelpReport[]> => {
  if (!supabase) return mockHelp.map((r) => ({ ...r }));
  const { data, error } = await supabase
    .from('help_reports')
    .select(`id, category, description, reference, created_at, reviewed_at, reviewer:profiles!help_reports_reviewed_by_fkey(display_name), author:profiles!help_reports_author_id_fkey(${PROFILE_COLS})`)
    .order('reviewed_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  type Row = {
    id: string; category: HelpCategory; description: string; reference: string; created_at: string; reviewed_at: string | null;
    reviewer: { display_name: string } | null; author: ProfileLite | null;
  };
  return (data as unknown as Row[]).map((r) => ({
    id: r.id,
    category: r.category,
    description: r.description,
    reference: r.reference,
    author: toPublic(r.author),
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at,
    reviewedBy: r.reviewer?.display_name ?? null,
  }));
};

export const pendingHelpCount = async (): Promise<number> => {
  if (!supabase) return mockHelp.filter((r) => !r.reviewedAt).length;
  const { count } = await supabase.from('help_reports').select('id', { count: 'exact', head: true }).is('reviewed_at', null);
  return count ?? 0;
};

export const markHelpReviewed = async (id: string): Promise<Result> => {
  if (!isTeam(me()?.teamRole)) return { ok: false, error: 'Solo el equipo puede marcar reportes.' };
  if (supabase) {
    const { error } = await supabase.rpc('mark_help_report_reviewed', { p_report_id: id });
    if (error) return { ok: false, error: error.message };
  } else {
    const r = mockHelp.find((x) => x.id === id);
    if (r) {
      r.reviewedAt = new Date().toISOString();
      r.reviewedBy = me()?.displayName ?? 'Equipo';
    }
  }
  reportsChanged.emit('changed', undefined);
  return { ok: true };
};

// ---------- Denuncias a personas ----------
export const recordMockUserReport = (r: Omit<UserReport, 'id' | 'status' | 'createdAt' | 'reporter'>): void => {
  mockUserReports.unshift({ ...r, id: `ur-${Date.now()}`, reporter: publicMe(), status: 'open', createdAt: new Date().toISOString() });
  reportsChanged.emit('changed', undefined);
};

export const fetchUserReports = async (): Promise<UserReport[]> => {
  if (!supabase) return mockUserReports.map((r) => ({ ...r }));
  const { data, error } = await supabase
    .from('reports')
    .select(`id, reason, detail, room_id, status, created_at, reporter:profiles!reports_reporter_id_fkey(${PROFILE_COLS}), reported:profiles!reports_reported_id_fkey(${PROFILE_COLS})`)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  type Row = { id: string; reason: ReportReason; detail: string; room_id: string | null; status: UserReport['status']; created_at: string; reporter: ProfileLite | null; reported: ProfileLite | null };
  return (data as unknown as Row[]).map((r) => ({
    id: r.id,
    reporter: toPublic(r.reporter),
    reported: toPublic(r.reported),
    reason: r.reason,
    detail: r.detail,
    roomId: r.room_id,
    status: r.status,
    createdAt: r.created_at,
  }));
};

/** Suspende a la persona denunciada: 1, 7 o 30 días, o para siempre (days = null). */
export const suspendUser = async (reportId: string, userId: string, days: number | null): Promise<Result> => {
  if (!isTeam(me()?.teamRole)) return { ok: false, error: 'Solo el equipo puede suspender.' };
  if (supabase) {
    const { error } = await supabase.rpc('suspend_user', { p_user_id: userId, p_days: days, p_report_id: reportId });
    if (error) return { ok: false, error: error.message.includes('cannot_suspend_team') ? 'No se puede suspender a alguien del equipo.' : error.message };
  } else {
    mockSuspensions[userId] = days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString();
    mockUserReports.filter((r) => r.reported.id === userId && r.status === 'open').forEach((r) => (r.status = 'actioned'));
  }
  reportsChanged.emit('changed', undefined);
  return { ok: true };
};

export const dismissUserReport = async (reportId: string): Promise<Result> => {
  if (!isTeam(me()?.teamRole)) return { ok: false, error: 'Solo el equipo puede descartar denuncias.' };
  if (supabase) {
    const { error } = await supabase.rpc('dismiss_user_report', { p_report_id: reportId });
    if (error) return { ok: false, error: error.message };
  } else {
    const r = mockUserReports.find((x) => x.id === reportId);
    if (r) r.status = 'dismissed';
  }
  reportsChanged.emit('changed', undefined);
  return { ok: true };
};

export { REPORTS_ROOM_ID };
