package expo.modules.norotusage

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Starts the check again after the phone restarts or the app is updated, if the user had it switched on. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (Prefs.read(context).enabled) {
      try {
        WatchService.start(context)
      } catch (e: Exception) {
        Log.w("NoRotWatch", "could not restart after boot", e) // it starts again the next time the app opens
      }
    }
    if (MediaPrefs.read(context).on && MediaFilterService.allowed(context)) {
      try {
        MediaFilterService.start(context)
      } catch (e: Exception) {
        Log.w("NoRotMedia", "could not restart after boot", e)
      }
    }
  }
}
