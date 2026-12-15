// Firma de publicación para Google Play (clave de subida).
// Si existen las variables LCR_UPLOAD_STORE_FILE / LCR_UPLOAD_STORE_PASSWORD / LCR_UPLOAD_KEY_ALIAS / LCR_UPLOAD_KEY_PASSWORD
// (las pone el workflow desde los secretos de GitHub), el APK y el .aab de release se firman con esa clave.
// Si no existen, se sigue usando la clave de pruebas (debug) como antes.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (System.getenv('LCR_UPLOAD_STORE_FILE')) {
                storeFile file(System.getenv('LCR_UPLOAD_STORE_FILE'))
                storePassword System.getenv('LCR_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('LCR_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('LCR_UPLOAD_KEY_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (!g.includes("LCR_UPLOAD_STORE_FILE")) {
      // Agrega signingConfigs.release justo después de signingConfigs.debug { ... }
      g = g.replace(/(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/, `$1${RELEASE_CONFIG}`);
      // En buildTypes.release: usar la clave de subida si está configurada.
      g = g.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        `$1signingConfig System.getenv('LCR_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
      );
    }
    cfg.modResults.contents = g;
    return cfg;
  });
};
