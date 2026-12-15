import { requestRecordingPermissionsAsync, getRecordingPermissionsAsync } from 'expo-audio';
import { Camera } from 'expo-camera';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { env, isSupabaseConfigured } from '@/config/env';

import { rtcService } from './rtcService';
import { pingSupabase } from './supabase';

// ======================== Permisos ========================

export type PermissionKey = 'microphone' | 'camera' | 'notifications' | 'photos';
export type PermissionStatusValue = 'granted' | 'denied' | 'undetermined';

export const PERMISSION_LABELS: Record<PermissionKey, { title: string; description: string; icon: string }> = {
  microphone: { title: 'Micrófono', description: 'Hablar en asientos y transmitir audio.', icon: 'mic' },
  camera: { title: 'Cámara', description: 'Multi-cámara y LIVE vertical.', icon: 'videocam' },
  notifications: { title: 'Notificaciones', description: 'Regalos, invitaciones y mensajes.', icon: 'notifications' },
  photos: { title: 'Fotos y medios', description: 'Foto de perfil y Momentos.', icon: 'images' },
};

const normalize = (status: string): PermissionStatusValue =>
  status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';

export const getPermissionStatus = async (key: PermissionKey): Promise<PermissionStatusValue> => {
  if (env.webPreview) return 'granted';
  try {
    switch (key) {
      case 'microphone':
        return normalize((await getRecordingPermissionsAsync()).status);
      case 'camera':
        return normalize((await Camera.getCameraPermissionsAsync()).status);
      case 'notifications':
        return normalize((await Notifications.getPermissionsAsync()).status);
      case 'photos':
        return normalize((await ImagePicker.getMediaLibraryPermissionsAsync()).status);
      default:
        return 'undetermined';
    }
  } catch {
    return 'undetermined';
  }
};

export const requestPermission = async (key: PermissionKey): Promise<PermissionStatusValue> => {
  if (env.webPreview) return 'granted';
  try {
    switch (key) {
      case 'microphone':
        return normalize((await requestRecordingPermissionsAsync()).status);
      case 'camera':
        return normalize((await Camera.requestCameraPermissionsAsync()).status);
      case 'notifications':
        return normalize((await Notifications.requestPermissionsAsync()).status);
      case 'photos':
        return normalize((await ImagePicker.requestMediaLibraryPermissionsAsync()).status);
      default:
        return 'undetermined';
    }
  } catch {
    return 'denied';
  }
};

export const ensurePermission = async (key: PermissionKey): Promise<boolean> => {
  const current = await getPermissionStatus(key);
  if (current === 'granted') return true;
  return (await requestPermission(key)) === 'granted';
};

// ======================== Notificaciones ========================

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export const setupNotifications = async (): Promise<string | null> => {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'LATINO CHAT ROOM',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#F5C542',
      vibrationPattern: [0, 200, 120, 200],
    });
  }
  if (!Device.isDevice) return null;
  const status = await getPermissionStatus('notifications');
  if (status !== 'granted') return null;
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
  if (!projectId) return null;
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (error) {
    console.warn('[notifications] no se pudo obtener el push token', error);
    return null;
  }
};

export const notifyLocal = async (title: string, body: string): Promise<void> => {
  if ((await getPermissionStatus('notifications')) !== 'granted') return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
};

/**
 * Al tocar una notificación push abre la ruta de `data.url`
 * (p. ej. aviso de reporte nuevo → '/team?tab=reportes', el panel del equipo en la app).
 */
export const listenNotificationTaps = (open: (url: string) => void): (() => void) => {
  if (Platform.OS === 'web') return () => undefined;
  const handle = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) open(url);
  };
  void Notifications.getLastNotificationResponseAsync().then(handle).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
};

// ======================== Diagnóstico ========================

export interface DiagnosticsReport {
  appVersion: string;
  platform: string;
  osVersion: string;
  deviceModel: string;
  isDevice: boolean;
  networkType: string;
  isConnected: boolean;
  isInternetReachable: boolean | null;
  ipAddress: string;
  backend: 'supabase' | 'mock';
  backendLatencyMs: number | null;
  rtcProvider: string;
  rtcFallbackReason: string | null;
  rtcConnection: string;
  rtcRttMs: number | null;
  rtcQuality: string;
  permissions: Record<PermissionKey, PermissionStatusValue>;
  translateEndpoint: boolean;
}

export const runDiagnostics = async (): Promise<DiagnosticsReport> => {
  const [network, ip, latency, mic, cam, notif, photos] = await Promise.all([
    Network.getNetworkStateAsync().catch(() => null),
    Network.getIpAddressAsync().catch(() => '—'),
    pingSupabase(),
    getPermissionStatus('microphone'),
    getPermissionStatus('camera'),
    getPermissionStatus('notifications'),
    getPermissionStatus('photos'),
  ]);
  const rtc = rtcService.getState();
  return {
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
    platform: Platform.OS,
    osVersion: String(Device.osVersion ?? Platform.Version),
    deviceModel: Device.modelName ?? 'Desconocido',
    isDevice: Device.isDevice,
    networkType: network?.type ?? 'UNKNOWN',
    isConnected: network?.isConnected ?? false,
    isInternetReachable: network?.isInternetReachable ?? null,
    ipAddress: ip,
    backend: isSupabaseConfigured ? 'supabase' : 'mock',
    backendLatencyMs: latency,
    rtcProvider: rtc.provider,
    rtcFallbackReason: rtc.fallbackReason,
    rtcConnection: rtc.connectionState,
    rtcRttMs: rtc.stats?.rttMs ?? null,
    rtcQuality: rtc.stats?.quality ?? 'unknown',
    permissions: { microphone: mic, camera: cam, notifications: notif, photos },
    translateEndpoint: env.translateUrl.length > 0,
  };
};

// ======================== Selector de imágenes ========================

export const pickImage = async (): Promise<string | null> => {
  if (!(await ensurePermission('photos'))) return null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.8,
  });
  if (result.canceled) return null;
  return result.assets[0]?.uri ?? null;
};
