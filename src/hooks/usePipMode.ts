import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { Pip } from '../../modules/lcr-pip/src';

/**
 * Imagen en imagen (Android): mientras estás en una sala, al salir al inicio la sala sigue en una ventana flotante.
 * Devuelve true cuando la app está en la ventana PiP (para mostrar solo el video o los asientos).
 */
export const usePipMode = (enabled: boolean, ratio: [number, number]) => {
  const [active, setActive] = useState(false);
  const [w, h] = ratio;
  useEffect(() => {
    if (!enabled || !Pip.isSupported()) return undefined;
    Pip.setAspectRatio(w, h);
    Pip.setAutoEnter(true);
    const check = () => setActive(Pip.isActive());
    const timer = setInterval(check, 700);
    const sub = AppState.addEventListener('change', check);
    return () => {
      clearInterval(timer);
      sub.remove();
      Pip.setAutoEnter(false);
      setActive(false);
    };
  }, [enabled, w, h]);
  return active;
};

export const pipSupported = (): boolean => Pip.isSupported();
export const enterPip = (): boolean => Pip.enter();
