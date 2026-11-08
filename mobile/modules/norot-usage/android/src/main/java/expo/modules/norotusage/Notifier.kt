package expo.modules.norotusage

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build

/** The two notifications: the quiet "NoRot is on" one the foreground service must show, and the break nudge itself. */
object Notifier {
  const val CH_NUDGE = "norot_nudge"
  const val CH_WATCH = "norot_watch"
  const val ID_WATCH = 4710
  const val ID_NUDGE = 4711

  fun ensureChannels(context: Context, cfg: WatchConfig) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel(CH_NUDGE, cfg.channelName, NotificationManager.IMPORTANCE_HIGH))
    nm.createNotificationChannel(NotificationChannel(CH_WATCH, cfg.serviceChannelName, NotificationManager.IMPORTANCE_MIN))
  }

  fun appLabel(context: Context, packageName: String): String =
    try {
      val pm = context.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    } catch (e: PackageManager.NameNotFoundException) {
      packageName
    }

  private fun openAppIntent(context: Context): PendingIntent {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent().setPackage(context.packageName)
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  @Suppress("DEPRECATION")
  private fun builder(context: Context, channel: String): Notification.Builder =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, channel) else Notification.Builder(context)

  @Suppress("DEPRECATION")
  fun watchNotification(context: Context, cfg: WatchConfig): Notification {
    val b = builder(context, CH_WATCH)
      .setSmallIcon(R.drawable.ic_norot_notification)
      .setContentTitle(cfg.serviceTitle)
      .setContentText(cfg.serviceBody)
      .setOngoing(true)
      .setShowWhen(false)
      .setContentIntent(openAppIntent(context))
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) b.setPriority(Notification.PRIORITY_MIN)
    return b.build()
  }

  /** The break nudge. {app} and {minutes} in the texts are filled in here. */
  @Suppress("DEPRECATION")
  fun postNudge(context: Context, cfg: WatchConfig, appName: String) {
    ensureChannels(context, cfg)
    val text = cfg.body.replace("{app}", appName).replace("{minutes}", cfg.thresholdMinutes.toString())
    val b = builder(context, CH_NUDGE)
      .setSmallIcon(R.drawable.ic_norot_notification)
      .setContentTitle(cfg.title)
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setAutoCancel(true)
      .setContentIntent(openAppIntent(context))
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.notify(ID_NUDGE, b.build()) // without the notification permission Android drops this silently
  }
}
