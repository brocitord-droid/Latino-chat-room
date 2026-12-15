import { useSyncExternalStore } from 'react';

/** Sala minimizada: sigue conectada (sonando) mientras navegas por la app. */
export type MiniRoom = { id: string; title: string; coverUrl: string; seated: boolean };

let current: MiniRoom | null = null;
const listeners = new Set<() => void>();
const leaveListeners = new Set<(roomId: string) => void>();
const emit = () => listeners.forEach((l) => l());

export const setMiniRoom = (room: MiniRoom | null) => {
  current = room;
  emit();
};
export const getMiniRoom = () => current;
export const useMiniRoom = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );

/** La burbuja pide salir de la sala: la pantalla de la sala (que sigue montada debajo) lo hace. */
export const requestLeaveMiniRoom = (roomId: string) => leaveListeners.forEach((l) => l(roomId));
export const onLeaveMiniRoom = (fn: (roomId: string) => void) => {
  leaveListeners.add(fn);
  return () => {
    leaveListeners.delete(fn);
  };
};
