import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, type ComponentType, type Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

// Los tipos de react-native-webview 14 resuelven a `never` con `strict` (WebViewProps & undefined);
// se re-tipa el componente con sus props reales.
interface NativeWebViewHandle {
  injectJavaScript: (script: string) => void;
}
const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<NativeWebViewHandle> }>;

import type { GameMessage, WalletReplyPayload } from '@/services/gameService';

export interface GameWebViewHandle {
  reply: (payload: WalletReplyPayload) => void;
  setBalance: (balance: number) => void;
  /** Mensaje multijugador para el juego (jugada, intento o cambio de conductor). */
  mp: (payload: unknown) => void;
}

interface GameWebViewProps {
  html: string;
  /** Configuración del juego (wallet=app, entradas, premio...). */
  query: string;
  onMessage: (message: GameMessage) => void;
  /** CSS extra (modo compacto dentro de la sala). */
  extraCss?: string;
}

const parse = (raw: unknown): GameMessage | null => {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data && typeof data === 'object' && typeof (data as GameMessage).type === 'string') return data as GameMessage;
  } catch {
    // mensaje ajeno al juego
  }
  return null;
};

/**
 * Muestra un juego HTML5.
 * - iOS/Android: react-native-webview; el juego habla con window.ReactNativeWebView.postMessage.
 * - Web: <iframe srcdoc>; el juego usa window.parent.postMessage.
 * La app responde llamando a WalletReply(...) / setBalance(...) dentro del juego.
 */
export const GameWebView = forwardRef<GameWebViewHandle, GameWebViewProps>(({ html: rawHtml, query, onMessage, extraCss }, ref) => {
  const html = extraCss ? rawHtml.replace(/<head>/i, `<head><style>${extraCss}</style>`) : rawHtml;
  const webRef = useRef<NativeWebViewHandle>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const run = (code: string) => {
    if (Platform.OS === 'web') {
      const win = frameRef.current?.contentWindow as (Window & Record<string, unknown>) | null | undefined;
      try {
        // eslint-disable-next-line no-new-func
        if (win) new (win as unknown as { Function: FunctionConstructor }).Function(code)();
      } catch (error) {
        console.warn('[games] no se pudo responder al juego', error);
      }
    } else {
      webRef.current?.injectJavaScript(`${code};true;`);
    }
  };

  useImperativeHandle(ref, () => ({
    reply: (payload) => run(`window.WalletReply && window.WalletReply(${JSON.stringify(payload)})`),
    setBalance: (balance) => run(`window.setBalance && window.setBalance(${Math.floor(balance)})`),
    mp: (payload) => run(`window.MPReceive && window.MPReceive(${JSON.stringify(payload)})`),
  }));

  // Web: escuchar los postMessage del iframe.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handler = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const msg = parse(event.data);
      if (msg) onMessageRef.current(msg);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const bootScript = `window.__GAME_QUERY__=${JSON.stringify(query)};`;

  if (Platform.OS === 'web') {
    const doc = html.replace(/<head>/i, `<head><script>${bootScript}</script>`);
    return (
      <View style={styles.fill}>
        {createElement('iframe', {
          ref: frameRef,
          srcDoc: doc,
          title: 'Juego',
          style: { border: 0, width: '100%', height: '100%', background: 'transparent' },
          allow: 'autoplay',
        })}
      </View>
    );
  }

  return (
    <NativeWebView
      ref={webRef}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://juegos.latinochatroom.app/' }}
      injectedJavaScriptBeforeContentLoaded={`${bootScript}true;`}
      onMessage={(e: WebViewMessageEvent) => {
        const msg = parse(e.nativeEvent.data);
        if (msg) onMessageRef.current(msg);
      }}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      setSupportMultipleWindows={false}
      style={styles.web}
      containerStyle={styles.fill}
    />
  );
});

GameWebView.displayName = 'GameWebView';

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: 'transparent' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
