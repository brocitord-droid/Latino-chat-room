import { useEffect, useRef, useState } from 'react';

import { fetchRoomVideo, subscribeRoomVideo, syncServerClock } from '@/services/videoService';
import type { RoomVideo } from '@/types';

/**
 * Video compartido de una sala multi-audio. Solo se comparte qué video está puesto y si va en pausa o en qué segundo:
 * cada teléfono lo reproduce por su cuenta, sincronizado con el reloj del servidor.
 * `onModeChange` se llama cuando se pone, cambia o se quita el video (para ajustar asientos y avisar en el chat).
 */
export const useRoomVideo = (
  roomId: string | undefined,
  enabled: boolean,
  onModeChange: (seatCount: number | null, text: string | null, video: RoomVideo | null) => void,
) => {
  const [video, setVideo] = useState<RoomVideo | null>(null);
  const lastId = useRef<string | null | undefined>(undefined);
  const lastVideo = useRef<RoomVideo | null>(null);
  const cb = useRef(onModeChange);
  cb.current = onModeChange;

  useEffect(() => {
    if (!roomId || !enabled) return undefined;
    let alive = true;
    void syncServerClock();
    const apply = (v: RoomVideo | null) => {
      if (!alive) return;
      setVideo(v);
      const before = lastVideo.current;
      if (v) lastVideo.current = v;
      const prevId = lastId.current;
      const nextId = v?.videoId ?? null;
      if (prevId === nextId && !(v && prevId === undefined)) return;
      lastId.current = nextId;
      if (prevId === undefined) {
        // Primera carga: solo ajustamos los asientos, sin aviso.
        if (v) cb.current(v.seatCount, null, v);
        return;
      }
      if (v) cb.current(v.seatCount, prevId ? `🎬 Nuevo video: ${v.title}` : `🎬 La sala pasó al modo video: ${v.title}`, v);
      else cb.current(before?.prevSeatCount ?? null, '🎙️ Se quitó el video: la sala volvió a ser sala de voz', null);
    };
    void fetchRoomVideo(roomId).then(apply);
    const off = subscribeRoomVideo(roomId, apply);
    return () => {
      alive = false;
      off();
      lastId.current = undefined;
    };
  }, [roomId, enabled]);

  return video;
};
