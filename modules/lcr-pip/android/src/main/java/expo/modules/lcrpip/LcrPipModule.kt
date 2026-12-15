package expo.modules.lcrpip

import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.os.Build
import android.util.Rational
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Imagen en imagen (PiP) de Android: la sala sigue viéndose en una ventana flotante
 * cuando sales de la app. En Android 12+ entra sola al ir al inicio (si está activado).
 */
class LcrPipModule : Module() {
  private var ratioW = 9
  private var ratioH = 16

  private fun params(autoEnter: Boolean?): PictureInPictureParams? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    val b = PictureInPictureParams.Builder().setAspectRatio(Rational(ratioW, ratioH))
    if (autoEnter != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      b.setAutoEnterEnabled(autoEnter)
      b.setSeamlessResizeEnabled(true)
    }
    return b.build()
  }

  override fun definition() = ModuleDefinition {
    Name("LcrPip")

    Function("isSupported") {
      val activity = appContext.currentActivity ?: return@Function false
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    Function("isActive") {
      val activity = appContext.currentActivity ?: return@Function false
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity.isInPictureInPictureMode
    }

    Function("setAspectRatio") { w: Int, h: Int ->
      var rw = w.coerceIn(1, 1000)
      var rh = h.coerceIn(1, 1000)
      // Android solo acepta proporciones entre 1:2.39 y 2.39:1
      val r = rw.toDouble() / rh
      if (r < 1 / 2.39) { rw = 100; rh = 239 }
      if (r > 2.39) { rw = 239; rh = 100 }
      ratioW = rw
      ratioH = rh
    }

    Function("setAutoEnter") { enabled: Boolean ->
      val activity = appContext.currentActivity
      if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        activity.runOnUiThread {
          try {
            params(enabled)?.let { activity.setPictureInPictureParams(it) }
          } catch (_: Exception) {
          }
        }
      }
    }

    Function("enter") {
      val activity = appContext.currentActivity ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      try {
        activity.enterPictureInPictureMode(params(null)!!)
      } catch (_: Exception) {
        false
      }
    }
  }
}
