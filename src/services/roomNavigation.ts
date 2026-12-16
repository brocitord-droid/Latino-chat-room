import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { getMiniRoom, requestCloseMiniRoom, requestLeaveMiniRoom, setMiniRoom } from '@/store/miniRoom';

const confirmAsync = (title: string, message: string, ok: string): Promise<boolean> => {
  if (Platform.OS === 'web') return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
};

/**
 * Antes de entrar a otra sala (o abrir un live nuevo) con una sala minimizada:
 * - Si eres el anfitrión: tienes que cerrar tu sala (se pregunta).
 * - Si no: sales automáticamente de la otra sala (y de tu asiento).
 * Devuelve false si el usuario decidió quedarse.
 */
export const leaveMinimizedRoomFor = async (targetRoomId: string | null): Promise<boolean> => {
  const mini = getMiniRoom();
  if (!mini || mini.id === targetRoomId) return true;
  if (mini.isHost) {
    const ok = await confirmAsync('¿Quieres cerrar tu sala?', `Tu sala "${mini.title}" sigue abierta. Para entrar a otra sala tienes que cerrarla.`, 'Cerrar sala');
    if (!ok) return false;
    await requestCloseMiniRoom(mini.id);
  } else {
    requestLeaveMiniRoom(mini.id);
  }
  setMiniRoom(null);
  // Deja que la sala anterior termine de salir (asiento, canal y audio) antes de abrir la nueva.
  await new Promise((r) => setTimeout(r, 400));
  return true;
};

/** Entrar a una sala respetando la regla de una sola sala a la vez. */
export const enterRoom = async (roomId: string) => {
  if (!(await leaveMinimizedRoomFor(roomId))) return;
  const mini = getMiniRoom();
  if (mini && mini.id === roomId) setMiniRoom(null);
  router.push(`/room/${roomId}`);
};
