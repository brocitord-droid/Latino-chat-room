// Activa imagen en imagen (PiP) en la actividad principal de Android.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withPip(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    const activities = app?.activity ?? [];
    const main = activities.find((a) => a.$['android:name'] === '.MainActivity') ?? activities[0];
    if (main) {
      main.$['android:supportsPictureInPicture'] = 'true';
      main.$['android:resizeableActivity'] = 'true';
      const changes = (main.$['android:configChanges'] ?? '').split('|').filter(Boolean);
      for (const c of ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation', 'keyboardHidden', 'keyboard', 'uiMode']) {
        if (!changes.includes(c)) changes.push(c);
      }
      main.$['android:configChanges'] = changes.join('|');
    }
    return cfg;
  });
};
