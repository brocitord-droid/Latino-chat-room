// Guarda el error de un cierre inesperado (Java/Kotlin) en files/last_crash.txt;
// al volver a abrir la app se envía al servidor para poder arreglarlo.
const { withMainApplication } = require('expo/config-plugins');

const MARK = '// lcr-crash-log';
const CODE = `
    ${MARK}
    val lcrPrevHandler = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { lcrThread, lcrError ->
      try {
        java.io.File(filesDir, "last_crash.txt").writeText(
          "android-" + android.os.Build.VERSION.SDK_INT + " " + android.os.Build.MODEL + "\\n" + android.util.Log.getStackTraceString(lcrError).take(7000)
        )
      } catch (_: Throwable) {}
      lcrPrevHandler?.uncaughtException(lcrThread, lcrError)
    }
`;

module.exports = function withCrashLog(config) {
  return withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (cfg.modResults.language === 'kt' && !src.includes(MARK)) {
      src = src.replace(/super\.onCreate\(\)\n/, (m) => m + CODE);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
