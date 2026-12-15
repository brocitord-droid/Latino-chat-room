import { useCallback, useEffect, useState } from 'react';

import { fetchPkMatch, type PkMatch } from '@/services/pkService';
import { getRoom } from '@/services/roomService';
import type { PublicUser } from '@/types';

/** Consulta el PK de la sala cada 2 s (el servidor es quien manda: estado, puntos, voz y silencio). */
export const usePkMatch = (roomId: string | undefined, enabled: boolean) => {
  const [match, setMatch] = useState<PkMatch | null>(null);
  const [opponent, setOpponent] = useState<{ roomId: string; title: string; host: PublicUser } | null>(null);

  const refresh = useCallback(async () => {
    if (!roomId) return;
    setMatch(await fetchPkMatch(roomId));
  }, [roomId]);

  useEffect(() => {
    if (!roomId || !enabled) return undefined;
    let alive = true;
    const tick = async () => {
      const m = await fetchPkMatch(roomId);
      if (alive) setMatch(m);
    };
    void tick();
    const t = setInterval(() => void tick(), 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [roomId, enabled]);

  const opponentRoomId = match ? (match.roomA === roomId ? match.roomB : match.roomA) : null;
  useEffect(() => {
    if (!opponentRoomId) {
      setOpponent(null);
      return;
    }
    if (opponent?.roomId === opponentRoomId) return;
    void getRoom(opponentRoomId).then((r) => r && setOpponent({ roomId: r.id, title: r.title, host: r.host }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opponentRoomId]);

  return { match, opponent, refresh, side: match ? (match.roomA === roomId ? ('a' as const) : ('b' as const)) : null };
};
