package expo.modules.norotusage

import android.content.Context

/** Everything the background check needs. Saved on the phone so it keeps working after a restart. */
data class WatchConfig(
  val enabled: Boolean,
  val packages: Set<String>,
  val thresholdMinutes: Int,
  val title: String,
  val body: String,
  val channelName: String,
  val serviceTitle: String,
  val serviceBody: String,
  val serviceChannelName: String,
)

object Prefs {
  private const val FILE = "norot_watch"

  fun read(context: Context): WatchConfig {
    val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    return WatchConfig(
      enabled = p.getBoolean("enabled", false),
      packages = p.getStringSet("packages", emptySet()) ?: emptySet(),
      thresholdMinutes = p.getInt("thresholdMinutes", 15).coerceIn(1, 600),
      title = p.getString("title", "Time for a break") ?: "Time for a break",
      body = p.getString("body", "You have spent {minutes} minutes in {app}. Learn a few words instead?") ?: "",
      channelName = p.getString("channelName", "Break nudges") ?: "Break nudges",
      serviceTitle = p.getString("serviceTitle", "NoRot is watching your scroll time") ?: "",
      serviceBody = p.getString("serviceBody", "Tap to open the app.") ?: "",
      serviceChannelName = p.getString("serviceChannelName", "Background check") ?: "Background check",
    )
  }

  fun write(context: Context, c: WatchConfig) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putBoolean("enabled", c.enabled)
      .putStringSet("packages", c.packages)
      .putInt("thresholdMinutes", c.thresholdMinutes)
      .putString("title", c.title)
      .putString("body", c.body)
      .putString("channelName", c.channelName)
      .putString("serviceTitle", c.serviceTitle)
      .putString("serviceBody", c.serviceBody)
      .putString("serviceChannelName", c.serviceChannelName)
      .apply()
  }

  /** Written by the service on every check, read by the Settings screen. */
  fun writeStatus(context: Context, at: Long, usedMs: Long, watchedNow: Boolean) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putLong("statusAt", at)
      .putLong("statusUsedMs", usedMs)
      .putBoolean("statusWatched", watchedNow)
      .apply()
  }

  fun readStatus(context: Context): Map<String, Any> {
    val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    val at = p.getLong("statusAt", 0L)
    return mapOf(
      "running" to (p.getBoolean("enabled", false) && System.currentTimeMillis() - at < 60_000L),
      "usedSeconds" to (p.getLong("statusUsedMs", 0L) / 1000L).toInt(),
      "watchedNow" to p.getBoolean("statusWatched", false),
    )
  }

  fun setEnabled(context: Context, enabled: Boolean) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putBoolean("enabled", enabled).apply()
  }
}
