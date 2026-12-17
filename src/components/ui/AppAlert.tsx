import { useEffect, useRef, useState } from 'react';

import { ConfirmDialog, type DialogAction } from './ConfirmDialog';

/** Botones con la misma forma que Alert.alert de React Native. */
export type AlertButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type Req = { id: number; title: string; message?: string; buttons: AlertButton[]; onDismiss?: () => void };

let seq = 0;
let listener: ((r: Req | null) => void) | null = null;
const queue: Req[] = [];

/**
 * Reemplazo de Alert.alert con el diálogo de cristal de la app (verde = aceptar, rojo = no aceptar).
 * Misma firma que Alert.alert para cambiarlo sin tocar la lógica.
 */
export const appAlert = (title: string, message?: string, buttons?: AlertButton[], options?: { cancelable?: boolean; onDismiss?: () => void }) => {
  const req: Req = { id: ++seq, title, message, buttons: buttons && buttons.length ? buttons : [{ text: 'Aceptar' }], onDismiss: options?.onDismiss };
  queue.push(req);
  if (queue.length === 1) listener?.(req);
};

const next = () => {
  queue.shift();
  listener?.(queue[0] ?? null);
};

/** Se monta una vez en la raíz de la app. */
export const AppAlertHost = () => {
  const [req, setReq] = useState<Req | null>(queue[0] ?? null);
  const pressed = useRef(false);
  useEffect(() => {
    listener = (r) => {
      pressed.current = false;
      setReq(r);
    };
    return () => {
      listener = null;
    };
  }, []);
  if (!req) return null;
  const cancel = req.buttons.find((b) => b.style === 'cancel');
  const actions: DialogAction[] = req.buttons
    .filter((b) => b.style !== 'cancel')
    .map((b) => ({ label: b.text ?? 'Aceptar', tone: 'accept' as const, onPress: () => b.onPress?.() }))
    .map((a) => ({ ...a, onPress: () => { pressed.current = true; a.onPress(); } }));
  if (cancel) actions.unshift({ label: cancel.text ?? 'Cancelar', tone: 'reject', onPress: () => { pressed.current = true; cancel.onPress?.(); } });
  return (
    <ConfirmDialog
      visible
      title={req.title}
      message={req.message}
      actions={actions}
      hideCancel
      onClose={() => {
        // Cerrar tocando fuera cuenta como "no aceptar". (Al tocar un botón, su acción corre justo después.)
        const r = req;
        setTimeout(() => {
          if (!pressed.current) dismissAsCancel(r);
          pressed.current = false;
          next();
        }, 0);
      }}
    />
  );
};

// Tocar fuera del diálogo: se trata como cancelar.
export const dismissAsCancel = (req: Req) => {
  req.buttons.find((b) => b.style === 'cancel')?.onPress?.();
  req.onDismiss?.();
};
