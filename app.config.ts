import type { ConfigContext, ExpoConfig } from 'expo/config';

const MIC_TEXT =
  'LATINO CHAT ROOM necesita tu micrófono para hablar en las salas de voz y transmisiones en vivo.';
const CAMERA_TEXT =
  'LATINO CHAT ROOM necesita tu cámara para transmitir en vivo y en las salas multi-cámara.';
const PHOTOS_TEXT =
  'LATINO CHAT ROOM necesita acceso a tus fotos para cambiar tu foto de perfil y publicar Momentos.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'LATINO CHAT ROOM',
  slug: 'latino-chat-room',
  scheme: 'latinochatroom',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0B0614',
  ios: {
    // iPhone y iPad (la interfaz se centra con un ancho máximo en pantallas grandes).
    supportsTablet: true,
    requireFullScreen: true,
    bundleIdentifier: process.env.EXPO_PUBLIC_IOS_BUNDLE_ID ?? 'com.latinolivechatroom.app',
    buildNumber: String(process.env.APP_BUILD_NUMBER ?? '1'),
    infoPlist: {
      NSMicrophoneUsageDescription: MIC_TEXT,
      NSCameraUsageDescription: CAMERA_TEXT,
      NSPhotoLibraryUsageDescription: PHOTOS_TEXT,
      NSPhotoLibraryAddUsageDescription: PHOTOS_TEXT,
      NSBluetoothAlwaysUsageDescription: 'LATINO CHAT ROOM usa Bluetooth para que puedas hablar y escuchar las salas con tus audífonos inalámbricos.',
      UIBackgroundModes: ['audio', 'remote-notification'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE ?? 'com.latinolivechatroom.app',
    // Google Play exige que cada versión subida tenga un número mayor: usamos el número de compilación de GitHub.
    versionCode: Number(process.env.APP_BUILD_NUMBER ?? 1),
    adaptiveIcon: {
      backgroundColor: '#0B0614',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // La app no usa publicidad: se bloquea el ID de publicidad aunque alguna librería lo pida (así coincide con la declaración de Google Play).
    blockedPermissions: ['com.google.android.gms.permission.AD_ID'],
    permissions: [
      'android.permission.INTERNET',
      'com.android.vending.BILLING',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.ACCESS_WIFI_STATE',
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.CAMERA',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.VIBRATE',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.WAKE_LOCK',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.FOREGROUND_SERVICE_CAMERA',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ],
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    // EXPO_PUBLIC_WEB_PREVIEW=1 genera un único bundle web (vista previa autocontenida).
    ['expo-router', { asyncRoutes: { web: process.env.EXPO_PUBLIC_WEB_PREVIEW !== '1', default: false } }],
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 240, resizeMode: 'contain', backgroundColor: '#0B0614' },
    ],
    [
      'expo-camera',
      { cameraPermission: CAMERA_TEXT, microphonePermission: MIC_TEXT, recordAudioAndroid: true },
    ],
    ['expo-audio', { microphonePermission: MIC_TEXT, recordAudioAndroid: true }],
    [
      'expo-image-picker',
      { photosPermission: PHOTOS_TEXT, cameraPermission: CAMERA_TEXT, microphonePermission: MIC_TEXT },
    ],
    ['expo-notifications', { color: '#F5C542' }],
    // Imagen en imagen (PiP) en Android.
    // Compras dentro de la app (Google Play Billing / StoreKit).
    ['expo-iap', { android: { store: 'play' } }],
    './plugins/withPip.js',
    // Registro de cierres inesperados (para poder arreglarlos).
    './plugins/withCrashLog.js',
    // Firma con la clave de subida de Google Play (si está configurada).
    './plugins/withReleaseSigning.js',
  ],
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
    rtcProvider: process.env.EXPO_PUBLIC_RTC_PROVIDER ?? 'mock',
    eas: { projectId: process.env.EAS_PROJECT_ID ?? undefined },
  },
});
