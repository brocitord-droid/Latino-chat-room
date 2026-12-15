// Configuración de Metro.
// Los SDKs nativos de RTC (Agora / ZEGOCLOUD) son OPCIONALES: si no están instalados,
// Metro los resuelve como módulos vacíos y la app usa automáticamente el modo mock.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const OPTIONAL_NATIVE_SDKS = ['react-native-agora', 'zego-express-engine-reactnative'];

const isInstalled = (name) => {
  try {
    require.resolve(`${name}/package.json`, { paths: [__dirname] });
    return true;
  } catch {
    return false;
  }
};

const missing = new Set(OPTIONAL_NATIVE_SDKS.filter((name) => !isInstalled(name)));
const upstreamResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // En web no existen los SDK nativos de RTC: módulo vacío (la web usa el modo mock).
  if (missing.has(moduleName) || (platform === 'web' && OPTIONAL_NATIVE_SDKS.includes(moduleName))) {
    return { type: 'empty' };
  }
  if (upstreamResolve) {
    return upstreamResolve(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
