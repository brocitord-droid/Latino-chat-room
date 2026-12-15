import type React from 'react';
import { createElement, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { buildDiceHtml } from './diceEngine';
import { rollPair, type DiceRoll } from './diceRandom';
import { DICE_LOGO_URI } from './logoData';
import { REEL_IMAGE_URIS, ROULETTE_LOGO_URI } from './rouletteImages';
import { getSeatRect } from './seatPositions';

interface NativeWebViewHandle {
  injectJavaScript: (script: string) => void;
}
const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<NativeWebViewHandle> }>;

export interface DiceResult extends DiceRoll {
  id: string;
  seatIndex: number;
  userName: string;
}

export interface RouletteResult {
  id: string;
  seatIndex: number;
  userName: string;
  /** Número de 3 cifras (000–999). */
  number: string;
}

export interface DiceOverlayHandle {
  /** Muestra la ruleta saliendo del asiento y cayendo en `number` (000–999). */
  spinRouletteFromSeat: (seatIndex: number, userName: string, number: string, id?: string) => RouletteResult;
  /** Lanza los 2 dados desde el asiento indicado. Devuelve los valores (los sorteados o los forzados). */
  rollTwoDiceFromSeat: (seatIndex: number, userName: string, forcedValues?: readonly number[] | null) => DiceResult;
}

interface DiceOverlayProps {
  /** Y (en la ventana) del borde superior de la barra de controles: ahí está el "piso". */
  floorY?: number;
  /** Tamaño de cada dado en puntos. */
  size?: number;
  /** Se llama cuando los dados terminan de girar (para publicar el aviso en el chat). */
  onRollEnd?: (result: DiceResult) => void;
  /** Se llama cuando para la tercera rueda de la ruleta. */
  onSpinEnd?: (result: RouletteResult) => void;
}

type Cmd =
  | { cmd: 'spin'; id: string; x: number | null; y: number | null; number: string; seatIndex: number; userName: string }
  | { cmd: 'roll'; id: string; x: number | null; y: number | null; floorY: number; size: number; values: [number, number]; seatIndex: number; userName: string };

let active: DiceOverlayHandle | null = null;

/**
 * Función lista para usar desde cualquier parte (eventos locales o canal en tiempo real):
 * `rollTwoDiceFromSeat(2, 'Domi')` o `rollTwoDiceFromSeat(2, 'Domi', [4, 4])`.
 * Devuelve null si no hay una sala abierta con el overlay montado.
 */
export const spinRouletteFromSeat = (seatIndex: number, userName: string, number: string): RouletteResult | null =>
  active ? active.spinRouletteFromSeat(seatIndex, userName, number) : null;

export const rollTwoDiceFromSeat = (seatIndex: number, userName: string, forcedValues?: readonly number[] | null): DiceResult | null =>
  active ? active.rollTwoDiceFromSeat(seatIndex, userName, forcedValues) : null;

const newId = () => `dice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Capa transparente a pantalla completa con los 2 dados 3D (no bloquea toques). */
export const DiceOverlay = forwardRef<DiceOverlayHandle, DiceOverlayProps>(({ floorY, size = 58, onRollEnd, onSpinEnd }, ref) => {
  const { height } = useWindowDimensions();
  const html = useMemo(() => buildDiceHtml(DICE_LOGO_URI, { logo: ROULETTE_LOGO_URI, reels: REEL_IMAGE_URIS }), []);
  const webRef = useRef<NativeWebViewHandle>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const wrapRef = useRef<React.ComponentRef<typeof View>>(null);
  const offset = useRef({ x: 0, y: 0 });
  const ready = useRef(false);
  const queue = useRef<Cmd[]>([]);
  const pending = useRef(new Map<string, DiceResult>());
  const pendingSpins = useRef(new Map<string, RouletteResult>());
  const onSpinRef = useRef(onSpinEnd);
  onSpinRef.current = onSpinEnd;
  const onEndRef = useRef(onRollEnd);
  onEndRef.current = onRollEnd;
  // El WebView se crea con la primera tirada y se queda mientras la sala está abierta.
  const [mounted, setMounted] = useState(false);

  const deliver = useCallback((cmd: Cmd) => {
    const json = JSON.stringify(cmd);
    if (Platform.OS === 'web') {
      frameRef.current?.contentWindow?.postMessage(json, '*');
    } else {
      webRef.current?.injectJavaScript(`window.DiceEngine&&window.DiceEngine[${JSON.stringify(cmd.cmd)}](${json});true;`);
    }
  }, []);

  const handleMessage = useCallback(
    (raw: unknown) => {
      let data: { type?: string; id?: string } | null = null;
      try {
        data = typeof raw === 'string' ? JSON.parse(raw) : (raw as typeof data);
      } catch {
        return;
      }
      if (!data?.type) return;
      if (data.type === 'ready') {
        ready.current = true;
        queue.current.splice(0).forEach(deliver);
      } else if (data.type === 'done' && data.id) {
        const r = pending.current.get(data.id);
        pending.current.delete(data.id);
        if (r) onEndRef.current?.(r);
      } else if (data.type === 'spun' && data.id) {
        const r = pendingSpins.current.get(data.id);
        pendingSpins.current.delete(data.id);
        if (r) onSpinRef.current?.(r);
      }
    },
    [deliver],
  );

  const rollTwoDiceFromSeat = useCallback(
    (seatIndex: number, userName: string, forcedValues?: readonly number[] | null): DiceResult => {
      const roll = rollPair(forcedValues);
      const result: DiceResult = { ...roll, id: newId(), seatIndex, userName };
      const rect = getSeatRect(seatIndex);
      const floor = (floorY ?? height - 110) - offset.current.y;
      const cmd: Cmd = {
        cmd: 'roll',
        id: result.id,
        x: rect ? rect.x - offset.current.x : null,
        // Nacen justo encima del asiento.
        y: rect ? rect.y - offset.current.y - rect.h * 0.35 : null,
        floorY: floor,
        size,
        values: roll.values,
        seatIndex,
        userName,
      };
      pending.current.set(result.id, result);
      if (ready.current) deliver(cmd);
      else {
        queue.current.push(cmd);
        setMounted(true);
      }
      return result;
    },
    [deliver, floorY, height, size],
  );

  const send = useCallback(
    (cmd: Cmd) => {
      if (ready.current) deliver(cmd);
      else {
        queue.current.push(cmd);
        setMounted(true);
      }
    },
    [deliver],
  );

  const spinRouletteFromSeat = useCallback(
    (seatIndex: number, userName: string, number: string, id?: string): RouletteResult => {
      const clean = String(number).replace(/[^0-9]/g, '').padStart(3, '0').slice(-3);
      const result: RouletteResult = { id: id ?? newId(), seatIndex, userName, number: clean };
      const rect = getSeatRect(seatIndex);
      pendingSpins.current.set(result.id, result);
      send({
        cmd: 'spin',
        id: result.id,
        x: rect ? rect.x - offset.current.x : null,
        y: rect ? rect.y - offset.current.y : null,
        number: clean,
        seatIndex,
        userName,
      });
      return result;
    },
    [send],
  );

  const handle = useMemo<DiceOverlayHandle>(() => ({ rollTwoDiceFromSeat, spinRouletteFromSeat }), [rollTwoDiceFromSeat, spinRouletteFromSeat]);
  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    active = handle;
    return () => {
      if (active === handle) active = null;
    };
  }, [handle]);

  // Web: mensajes del iframe.
  useEffect(() => {
    if (Platform.OS !== 'web' || !mounted) return undefined;
    const fn = (e: MessageEvent) => {
      if (e.source === frameRef.current?.contentWindow) handleMessage(e.data);
    };
    window.addEventListener('message', fn);
    return () => window.removeEventListener('message', fn);
  }, [mounted, handleMessage]);

  const measure = () => {
    requestAnimationFrame(() =>
      wrapRef.current?.measureInWindow((x, y) => {
        offset.current = { x: x || 0, y: y || 0 };
      }),
    );
  };

  return (
    <View ref={wrapRef} pointerEvents="none" style={styles.fill} onLayout={measure}>
      {mounted
        ? Platform.OS === 'web'
          ? createElement('iframe', {
              ref: frameRef,
              srcDoc: html,
              title: 'Dados',
              style: { border: 0, width: '100%', height: '100%', background: 'transparent', pointerEvents: 'none' },
              allowTransparency: true,
            })
          : (
            <NativeWebView
              ref={webRef}
              originWhitelist={['*']}
              source={{ html }}
              onMessage={(e: WebViewMessageEvent) => handleMessage(e.nativeEvent.data)}
              javaScriptEnabled
              scrollEnabled={false}
              bounces={false}
              overScrollMode="never"
              setSupportMultipleWindows={false}
              mediaPlaybackRequiresUserAction={false}
              allowsInlineMediaPlayback
              androidLayerType="hardware"
              style={styles.web}
              containerStyle={styles.web}
            />
          )
        : null}
    </View>
  );
});

DiceOverlay.displayName = 'DiceOverlay';

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 900, elevation: 30 },
  web: { flex: 1, backgroundColor: 'transparent' },
});
