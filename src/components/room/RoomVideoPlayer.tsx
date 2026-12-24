import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { createElement, useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { showToast } from '@/components/ui';
import { controlRoomVideo, expectedPosition, formatClock, setRoomVideoRgb } from '@/services/videoService';
import { RgbGlow } from './RgbGlow';
import { useApp } from '@/store/appStore';
import { colors } from '@/theme/dark';
import type { RoomVideo } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

interface NativeWebViewHandle {
  injectJavaScript: (script: string) => void;
  reload: () => void;
}
const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<NativeWebViewHandle> }>;

/** El reproductor se presenta como Chrome para que YouTube lo trate como un navegador normal. */
const CHROME_UA =
  Platform.OS === 'ios'
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36';

/** Puente dentro de la página de YouTube: lee el <video> y obedece órdenes. */
const BRIDGE = `(function(){
if(window.__lcr){return;}window.__lcr=1;
function v(){return document.querySelector('video');}
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o));}catch(e){}}
try{var st=document.createElement('style');st.textContent='.ytp-chrome-top,.ytp-chrome-bottom,.ytp-pause-overlay,.ytp-watermark,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-impression-link,.ytp-youtube-button,.ytp-show-cards-title,.ytp-ce-element,.ytp-paid-content-overlay,.ytp-large-play-button,.ytp-spinner,.ytp-unmute,.ytp-unmute-inner,.ytp-muted-autoplay-overlay,.ytp-muted-autoplay-equalizer,.ytp-bezel,.ytp-bezel-text-wrapper,.ytp-cued-thumbnail-overlay,.ytp-overlay,.ytp-tooltip,.ytp-iv-player-content,.ytp-ad-overlay-container,.ytp-mobile-a11y-hidden-seek-button,.ytmCustomControlHost,ytm-custom-control,.player-controls-background,.ytm-autonav-bar,#movie_player>:not(.html5-video-container):not(.ytp-error),ytm-mobile-topbar-renderer,header,.mobile-topbar-header{display:none!important}html,body{background:#000!important;margin:0!important;overflow:hidden!important}.__lcrw video{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;object-fit:contain!important;background:#000!important}';(document.head||document.documentElement).appendChild(st);if(location.host.indexOf('m.youtube')>=0){document.documentElement.className+=' __lcrw';}}catch(e){}
window.__cmd=function(c){var e=v();if(!e){return;}try{
if(c.t==='play'){var p=e.play();if(p&&p.catch){p.catch(function(){e.muted=true;e.play();});}}
else if(c.t==='pause'){e.pause();}
else if(c.t==='seek'){e.currentTime=c.v;}
else if(c.t==='mute'){e.muted=!!c.v;}
else if(c.t==='vol'){e.volume=Math.max(0,Math.min(1,c.v));}
else if(c.t==='live'){if(e.seekable&&e.seekable.length){e.currentTime=Math.max(0,e.seekable.end(e.seekable.length-1)-1.5);}var q=e.play();if(q&&q.catch){q.catch(function(){});}}
}catch(err){}};
setInterval(function(){var e=v();var er=document.querySelector('.ytp-error,.ytp-error-content-wrap,.player-unavailable');
var end=0;if(e&&e.seekable&&e.seekable.length){end=e.seekable.end(e.seekable.length-1);}
post({type:'state',ready:!!e&&e.readyState>0,t:e?e.currentTime:0,d:e&&isFinite(e.duration)?e.duration:0,paused:e?e.paused:true,muted:e?e.muted:true,vol:e?e.volume:1,live:e?(!isFinite(e.duration)||!!document.querySelector('.ytp-live')):false,liveEnd:end,error:!!(er&&er.offsetParent!==null),buffering:e?e.readyState<3:true});
},500);
})();true;`;

type PlayerState = { ready: boolean; t: number; d: number; paused: boolean; muted: boolean; vol: number; live: boolean; liveEnd: number; error: boolean; buffering: boolean };
const EMPTY: PlayerState = { ready: false, t: 0, d: 0, paused: true, muted: true, vol: 1, live: false, liveEnd: 0, error: false, buffering: true };

const embedUrl = (id: string) =>
  `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&fs=0&disablekb=1&enablejsapi=1&origin=https%3A%2F%2Fwww.youtube.com`;
const mobileUrl = (id: string) => `https://m.youtube.com/watch?v=${id}&autoplay=1`;
const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/**
 * Reproductor de la sala. Arranca en silencio (el teléfono no deja sonar sin un toque).
 * Todos ven el mismo segundo: se compara con el estado compartido y se corrige si se desfasa.
 * Pausa, ±15 s y barra de posición: solo anfitrión o moderador (lo exige el servidor). Volumen, silencio y "Al día": cada uno.
 */
export const RoomVideoPlayer = ({ roomId, video, canControl }: { roomId: string; video: RoomVideo; canControl: boolean }) => {
  const { width } = useWindowDimensions();
  const lowData = useApp((s) => s.settings.lowDataMode);
  // Pantalla tipo televisor: marco fino, pie plateado y luz RGB detrás.
  const BEZEL = 5;
  const playerWidth = Math.min(width - 32, 720);
  const screenW = playerWidth - BEZEL * 2;
  const playerHeight = Math.round((screenW * 9) / 16);

  const webRef = useRef<NativeWebViewHandle>(null);
  const [armed, setArmed] = useState(!lowData);
  const [source, setSource] = useState<'embed' | 'mobile'>('embed');
  const [ps, setPs] = useState<PlayerState>(EMPTY);
  const [userMuted, setUserMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const psRef = useRef(ps);
  psRef.current = ps;
  const videoRef = useRef(video);
  videoRef.current = video;
  const lastSeek = useRef(0);
  // Controles sobre el video: aparecen al tocar y se ocultan solos a los 3 s sin tocar.
  const [showUi, setShowUi] = useState(false);
  const [barW, setBarW] = useState(1);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poke = () => {
    setShowUi(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUi(false), 3000);
  };
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  // Nuevo video → volver a empezar.
  useEffect(() => {
    setSource('embed');
    setFailed(false);
    setPs(EMPTY);
    setArmed(!lowData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.videoId]);

  const cmd = (c: { t: string; v?: number | boolean }) => webRef.current?.injectJavaScript(`window.__cmd&&window.__cmd(${JSON.stringify(c)});true;`);

  // Sincronización con el estado compartido.
  const sync = (s: PlayerState) => {
    const v = videoRef.current;
    if (!s.ready) return;
    if (s.muted !== userMuted) cmd({ t: 'mute', v: userMuted });
    if (Math.abs(s.vol - volume) > 0.02) cmd({ t: 'vol', v: volume });
    const live = v.isLive || s.live;
    if (!v.playing) {
      if (!s.paused) cmd({ t: 'pause' });
      if (!live && Math.abs(s.t - v.positionSec) > 1.5 && Date.now() - lastSeek.current > 2500) {
        lastSeek.current = Date.now();
        cmd({ t: 'seek', v: v.positionSec });
      }
      return;
    }
    if (s.paused) cmd({ t: 'play' });
    if (live) {
      // En vivo: todos parejos en el borde de la transmisión.
      if (s.liveEnd > 0 && s.liveEnd - s.t > 10 && Date.now() - lastSeek.current > 5000) {
        lastSeek.current = Date.now();
        cmd({ t: 'live' });
      }
      return;
    }
    const target = expectedPosition(v);
    if (s.d > 0 && target >= s.d) return; // terminó
    if (Math.abs(s.t - target) > 2 && Date.now() - lastSeek.current > 2500 && !s.buffering) {
      lastSeek.current = Date.now();
      cmd({ t: 'seek', v: target });
    }
  };

  // Si a los 15 s no arrancó, probamos la versión móvil; si tampoco, mostramos "Reintentar".
  useEffect(() => {
    if (!armed || Platform.OS === 'web') return undefined;
    const t = setTimeout(() => {
      if (psRef.current.ready && !psRef.current.error) return;
      if (source === 'embed') setSource('mobile');
      else setFailed(true);
    }, 15000);
    return () => clearTimeout(t);
  }, [armed, source, nonce, video.videoId]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as PlayerState & { type: string };
      if (m.type !== 'state') return;
      setPs(m);
      if (m.error) {
        if (source === 'embed') setSource('mobile');
        else setFailed(true);
        return;
      }
      if (m.ready) setFailed(false);
      sync(m);
    } catch {
      // mensaje ajeno
    }
  };

  // Al cambiar el estado compartido, corregimos ya (sin esperar al siguiente ciclo).
  useEffect(() => {
    lastSeek.current = 0;
    sync(psRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.playing, video.positionSec, video.updatedAt]);

  const retry = () => {
    setFailed(false);
    setPs(EMPTY);
    setSource('embed');
    setNonce((n) => n + 1);
  };

  const live = video.isLive || ps.live;
  const duration = video.durationSec || ps.d;
  const shownT = ps.ready ? ps.t : expectedPosition(video);

  const control = async (playing: boolean, position: number) => {
    if (!canControl || busy) return;
    setBusy(true);
    const err = await controlRoomVideo(roomId, playing, live ? 0 : Math.max(0, duration ? Math.min(position, duration - 1) : position));
    setBusy(false);
    if (err) showToast(err, 'error');
  };

  const onBar = (e: GestureResponderEvent) => {
    if (!canControl || live || !duration) return;
    const x = e.nativeEvent.locationX;
    void control(video.playing, (x / Math.max(1, barW)) * duration);
  };

  const unmute = () => {
    setUserMuted(false);
    cmd({ t: 'mute', v: false });
    cmd({ t: 'play' });
  };

  const renderPlayer = () => {
    if (!armed) {
      return (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setArmed(true)} accessibilityRole="button" accessibilityLabel="Ver el video (ahorro de datos activo)">
          <Image source={{ uri: video.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.center}>
            <View style={styles.bigBtn}>
              <Ionicons name="play" size={30} color="#fff" />
            </View>
            <Text style={styles.hint}>Ahorro de datos: toca para ver</Text>
          </View>
        </Pressable>
      );
    }
    if (Platform.OS === 'web') {
      return createElement('iframe', {
        src: embedUrl(video.videoId).replace('controls=0', 'controls=1'),
        title: video.title,
        style: { border: 0, width: '100%', height: '100%' },
        allow: 'autoplay; encrypted-media; picture-in-picture',
      });
    }
    return (
      <NativeWebView
        key={`${video.videoId}-${source}-${nonce}`}
        ref={webRef}
        source={{ uri: source === 'embed' ? embedUrl(video.videoId) : mobileUrl(video.videoId), headers: { Referer: 'https://www.youtube.com/' } }}
        userAgent={CHROME_UA}
        injectedJavaScript={BRIDGE}
        onLoadEnd={() => webRef.current?.injectJavaScript(BRIDGE)}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || /youtube\.com|youtube-nocookie\.com|youtu\.be|google\.com|gstatic\.com|ytimg\.com|googlevideo\.com|googleapis\.com|doubleclick\.net|about:blank/.test(r.url)}
        onError={() => (source === 'embed' ? setSource('mobile') : setFailed(true))}
        style={styles.web}
        containerStyle={styles.fill}
        pointerEvents="none"
      />
    );
  };

  const overlayOn = showUi && armed && !failed;
  return (
    <View style={[styles.wrap, { width: playerWidth }]}>
      <RgbGlow on={video.rgbOn} width={playerWidth} height={playerHeight + BEZEL * 2 + 2} radius={10}>
      <View style={styles.tv}>
      <View style={[styles.screen, { height: playerHeight }]}>
        {renderPlayer()}
        {/* Capa que recibe los toques: muestra u oculta los controles. */}
        {armed && !failed ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => (showUi ? setShowUi(false) : poke())}
            accessibilityRole="button"
            accessibilityLabel={showUi ? 'Ocultar controles del video' : 'Mostrar controles del video'}
          />
        ) : null}
        {armed && Platform.OS !== 'web' && !failed && !ps.ready ? (
          <View style={[styles.center, styles.dim]} pointerEvents="none">
            <ActivityIndicator color={colors.gold} />
          </View>
        ) : null}
        {failed ? (
          <View style={[styles.center, styles.dim]}>
            <Text style={styles.failText}>No se pudo reproducir el video</Text>
            <View style={styles.row}>
              <Pressable onPress={retry} style={styles.pill} accessibilityRole="button">
                <Ionicons name="refresh" size={15} color="#fff" />
                <Text style={styles.pillText}>Reintentar</Text>
              </Pressable>
              <Pressable onPress={() => void Linking.openURL(watchUrl(video.videoId))} style={[styles.pill, styles.ytPill]} accessibilityRole="button">
                <Ionicons name="logo-youtube" size={15} color="#fff" />
                <Text style={styles.pillText}>Abrir en YouTube</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {overlayOn ? (
          <>
            <LinearGradient colors={['rgba(0,0,0,0.75)', 'transparent']} style={styles.topShade} pointerEvents="none" />
            <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={styles.bottomShade} pointerEvents="none" />
            <View style={styles.topRow} pointerEvents="box-none">
              <View style={{ flex: 1 }} pointerEvents="none">
                <Text style={styles.title} numberOfLines={1}>
                  {video.title}
                </Text>
                <Text style={styles.channel} numberOfLines={1}>
                  {video.channel}
                </Text>
              </View>
              {canControl ? (
                <Ctl
                  icon={video.rgbOn ? 'bulb' : 'bulb-outline'}
                  label={video.rgbOn ? 'Apagar luz RGB' : 'Encender luz RGB'}
                  text="RGB"
                  onPress={() => {
                    poke();
                    void setRoomVideoRgb(roomId, !video.rgbOn).then((err) => err && showToast(err, 'error'));
                  }}
                />
              ) : null}
            </View>
            <View style={styles.middle} pointerEvents="box-none">
              {canControl ? (
                <>
                  {!live ? <Ctl icon="play-back" label="Retroceder 15 segundos" text="15" onPress={() => { poke(); void control(video.playing, shownT - 15); }} /> : null}
                  <Ctl big icon={video.playing ? 'pause' : 'play'} label={video.playing ? 'Pausar para todos' : 'Reproducir para todos'} onPress={() => { poke(); void control(!video.playing, shownT); }} />
                  {!live ? <Ctl icon="play-forward" label="Avanzar 15 segundos" text="15" onPress={() => { poke(); void control(video.playing, shownT + 15); }} /> : null}
                </>
              ) : null}
            </View>
            <View style={styles.bottom} pointerEvents="box-none">
              {!live ? (
                <Pressable
                  onPress={(e) => { poke(); onBar(e); }}
                  disabled={!canControl}
                  onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
                  style={styles.barHit}
                  accessibilityLabel="Barra de posición"
                >
                  <View style={styles.bar}>
                    <View style={[styles.barFill, { width: `${duration ? Math.min(100, (shownT / duration) * 100) : 0}%` }]} />
                  </View>
                </Pressable>
              ) : null}
              <View style={styles.bottomRow}>
                <Text style={styles.time}>{live ? '' : `${formatClock(shownT)} / ${duration ? formatClock(duration) : '--:--'}`}</Text>
                {!canControl ? <Text style={styles.syncNote}><Glyph e="🔗" /> Sincronizado</Text> : null}
                <View style={{ flex: 1 }} />
                {live ? <Ctl icon="radio" label="Al día" text="Al día" onPress={() => { poke(); cmd({ t: 'live' }); }} /> : null}
                <Ctl icon="remove" label="Bajar volumen" onPress={() => { poke(); setVolume((v) => Math.max(0, Math.round((v - 0.2) * 10) / 10)); }} />
                <View style={styles.volBar} accessibilityLabel={`Volumen ${Math.round(volume * 100)}%`}>
                  <View style={[styles.volFill, { width: `${volume * 100}%` }]} />
                </View>
                <Ctl icon="add" label="Subir volumen" onPress={() => { poke(); setVolume((v) => Math.min(1, Math.round((v + 0.2) * 10) / 10)); }} />
                <Ctl
                  icon={userMuted ? 'volume-mute' : 'volume-high'}
                  label={userMuted ? 'Activar sonido' : 'Silenciar'}
                  onPress={() => {
                    poke();
                    const next = !userMuted;
                    setUserMuted(next);
                    cmd({ t: 'mute', v: next });
                  }}
                />
              </View>
            </View>
          </>
        ) : null}

        {armed && Platform.OS !== 'web' && ps.ready && userMuted && !failed && !overlayOn ? (
          <Pressable onPress={unmute} style={styles.unmute} accessibilityRole="button" accessibilityLabel="Activar sonido">
            <Ionicons name="volume-high" size={20} color="#2A1A00" />
            <Text style={styles.unmuteText}>Activar sonido</Text>
          </Pressable>
        ) : null}
        {live && !overlayOn ? (
          <View style={styles.liveTag} pointerEvents="none">
            <Text style={styles.liveText}>EN VIVO</Text>
          </View>
        ) : null}
        {!video.playing && !overlayOn ? (
          <View style={styles.pausedTag} pointerEvents="none">
            <Ionicons name="pause" size={12} color="#fff" />
            <Text style={styles.liveText}>En pausa</Text>
          </View>
        ) : null}
        {/* Barra fina de progreso cuando los controles están ocultos. */}
        {!live && !overlayOn && duration ? (
          <View style={styles.miniBar} pointerEvents="none">
            <View style={[styles.barFill, { width: `${Math.min(100, (shownT / duration) * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      </View>
      </RgbGlow>
      {/* Pie del televisor */}
      <View style={styles.neck} />
      <LinearGradient colors={['#E9EDF2', '#9AA3AE', '#5D6570']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.stand} />
    </View>
  );
};

const Ctl = ({ icon, label, onPress, text, big }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; text?: string; big?: boolean }) => (
  <Pressable onPress={onPress} hitSlop={6} style={[styles.ctl, big && styles.ctlBig]} accessibilityRole="button" accessibilityLabel={label}>
    <Ionicons name={icon} size={big ? 28 : 16} color={big ? '#2A1A00' : '#fff'} />
    {text ? <Text style={styles.ctlText}>{text}</Text> : null}
  </Pressable>
);

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', alignItems: 'center', marginTop: 8, marginBottom: 2 },
  tv: { padding: 5, borderRadius: 10, backgroundColor: '#0E0E12', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  neck: { width: 26, height: 7, backgroundColor: '#7C8591' },
  stand: { width: '34%', height: 6, borderRadius: 3 },
  screen: { width: '100%', backgroundColor: '#000', borderRadius: 4, overflow: 'hidden' },
  fill: { flex: 1, backgroundColor: '#000' },
  web: { flex: 1, backgroundColor: '#000' },
  center: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 10 },
  dim: { backgroundColor: 'rgba(0,0,0,0.55)' },
  bigBtn: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(239,68,68,0.92)', alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#fff', fontWeight: '700', textShadowColor: '#000', textShadowRadius: 4 },
  failText: { color: '#fff', fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  ytPill: { backgroundColor: '#E11D2E', borderColor: '#E11D2E' },
  pillText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  unmute: { position: 'absolute', alignSelf: 'center', top: '38%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 46, borderRadius: 23, backgroundColor: colors.gold, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, elevation: 6 },
  unmuteText: { color: '#2A1A00', fontWeight: '900', fontSize: 15 },
  liveTag: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: '#E11D2E' },
  pausedTag: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.65)' },
  liveText: { color: '#fff', fontWeight: '900', fontSize: 10.5, letterSpacing: 0.5 },
  title: { color: '#fff', fontWeight: '800', fontSize: 13.5, textShadowColor: '#000', textShadowRadius: 3 },
  channel: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 70 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  topRow: { position: 'absolute', left: 12, right: 12, top: 8, flexDirection: 'row' },
  middle: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  bottom: { position: 'absolute', left: 10, right: 10, bottom: 6 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  barHit: { paddingVertical: 8 },
  bar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#E11D2E' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  time: { color: '#fff', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8 },
  ctl: { minWidth: 32, height: 32, paddingHorizontal: 8, borderRadius: 16, flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  ctlBig: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(245,197,66,0.92)' },
  ctlText: { color: '#fff', fontWeight: '800', fontSize: 11 },
  syncNote: { color: colors.textSecondary, fontSize: 11.5, fontWeight: '700' },
  volBar: { width: 44, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  volFill: { height: '100%', backgroundColor: colors.gold },
});
